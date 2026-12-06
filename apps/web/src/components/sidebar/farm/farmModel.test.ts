import { farmActivity, farmTasks } from "./farmTasks";
import { describe, expect, it } from "vite-plus/test";
import { EnvironmentId, ThreadId, RunId } from "@t3tools/contracts";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { makeThreadFixture } from "../../../test-fixtures";
import { canPlacePlot, plotsOverlap, reconcileFarmPlots, type FarmTask } from "./farmModel";

const environmentId = EnvironmentId.make("farm-test");
function task(key: string, width = 2, height = 2): FarmTask {
  return {
    key,
    ref: scopeThreadRef(environmentId, ThreadId.make(key)),
    title: key,
    project: { key: "project", name: "Project" },
    agents: [],
    width,
    height,
  };
}

describe("persistent farm land", () => {
  it("keeps coordinates when sidebar ordering changes, scope hides a task, or new work arrives", () => {
    const original = reconcileFarmPlots({}, [task("a"), task("b"), task("c")]);
    expect(reconcileFarmPlots(original, [task("c"), task("a")])).toBe(original);
    const next = reconcileFarmPlots(original, [task("d"), task("c"), task("b"), task("a")]);
    for (const key of ["a", "b", "c"]) expect(next[key]).toEqual(original[key]);
    for (const [key, plot] of Object.entries(next))
      expect(canPlacePlot(plot, next, key)).toBe(true);
  });

  it("reuses harvested land without moving its neighbors", () => {
    const original = reconcileFarmPlots({}, [task("a"), task("b"), task("c")]);
    const { a: harvested, ...remaining } = original;
    const next = reconcileFarmPlots(remaining, [task("b"), task("c"), task("d")]);
    expect(next.d).toEqual(harvested);
    expect(next.b).toEqual(original.b);
    expect(next.c).toEqual(original.c);
  });

  it("grows in place when free and preserves coordinates when growth is blocked", () => {
    const initial = reconcileFarmPlots({}, [task("a"), task("b")]);
    const grown = reconcileFarmPlots(initial, [task("a", 3, 3), task("b")]);
    expect(grown.a).toEqual({ ...initial.a, width: 3, height: 3 });
    const blocked = reconcileFarmPlots(grown, [task("a", 4, 3), task("b")]);
    expect(blocked).toBe(grown);
    expect(plotsOverlap(blocked.a!, blocked.b!)).toBe(false);
  });

  it("rejects overlap, negative coordinates, partial tiles and moves beyond the farm edge", () => {
    const plots = {
      a: { x: 0, y: 0, width: 2, height: 2 },
      b: { x: 3, y: 0, width: 2, height: 2 },
    };
    expect(canPlacePlot({ ...plots.a, x: 2 }, plots, "a")).toBe(false);
    for (const x of [-1, 0.5, 7]) expect(canPlacePlot({ ...plots.a, x }, plots, "a")).toBe(false);
    expect(canPlacePlot({ ...plots.a, y: 4 }, plots, "a")).toBe(true);
  });

  it("extends downward for a large roster without overlaps", () => {
    const tasks = Array.from({ length: 60 }, (_, i) =>
      task(String(i), i % 2 ? 3 : 2, i % 3 ? 2 : 3),
    );
    const plots = reconcileFarmPlots({}, tasks);
    expect(Object.keys(plots)).toHaveLength(tasks.length);
    for (const [key, plot] of Object.entries(plots))
      expect(canPlacePlot(plot, plots, key)).toBe(true);
    expect(Math.max(...Object.values(plots).map((plot) => plot.y))).toBeGreaterThan(20);
  });
});

describe("thread farm roster", () => {
  const root = makeThreadFixture({ environmentId, id: ThreadId.make("parent") });
  const key = scopedThreadKey(scopeThreadRef(environmentId, root.id));
  it("groups nested agents with their visible parent and keeps each agent's navigation target", () => {
    const child = makeThreadFixture({
      environmentId,
      id: ThreadId.make("child"),
      lineage: { rootThreadId: root.id, parentThreadId: root.id, relationshipToParent: "subagent" },
    });
    const grandchild = makeThreadFixture({
      environmentId,
      id: ThreadId.make("grandchild"),
      lineage: {
        rootThreadId: root.id,
        parentThreadId: child.id,
        relationshipToParent: "subagent",
      },
    });
    const unrelated = makeThreadFixture({ environmentId, id: ThreadId.make("hidden") });
    const result = farmTasks(
      [root, child, grandchild, unrelated],
      new Set([key]),
      (thread) => String(thread.providerInstanceId),
      () => "Project",
    );
    expect(result).toHaveLength(1);
    expect(result[0]!.agents.map((agent) => agent.ref.threadId)).toEqual([
      root.id,
      child.id,
      grandchild.id,
    ]);
    expect(result[0]!.width).toBe(3);
  });

  it("places work delegated to another environment on its parent's land", () => {
    const remote = makeThreadFixture({
      environmentId: EnvironmentId.make("remote"),
      id: ThreadId.make("remote-child"),
      delegatedFrom: { environmentId, threadId: root.id, title: root.title },
    });
    const [plot] = farmTasks(
      [root, remote],
      new Set([key]),
      () => "Codex",
      () => "Project",
    );
    expect(plot!.agents).toHaveLength(2);
    expect(plot!.agents[1]!.ref).toEqual(scopeThreadRef(remote.environmentId, remote.id));
  });

  it("raises a hand for input or approval and rests after completion", () => {
    expect(farmActivity({ ...root, hasPendingUserInput: true })).toBe("question");
    expect(farmActivity({ ...root, hasPendingApprovals: true })).toBe("question");
    expect(farmActivity(root)).toBe("waiting");
    const completed = {
      ...root,
      latestRun: {
        runId: RunId.make("done"),
        status: "completed" as const,
        requestedAt: null,
        startedAt: null,
        completedAt: "2026-12-06T00:00:00.000Z",
        assistantMessageId: null,
      },
    };
    expect(farmActivity(completed)).toBe("rest");
    expect(
      farmActivity({ ...completed, latestRun: { ...completed.latestRun, status: "failed" } }),
    ).toBe("offline");
  });

  it("counts provider subagents without duplicating child threads or treating commands as agents", () => {
    const child = makeThreadFixture({
      environmentId,
      id: ThreadId.make("child"),
      lineage: { rootThreadId: root.id, parentThreadId: root.id, relationshipToParent: "subagent" },
    });
    const parent = {
      ...root,
      pendingBackgroundTasks: [
        { taskId: "known", kind: "subagent" as const, childThreadId: child.id },
        { taskId: "internal", kind: "subagent" as const, description: "Review crops" },
        { taskId: "server", kind: "command" as const },
      ],
    };
    const [plot] = farmTasks(
      [parent, child],
      new Set([key]),
      () => "Claude",
      () => "Project",
    );
    expect(plot!.agents).toHaveLength(3);
    expect(plot!.agents[2]).toMatchObject({
      title: "Review crops",
      activity: "working",
      ref: scopeThreadRef(environmentId, root.id),
    });
  });

  it("uses observed work to distinguish larger plots", () => {
    const [small] = farmTasks(
      [root],
      new Set([key]),
      () => "Codex",
      () => "Project",
    );
    const [large] = farmTasks(
      [{ ...root, itemCount: 90 }],
      new Set([key]),
      () => "Codex",
      () => "Project",
    );
    expect([small!.width, small!.height]).toEqual([2, 2]);
    expect([large!.width, large!.height]).toEqual([3, 3]);
  });

  it.each([
    ["running", "working"],
    ["waiting", "working"],
    ["idle", "waiting"],
  ] as const)("maps %s to %s", (status, expected) => {
    const thread = makeThreadFixture({
      ...root,
      runtime: {
        status,
        activeRunId: null,
        providerInstanceId: root.providerInstanceId,
        providerName: "Codex",
        lastError: null,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    });
    expect(farmActivity(thread)).toBe(expected);
  });
});

import { expect, it } from "vite-plus/test";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { FARM_WIDTH, farmHitAt, type FarmScenePlot } from "./farmRenderer";
import { drawFleet } from "./vesselRenderer";
import type { FarmActivity } from "./farmModel";

function scene(activity: FarmActivity): FarmScenePlot {
  const ref = scopeThreadRef(EnvironmentId.make("fleet"), ThreadId.make("ship"));
  return {
    task: {
      key: "ship",
      ref,
      title: "Ship",
      width: 2,
      height: 2,
      project: { key: "project", name: "Project" },
      agents: [{ key: "agent", ref, title: "Agent", provider: "Codex", activity }],
    },
    plot: { x: 0, y: 0, width: 2, height: 2 },
  };
}
function context() {
  const canvas = document.createElement("canvas");
  canvas.width = FARM_WIDTH;
  canvas.height = 176;
  return canvas.getContext("2d")!;
}
const view = { top: 0, bottom: 176 };

it("lights working space engines and leaves idle engines dark", () => {
  const ctx = context();
  drawFleet(ctx, [scene("working")], 176, 0, 0, null, view, null, "space");
  expect([...ctx.getImageData(55, 62, 1, 1).data]).toEqual([160, 232, 255, 255]);
  drawFleet(ctx, [scene("rest")], 176, 0, 0, null, view, null, "space");
  expect([...ctx.getImageData(55, 62, 1, 1).data]).toEqual([70, 85, 106, 255]);
});

it.each(["space", "navy"] as const)(
  "keeps %s ship navigation and makes blocked ships tumble",
  (theme) => {
    const ctx = context();
    const first = drawFleet(ctx, [scene("question")], 176, 0, 0, null, view, "ship", theme);
    const later = drawFleet(ctx, [scene("question")], 176, 64, 0, null, view, "ship", theme);
    expect(first[0]).toEqual(later[0]);
    expect(first.find((hit) => hit.agent)).not.toEqual(later.find((hit) => hit.agent));
    expect(farmHitAt(later, 46, 46)?.agent?.key).toBe("agent");
    expect(farmHitAt(later, 46, 46)?.agent?.ref).toEqual(scene("question").task.ref);
  },
);

it.each(["space", "navy"] as const)(
  "departs settled %s ships without leaving clickable ghosts",
  (theme) => {
    const ctx = context();
    const retired = { ...scene("rest"), harvestedAt: 0 };
    expect(drawFleet(ctx, [retired], 176, 4, 600, null, view, null, theme)).toEqual([]);
  },
);

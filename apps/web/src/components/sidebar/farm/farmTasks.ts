import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { resolveSidebarRowStatus } from "../../Sidebar.logic";
import type { FarmActivity, FarmAgent, FarmTask } from "./farmModel";

export function farmActivity(thread: EnvironmentThreadShell): FarmActivity {
  switch (resolveSidebarRowStatus(thread)) {
    case "input":
    case "approval":
    case "request":
      return "question";
    case "working":
    case "preparing":
      return "working";
    case "waiting":
      return "waiting";
    case "failed":
    case "limited":
    case "offline":
    case "connecting":
    case "reconnecting":
      return "offline";
    default:
      return thread.latestRun?.status === "completed"
        ? "rest"
        : thread.latestRun?.status === "failed"
          ? "offline"
          : "waiting";
  }
}

export function farmTasks(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  roots: ReadonlySet<string>,
  providerName: (thread: EnvironmentThreadShell) => string,
  projectName: (thread: EnvironmentThreadShell) => string,
): FarmTask[] {
  const byKey = new Map(
    threads.map((thread) => [
      scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)),
      thread,
    ]),
  );
  const groups = new Map<string, EnvironmentThreadShell[]>();
  for (const thread of threads) {
    if (thread.archivedAt !== null || thread.deletedAt !== null) continue;
    let key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    const visited = new Set<string>();
    while (!roots.has(key) && !visited.has(key)) {
      visited.add(key);
      const child = byKey.get(key);
      const delegated = child?.delegatedFrom;
      if (delegated) {
        key = scopedThreadKey(scopeThreadRef(delegated.environmentId, delegated.threadId));
        continue;
      }
      const parent = child?.lineage;
      if (!child || parent?.relationshipToParent !== "subagent" || parent.parentThreadId === null)
        break;
      key = scopedThreadKey(scopeThreadRef(child.environmentId, parent.parentThreadId));
    }
    if (!roots.has(key)) continue;
    const group = groups.get(key) ?? [];
    group.push(thread);
    groups.set(key, group);
  }
  return [...roots].flatMap((key) => {
    const root = byKey.get(key);
    if (!root) return [];
    const group = groups.get(key) ?? [root];
    const agents: FarmAgent[] = group.map((thread) => ({
      key: scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)),
      ref: scopeThreadRef(thread.environmentId, thread.id),
      title: thread.title,
      provider: providerName(thread),
      model: thread.modelSelection.model,
      detail: thread.runtime?.lastError ?? null,
      activity: farmActivity(thread),
    }));
    const known = new Set(group.map((thread) => String(thread.id)));
    for (const work of root.pendingBackgroundTasks) {
      if (
        work.kind !== "subagent" ||
        ("childThreadId" in work && known.has(String(work.childThreadId)))
      )
        continue;
      agents.push({
        key: `${key}:${work.taskId}`,
        ref: scopeThreadRef(root.environmentId, root.id),
        title: work.description ?? root.title,
        provider: providerName(root),
        activity: "working",
      });
    }
    const budget = root.goal?.tokenBudget ?? 0;
    const large = agents.length > 3 || budget >= 100_000 || root.itemCount > 80;
    const medium = agents.length > 1 || budget >= 25_000 || root.itemCount > 20;
    return [
      {
        key,
        ref: scopeThreadRef(root.environmentId, root.id),
        title: root.title,
        project: { key: `${root.environmentId}:${root.projectId}`, name: projectName(root) },
        agents,
        width: large || medium ? 3 : 2,
        height: large ? 3 : 2,
      },
    ];
  });
}

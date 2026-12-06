import { robotScale } from "./robotSprites";
import { canPlacePlot, FARM_COLUMNS, type FarmPlot, type FarmTask } from "./farmModel";

export function reconcileFleetPlots(
  previous: Readonly<Record<string, FarmPlot>>,
  tasks: readonly FarmTask[],
): Readonly<Record<string, FarmPlot>> {
  const plots = { ...previous };
  const projects = new Map(tasks.map((task) => [task.key, task.project.key]));
  let changed = false;
  for (const source of tasks) {
    const large = source.agents.some((agent) => robotScale(agent.model) > 1);
    const task = {
      ...source,
      width: Math.max(source.width, large ? 3 : 2),
      height: Math.max(source.height, large ? 3 : 2),
    };
    if (plots[task.key]) continue;
    const peers = Object.entries(plots)
      .filter(([key]) => projects.get(key) === task.project.key)
      .map(([, plot]) => plot);
    const anchor = peers.length
      ? {
          x: peers.reduce((sum, plot) => sum + plot.x + plot.width / 2, 0) / peers.length,
          y: peers.reduce((sum, plot) => sum + plot.y + plot.height / 2, 0) / peers.length,
        }
      : null;
    const bottom = Math.max(0, ...Object.values(plots).map((plot) => plot.y + plot.height));
    const projectCount = new Set(
      Object.keys(plots)
        .map((key) => projects.get(key))
        .filter(Boolean),
    ).size;
    const preferredX = projectCount % 2 === 1 ? FARM_COLUMNS - task.width : 0;
    let best: FarmPlot | null = null;
    let bestScore = Infinity;
    for (let y = 0; y <= bottom + 2; y++) {
      for (let x = 0; x <= FARM_COLUMNS - task.width; x++) {
        const candidate = { x, y, width: task.width, height: task.height };
        if (!canPlacePlot(candidate, plots)) continue;
        const separated = Object.entries(plots).every(
          ([key, other]) =>
            projects.get(key) === task.project.key ||
            x >= other.x + other.width + 1 ||
            x + task.width + 1 <= other.x ||
            y >= other.y + other.height + 1 ||
            y + task.height + 1 <= other.y,
        );
        if (!separated) continue;
        const score = anchor
          ? (x + task.width / 2 - anchor.x) ** 2 + (y + task.height / 2 - anchor.y) ** 2
          : y * FARM_COLUMNS + Math.abs(x - preferredX);
        if (score < bestScore) {
          best = candidate;
          bestScore = score;
        }
      }
    }
    if (best) {
      plots[task.key] = best;
      changed = true;
    }
  }
  return changed ? plots : previous;
}

export function formationOffset(key: string) {
  let hash = 2166136261;
  for (const letter of key) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0;
  return { x: (hash % 13) - 6, y: ((hash >>> 8) % 17) - 8 };
}

export type FarmTheme = "farm" | "space" | "navy";
import type { ScopedThreadRef } from "@t3tools/contracts";

export type FarmActivity = "working" | "question" | "waiting" | "rest" | "offline";
export interface FarmAgent {
  readonly key: string;
  readonly ref: ScopedThreadRef;
  readonly title: string;
  readonly provider: string;
  readonly model?: string;
  readonly detail?: string | null;
  readonly activity: FarmActivity;
}
export interface FarmTask {
  readonly key: string;
  readonly ref: ScopedThreadRef;
  readonly title: string;
  readonly agents: ReadonlyArray<FarmAgent>;
  readonly project: { readonly key: string; readonly name: string };
  readonly width: number;
  readonly height: number;
}
export interface FarmPlot {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export const FARM_COLUMNS = 8;
export const FARM_TILE = 32;

export function plotsOverlap(a: FarmPlot, b: FarmPlot): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function canPlacePlot(
  plot: FarmPlot,
  plots: Readonly<Record<string, FarmPlot>>,
  except?: string,
): boolean {
  return (
    Number.isInteger(plot.x) &&
    Number.isInteger(plot.y) &&
    plot.x >= 0 &&
    plot.y >= 0 &&
    plot.x + plot.width <= FARM_COLUMNS &&
    Object.entries(plots).every(([key, other]) => key === except || !plotsOverlap(plot, other))
  );
}

/** Existing coordinates survive status, size, sort and scope changes. Only genuinely freed land is reused. */
export function reconcileFarmPlots(
  previous: Readonly<Record<string, FarmPlot>>,
  tasks: ReadonlyArray<FarmTask>,
): Readonly<Record<string, FarmPlot>> {
  const plots = { ...previous };
  let changed = false;
  for (const task of tasks) {
    const prior = plots[task.key];
    if (prior) {
      const grown = {
        ...prior,
        width: Math.max(prior.width, task.width),
        height: Math.max(prior.height, task.height),
      };
      if (
        (grown.width !== prior.width || grown.height !== prior.height) &&
        canPlacePlot(grown, plots, task.key)
      ) {
        plots[task.key] = grown;
        changed = true;
      }
      continue;
    }
    const bottom = Math.max(0, ...Object.values(plots).map((plot) => plot.y + plot.height));
    let placed = false;
    for (let y = 0; y <= bottom + 1 && !placed; y++) {
      for (let x = 0; x <= FARM_COLUMNS - task.width; x++) {
        const plot = { x, y, width: task.width, height: task.height };
        // Leave a one-tile path when first allocating; growth may later use it.
        if (
          canPlacePlot(
            {
              ...plot,
              width: plot.width + (x + plot.width < FARM_COLUMNS ? 1 : 0),
              height: plot.height + 1,
            },
            Object.fromEntries(
              Object.entries(plots).map(([key, other]) => [
                key,
                {
                  ...other,
                  width: other.width + (other.x + other.width < FARM_COLUMNS ? 1 : 0),
                  height: other.height + 1,
                },
              ]),
            ),
          )
        ) {
          plots[task.key] = plot;
          placed = true;
          changed = true;
          break;
        }
      }
    }
  }
  return changed ? plots : previous;
}

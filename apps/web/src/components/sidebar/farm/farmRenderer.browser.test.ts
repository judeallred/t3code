import { expect, it } from "vite-plus/test";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { FarmActivity } from "./farmModel";
import { drawFarm, farmHitAt, FARM_WIDTH, type FarmScenePlot } from "./farmRenderer";

function scene(activity: FarmActivity): FarmScenePlot {
  const ref = scopeThreadRef(EnvironmentId.make("farm"), ThreadId.make("worker"));
  return {
    task: {
      key: "worker-plot",
      ref,
      title: "Farm",
      project: { key: "project", name: "Project" },
      width: 2,
      height: 2,
      agents: [{ key: "worker", ref, title: "Worker", provider: "Codex", activity }],
    },
    plot: { x: 0, y: 0, width: 2, height: 2 },
  };
}

function canvasContext() {
  const canvas = document.createElement("canvas");
  canvas.width = FARM_WIDTH;
  canvas.height = 176;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");
  return ctx;
}

function pixel(ctx: CanvasRenderingContext2D, x: number, y: number) {
  return [...ctx.getImageData(x, y, 1, 1).data];
}

it.each(["working", "question", "waiting", "rest", "offline"] as const)(
  "gives the %s worker a solid one-pixel outline",
  (activity) => {
    const ctx = canvasContext();
    for (const frame of [0, 4]) {
      const hits = drawFarm(ctx, [scene(activity)], 176, frame, 0, null);
      const worker = hits.find((hit) => hit.agent)!;
      const x = worker.x;
      const y = worker.y + 42;
      expect(pixel(ctx, x, y)).toEqual([117, 182, 239, 255]);
      expect(pixel(ctx, x - 1, y)).not.toEqual([117, 182, 239, 255]);
    }
  },
);

it("draws and targets workers above terrain added later in the scene", () => {
  const ctx = canvasContext();
  const workerScene = scene("waiting");
  const terrain: FarmScenePlot = {
    ...workerScene,
    task: { ...workerScene.task, key: "later-terrain", agents: [] },
  };
  const hits = drawFarm(ctx, [workerScene, terrain], 176, 0, 0, null);
  const worker = hits.find((hit) => hit.agent)!;
  const x = worker.x + 1 + 6;
  const y = worker.y + 27 + 14;
  expect(pixel(ctx, x, y)).toEqual([170, 180, 190, 255]);
  expect(farmHitAt(hits, x, y)?.agent?.key).toBe("worker");
});

it("highlights the entire selected plot while keeping its worker in front", () => {
  const ctx = canvasContext();
  const plot = scene("waiting");
  const hits = drawFarm(ctx, [plot], 176, 0, 0, null, { top: 0, bottom: 176 }, plot.task.key);
  expect(pixel(ctx, 16, 16)).toEqual([140, 191, 255, 255]);
  expect(pixel(ctx, 18, 18)).toEqual([67, 93, 116, 255]);
  const worker = hits.find((hit) => hit.agent)!;
  expect(pixel(ctx, worker.x + 7, worker.y + 41)).toEqual([170, 180, 190, 255]);
  drawFarm(ctx, [plot], 176, 0, 0, plot.task.key, { top: 0, bottom: 176 }, plot.task.key);
  expect(pixel(ctx, 16, 16)).toEqual([242, 202, 114, 255]);
  expect(pixel(ctx, 18, 18)).toEqual([67, 93, 116, 255]);
});

it.each([
  ["Gemini", [154, 202, 88, 255]],
  ["Codex", [170, 180, 190, 255]],
  ["GPT", [101, 185, 170, 255]],
] as const)("gives %s its own robot design", (provider, expected) => {
  const ctx = canvasContext();
  const original = scene("waiting");
  const task = {
    ...original.task,
    agents: original.task.agents.map((agent) => ({ ...agent, provider })),
  };
  const worker = drawFarm(ctx, [{ ...original, task }], 176, 0, 0, null).find((hit) => hit.agent)!;
  expect(pixel(ctx, worker.x + 9, worker.y + 30)).toEqual(expected);
});

it("makes stronger models visibly larger while keeping every outline one pixel thick", () => {
  const ctx = canvasContext();
  const sizes = ["claude-haiku-5", "claude-opus-5", "claude-fable-5"].map((model) => {
    const original = scene("waiting");
    const task = {
      ...original.task,
      agents: original.task.agents.map((agent) => ({ ...agent, model })),
    };
    const worker = drawFarm(ctx, [{ ...original, task }], 176, 0, 0, null).find(
      (hit) => hit.agent,
    )!;
    const pixels = ctx.getImageData(0, 0, FARM_WIDTH, 176).data;
    let shellPixels = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] === 170 && pixels[index + 1] === 180 && pixels[index + 2] === 190)
        shellPixels++;
    }
    const scale = model.includes("haiku") ? 0.75 : model.includes("fable") ? 1.25 : 1;
    const borderY = 40 + 22 + Math.round(-7 * scale);
    expect(pixel(ctx, worker.x, borderY)).toEqual([117, 182, 239, 255]);
    expect(pixel(ctx, worker.x - 1, borderY)).not.toEqual([117, 182, 239, 255]);
    return { width: worker.width, height: worker.height, shellPixels };
  });
  expect(sizes[0]!.shellPixels).toBeLessThan(sizes[1]!.shellPixels);
  expect(sizes[1]!.shellPixels).toBeLessThan(sizes[2]!.shellPixels);
  expect(sizes[0]!.height).toBeLessThan(sizes[1]!.height);
  expect(sizes[1]!.height).toBeLessThan(sizes[2]!.height);
});

it("shows a checked box for done workers instead of the question badge", () => {
  const ctx = canvasContext();
  const done = drawFarm(ctx, [scene("rest")], 176, 0, 0, null).find((hit) => hit.agent)!;
  const checkX = done.x + 1 + 16;
  const checkY = done.y + 27 - 18;
  expect(pixel(ctx, checkX, checkY)).toEqual([160, 241, 186, 255]);
  drawFarm(ctx, [scene("question")], 176, 0, 0, null);
  expect(pixel(ctx, checkX, checkY)).not.toEqual([160, 241, 186, 255]);
});

it("adds subpixel farm detail at double raster density without changing hit coordinates", () => {
  const normal = canvasContext();
  const fine = canvasContext();
  fine.canvas.width *= 2;
  fine.canvas.height *= 2;
  const plot = scene("rest");
  const regularHits = drawFarm(normal, [plot], 176, 0, 0, null);
  const fineHits = drawFarm(fine, [plot], 176, 0, 0, null);
  expect(fineHits).toEqual(regularHits);
  expect(pixel(fine, 34, 34)).not.toEqual(pixel(fine, 34, 35));
  expect(pixel(fine, 32, 32)).toEqual(pixel(normal, 16, 16));
});

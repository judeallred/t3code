import { robotScale } from "./robotSprites";
import { expect, it } from "vite-plus/test";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { cropForProject, farmHitAt, type FarmHit } from "./farmRenderer";

it("keeps project crops stable and supplies visibly varied shapes and colors", () => {
  const projects = ["api", "web", "mobile", "infra", "marketing", "docs"];
  const first = projects.map(cropForProject);
  expect([...projects].reverse().map(cropForProject).reverse()).toEqual(first);
  expect(new Set(first.map((crop) => crop.kind)).size).toBeGreaterThan(2);
  expect(new Set(first.map((crop) => crop.color)).size).toBeGreaterThan(2);
});

it("opens a worker's own thread ahead of its containing plot", () => {
  const land: FarmHit = { plotKey: "parent", agent: null, x: 0, y: 0, width: 40, height: 40 };
  const worker: FarmHit = {
    ...land,
    width: 10,
    height: 15,
    agent: {
      key: "child",
      title: "Weed field",
      provider: "Claude",
      activity: "working",
      ref: scopeThreadRef(EnvironmentId.make("env"), ThreadId.make("child")),
    },
  };
  expect(farmHitAt([land, worker], 5, 5)).toBe(worker);
  expect(farmHitAt([land, worker], 25, 25)).toBe(land);
  expect(farmHitAt([land, worker], 45, 25)).toBeNull();
});

it.each([
  ["claude-fable-5-2", 1.25],
  ["gpt-6-astra", 1.25],
  ["claude-opus-5-5", 1],
  ["claude-sonnet-5", 1],
  ["claude-haiku-5-5", 0.75],
  ["gpt-6-luna", 0.75],
  ["gpt-5-mini", 0.75],
  ["gemini-3-flash", 0.75],
  ["custom-model", 1],
  [undefined, 1],
] as const)("uses the expected robot size for %s", (model, scale) => {
  expect(robotScale(model)).toBe(scale);
});

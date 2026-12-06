import { expect, it } from "vite-plus/test";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { canPlacePlot, type FarmTask } from "./farmModel";
import { formationOffset, reconcileFleetPlots } from "./fleetLayout";
function task(key: string, project: string): FarmTask {
  return {
    key,
    ref: scopeThreadRef(EnvironmentId.make("fleet"), ThreadId.make(key)),
    title: key,
    project: { key: project, name: project },
    agents: [],
    width: 2,
    height: 2,
  };
}
it("clusters interleaved projects without moving existing ships when work changes", () => {
  const tasks = [task("a", "one"), task("b", "two"), task("c", "one"), task("d", "two")];
  const first = reconcileFleetPlots({}, tasks);
  expect(first.c!.x).toBeLessThan(first.b!.x);
  const distance = (a: string, b: string) =>
    Math.hypot(first[a]!.x - first[b]!.x, first[a]!.y - first[b]!.y);
  expect(distance("d", "b")).toBeLessThan(distance("d", "a"));
  for (const [key, plot] of Object.entries(first))
    expect(canPlacePlot(plot, first, key)).toBe(true);
  const next = reconcileFleetPlots(first, [task("e", "one"), ...tasks.toReversed()]);
  for (const key of Object.keys(first)) expect(next[key]).toEqual(first[key]);
  expect(reconcileFleetPlots(next, tasks)).toBe(next);
});
it("uses stable, varied offsets rather than straight rows", () => {
  const keys = ["one", "two", "three", "four", "five"];
  expect(new Set(keys.map((key) => formationOffset(key).y)).size).toBeGreaterThan(2);
  expect(keys.map(formationOffset)).toEqual(keys.toReversed().map(formationOffset).toReversed());
});

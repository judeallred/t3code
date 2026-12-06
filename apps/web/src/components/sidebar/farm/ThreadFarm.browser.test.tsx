import appCss from "../../../index.css?inline";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { act, fakeTimers, render } from "../../../../test/render";
import { ThreadFarm } from "./ThreadFarm";
import { useFarmHoverStore, useFarmStore } from "./farmStore";
import type { FarmTask } from "./farmModel";

const ref = scopeThreadRef(EnvironmentId.make("farm"), ThreadId.make("task"));
const task: FarmTask = {
  key: "task",
  ref,
  title: "Plant the turnips",
  width: 2,
  height: 2,
  project: { key: "project", name: "Turnip project" },
  agents: [
    { key: "worker", ref, title: "Plant the turnips", provider: "Codex", activity: "question" },
  ],
};
const retired = new Set<string>();
function farmHost() {
  const container = document.createElement("div");
  container.style.width = "256px";
  return container;
}

function farmState() {
  const style = document.createElement("style");
  style.textContent = appCss;
  document.head.append(style);
  const previous = useFarmStore.getState();
  useFarmStore.setState({ plots: {}, fleetPlots: {}, open: false, theme: "farm" });
  return {
    [Symbol.dispose]: () => {
      style.remove();
      useFarmStore.setState(previous);
      useFarmHoverStore.setState({ hovered: null, sidebarHovered: null });
    },
  };
}

it("links focus and hover to the sidebar and opens the corresponding thread", async () => {
  using _state = farmState();
  const open = vi.fn();
  await using screen = await render(
    <ThreadFarm tasks={[task]} retiredKeys={retired} onThreadClick={open} />,
    { container: farmHost() },
  );
  const plot = screen.getByRole("button", { name: task.title });
  await plot.hover();
  expect(useFarmHoverStore.getState().hovered).toBe(task.key);
  plot.element().focus();
  expect(useFarmHoverStore.getState().hovered).toBe(task.key);
  await expect.element(screen.getByRole("status")).toMatchTextContent(/Needs your input/);
  await userEvent.keyboard("{Enter}");
  expect(open).toHaveBeenCalledWith(expect.anything(), ref);
});

it("moves a focused plot with Shift + arrows without navigating", async () => {
  using _state = farmState();
  const open = vi.fn();
  await using screen = await render(
    <ThreadFarm tasks={[task]} retiredKeys={retired} onThreadClick={open} />,
    { container: farmHost() },
  );
  screen.getByRole("button", { name: task.title }).element().focus();
  const original = useFarmStore.getState().plots.task!;
  await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
  expect(useFarmStore.getState().plots.task).toEqual({ ...original, x: original.x + 1 });
  expect(open).not.toHaveBeenCalled();
});

it("harvests a settled task and makes its coordinates available for new work", async () => {
  using _timers = fakeTimers();
  using _state = farmState();
  const open = vi.fn();
  await using screen = await render(
    <ThreadFarm tasks={[task]} retiredKeys={retired} onThreadClick={open} />,
    { container: farmHost() },
  );
  const original = useFarmStore.getState().plots.task;
  await screen.rerender(
    <ThreadFarm tasks={[]} retiredKeys={new Set([task.key])} onThreadClick={open} />,
  );
  expect(useFarmStore.getState().plots.task).toEqual(original);
  await act(() => vi.advanceTimersByTimeAsync(1500));
  expect(useFarmStore.getState().plots.task).toBeUndefined();
  const next = { ...task, key: "new-task", title: "Plant again" };
  await screen.rerender(<ThreadFarm tasks={[next]} retiredKeys={retired} onThreadClick={open} />);
  expect(useFarmStore.getState().plots[next.key]).toEqual(original);
});

it("drags a plot to clean land without opening its thread", async () => {
  using _state = farmState();
  const open = vi.fn();
  await using screen = await render(
    <ThreadFarm tasks={[task]} retiredKeys={retired} onThreadClick={open} />,
    { container: farmHost() },
  );
  const original = useFarmStore.getState().plots.task!;
  await userEvent.dragAndDrop(
    screen.getByRole("button", { name: task.title }),
    page.elementLocator(screen.container.querySelector("canvas")!),
    { steps: 8 },
  );
  expect(useFarmStore.getState().plots.task).not.toEqual(original);
  expect(open).not.toHaveBeenCalled();
});

it("keeps a hovered worker's status current while its thread changes", async () => {
  using _state = farmState();
  const open = vi.fn();
  await using screen = await render(
    <ThreadFarm tasks={[task]} retiredKeys={retired} onThreadClick={open} />,
    { container: farmHost() },
  );
  await screen.getByRole("button", { name: task.title }).hover();
  await expect.element(screen.getByRole("status")).toMatchTextContent(/Needs your input/);
  const resting = {
    ...task,
    agents: task.agents.map((agent) => ({ ...agent, activity: "rest" as const })),
  };
  await screen.rerender(
    <ThreadFarm tasks={[resting]} retiredKeys={retired} onThreadClick={open} />,
  );
  await expect.element(screen.getByRole("status")).toMatchTextContent(/Resting/);
  expect(useFarmHoverStore.getState().hovered).toBe(task.key);
});

it("highlights selected and sidebar-hovered plots even when workers are resting", async () => {
  using _state = farmState();
  const childRef = scopeThreadRef(ref.environmentId, ThreadId.make("child"));
  const first = {
    ...task,
    agents: [{ ...task.agents[0]!, ref: childRef, activity: "rest" as const }],
  };
  const otherRef = scopeThreadRef(ref.environmentId, ThreadId.make("other"));
  const other = {
    ...task,
    key: "other",
    ref: otherRef,
    agents: [{ ...task.agents[0]!, ref: otherRef, activity: "rest" as const }],
  };
  await using screen = await render(
    <ThreadFarm
      tasks={[first, other]}
      retiredKeys={retired}
      activeThreadKey={scopedThreadKey(childRef)}
      onThreadClick={vi.fn()}
    />,
    { container: farmHost() },
  );
  const ctx = screen.container.querySelector("canvas")!.getContext("2d")!;
  const color = (key: string) => {
    const plot = useFarmStore.getState().plots[key]!;
    return [...ctx.getImageData((16 + plot.x * 32) * 2, (16 + plot.y * 32) * 2, 1, 1).data];
  };
  expect(color(task.key)).toEqual([140, 191, 255, 255]);
  await act(() => useFarmHoverStore.getState().setSidebarHovered(scopedThreadKey(otherRef)));
  expect(color(other.key)).toEqual([242, 202, 114, 255]);
  expect(color(task.key)).toEqual([140, 191, 255, 255]);
  await act(() => useFarmHoverStore.getState().setSidebarHovered(null));
  expect(color(other.key)).toEqual([174, 133, 85, 255]);
  expect(color(task.key)).toEqual([140, 191, 255, 255]);
});

it("opens themes on hover and preserves thread positions and navigation across themes", async () => {
  using _state = farmState();
  const open = vi.fn();
  await using screen = await render(
    <ThreadFarm tasks={[task]} retiredKeys={retired} onThreadClick={open} />,
    { container: farmHost() },
  );
  const original = useFarmStore.getState().plots;
  for (const [name, theme, title] of [
    ["Space", "space", "Thread fleet"],
    ["Navy", "navy", "Thread navy"],
    ["Farm", "farm", "Thread farm"],
  ] as const) {
    await screen.getByRole("button", { name: "Visualizer theme" }).hover();
    const option = page.getByRole("menuitemradio", { name, exact: true });
    await expect.element(option).toBeVisible();
    await option.click();
    expect(useFarmStore.getState().theme).toBe(theme);
    expect(useFarmStore.getState().plots).toEqual(original);
    await expect.element(screen.getByRole("region", { name: title })).toBeVisible();
  }
  screen.getByRole("button", { name: task.title }).element().focus();
  await userEvent.keyboard("{Enter}");
  expect(open).toHaveBeenCalledWith(expect.anything(), ref);
});

it("animates blocked ships between the old coarse frame ticks", async () => {
  using _state = farmState();
  using _timers = fakeTimers({ now: 0 });
  useFarmStore.setState({ theme: "space" });
  await using screen = await render(
    <ThreadFarm tasks={[task]} retiredKeys={retired} onThreadClick={vi.fn()} />,
    { container: farmHost() },
  );
  const canvas = screen.container.querySelector("canvas")!;
  const ctx = canvas.getContext("2d")!;
  const before = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  await act(() => vi.advanceTimersByTimeAsync(50));
  const after = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  expect(after.some((value, index) => value !== before[index])).toBe(true);
});

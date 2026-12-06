import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { useGT, part, plural } from "gt-react";
import { Maximize2Icon, Minimize2Icon, ChevronDownIcon } from "lucide-react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { Menu, MenuTrigger, MenuPopup, MenuRadioGroup, MenuRadioItem } from "../../ui/menu";
import { reconcileFleetPlots } from "./fleetLayout";
import { drawFleet } from "./vesselRenderer";
import { Button, InlineButton } from "../../ui/button";
import { observeResize } from "~/lib/observeResize";
import { observeIntersection } from "~/lib/observeIntersection";
import { cn } from "~/lib/utils";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { FARM_TILE, reconcileFarmPlots, type FarmTask } from "./farmModel";
import { drawFarm, farmHitAt, FARM_WIDTH, type FarmHit, type FarmScenePlot } from "./farmRenderer";
import { useFarmHoverStore, useFarmStore } from "./farmStore";

export function PixelFarmerIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className="size-4 [shape-rendering:crispEdges]"
      fill="currentColor"
    >
      <path d="M5 1h6v2h2v2H3V3h2zM5 6h6v4H5zM3 10h10v3h-2v3H9v-3H7v3H5v-3H3zM1 7h2v5H1z" />
      <path d="M6 7h1v1H6zm3 0h1v1H9z" fill="var(--sidebar)" />
    </svg>
  );
}

interface FarmEngine {
  scenes: FarmScenePlot[];
  hits: FarmHit[];
  draw: () => void;
  activePlotKey: string | null;
  sidebarHoverPlotKey: string | null;
}

export function ThreadFarm({
  tasks,
  retiredKeys,
  onThreadClick,
  activeThreadKey = null,
}: {
  readonly tasks: ReadonlyArray<FarmTask>;
  readonly activeThreadKey?: string | null;
  readonly retiredKeys: ReadonlySet<string>;
  readonly onThreadClick: (event: MouseEvent, ref: ScopedThreadRef) => void;
}) {
  const gt = useGT();
  const theme = useFarmStore((state) => state.theme);
  const setTheme = useFarmStore((state) => state.setTheme);
  const title =
    theme === "space" ? gt`Thread fleet` : theme === "navy" ? gt`Thread navy` : gt`Thread farm`;
  const plots = useFarmStore((state) => (theme === "farm" ? state.plots : state.fleetPlots));
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<FarmEngine>({
    scenes: [],
    hits: [],
    draw: () => {},
    activePlotKey: null,
    sidebarHoverPlotKey: null,
  });
  const sidebarHovered = useFarmHoverStore((state) => state.sidebarHovered);
  const plotForThread = (key: string | null) =>
    tasks.find(
      (task) => task.key === key || task.agents.some((agent) => scopedThreadKey(agent.ref) === key),
    )?.key ?? null;
  const activePlotKey = plotForThread(activeThreadKey);
  const sidebarHoverPlotKey = plotForThread(sidebarHovered);
  const drag = useRef<{
    key: string;
    x: number;
    y: number;
    startX: number;
    startY: number;
    moved: boolean;
    hit: FarmHit;
  } | null>(null);
  const [hover, setHover] = useState<FarmHit | null>(null);
  const [expanded, setExpanded] = useState(false);
  const height = Math.max(
    176,
    ...Object.values(plots).map((plot) => (plot.y + plot.height) * FARM_TILE + 32),
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Allocate persistent land as the live thread roster adds work; the canvas retires settled plots after harvest.
  useEffect(() => {
    const previous = useFarmStore.getState()[theme === "farm" ? "plots" : "fleetPlots"];
    const next =
      theme === "farm" ? reconcileFarmPlots(previous, tasks) : reconcileFleetPlots(previous, tasks);
    if (next !== previous) useFarmStore.getState().replacePlots(next, theme !== "farm");
  }, [tasks, theme]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Own the canvas animation clock and visibility observers; no frame work runs while hidden or offscreen.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const now = Date.now();
    const previous = engine.current.scenes;
    const active = new Set(tasks.map((task) => task.key));
    const scenes: FarmScenePlot[] = tasks.flatMap((task) =>
      plots[task.key] ? [{ task, plot: plots[task.key]! }] : [],
    );
    for (const scene of previous) {
      if (!active.has(scene.task.key) && retiredKeys.has(scene.task.key) && plots[scene.task.key]) {
        scenes.push({ ...scene, harvestedAt: scene.harvestedAt ?? now });
      }
    }
    engine.current.scenes = scenes;
    const hovered = useFarmHoverStore.getState().hovered;
    if (hovered !== null && !active.has(hovered)) useFarmHoverStore.getState().setHovered(null);
    const unobservedRetirements = Object.keys(plots).filter(
      (key) => retiredKeys.has(key) && !scenes.some((scene) => scene.task.key === key),
    );
    if (unobservedRetirements.length) {
      const next = { ...plots };
      for (const key of unobservedRetirements) delete next[key];
      useFarmStore.getState().replacePlots(next, theme !== "farm");
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    let timer: number | undefined;
    const viewport = () => {
      const area = viewportRef.current!.getBoundingClientRect();
      const bounds = canvas.getBoundingClientRect();
      const scale = height / (bounds.height || height);
      return {
        top: Math.max(0, (area.top - bounds.top) * scale),
        bottom: Math.min(height, (area.bottom - bounds.top) * scale),
      };
    };
    const render = () => {
      if (!visible || document.visibilityState === "hidden") return;
      const time = Date.now();
      const expired = engine.current.scenes.filter(
        (scene) =>
          scene.harvestedAt !== undefined &&
          time - scene.harvestedAt >= (reduced.matches ? 0 : 1200),
      );
      if (expired.length) {
        engine.current.scenes = engine.current.scenes.filter((scene) => !expired.includes(scene));
        const next = { ...useFarmStore.getState()[theme === "farm" ? "plots" : "fleetPlots"] };
        for (const scene of expired) delete next[scene.task.key];
        useFarmStore.getState().replacePlots(next, theme !== "farm");
      }
      const args = [
        ctx,
        engine.current.scenes,
        height,
        reduced.matches ? 0 : theme === "farm" ? Math.floor(time / 125) : time / 125,
        time,
        engine.current.sidebarHoverPlotKey ?? useFarmHoverStore.getState().hovered,
        viewport(),
        engine.current.activePlotKey,
      ] as const;
      engine.current.hits = theme === "farm" ? drawFarm(...args) : drawFleet(...args, theme);
    };
    engine.current.draw = render;
    const schedule = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
      render();
      const view = viewport();
      const animated =
        theme !== "farm" ||
        engine.current.scenes.some(
          (scene) =>
            scene.plot.y * FARM_TILE < view.bottom &&
            (scene.plot.y + scene.plot.height) * FARM_TILE + 48 > view.top &&
            (scene.harvestedAt !== undefined ||
              scene.task.agents.some(
                (agent) => agent.activity === "working" || agent.activity === "question",
              )),
        );
      const smooth =
        theme !== "farm" &&
        engine.current.scenes.some(
          (scene) =>
            scene.plot.y * FARM_TILE < view.bottom &&
            (scene.plot.y + scene.plot.height) * FARM_TILE + 48 > view.top &&
            (scene.harvestedAt !== undefined ||
              scene.task.agents.some(
                (agent) => agent.activity === "question" || agent.activity === "offline",
              )),
        );
      if (visible && document.visibilityState !== "hidden" && animated && !reduced.matches)
        timer = window.setInterval(render, smooth ? 1000 / 30 : 125);
    };
    const stopObserving = observeIntersection(canvas, (entry) => {
      visible = entry.isIntersecting;
      schedule();
    });
    const scrollArea = viewportRef.current;
    const stopResizing = scrollArea ? observeResize(scrollArea, schedule) : () => {};
    scrollArea?.addEventListener("scroll", schedule, { passive: true });
    document.addEventListener("visibilitychange", schedule);
    reduced.addEventListener("change", schedule);
    schedule();
    return () => {
      if (timer !== undefined) window.clearInterval(timer);
      stopObserving();
      scrollArea?.removeEventListener("scroll", schedule);
      stopResizing();
      document.removeEventListener("visibilitychange", schedule);
      reduced.removeEventListener("change", schedule);
    };
  }, [tasks, plots, retiredKeys, height, theme]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Redraw the imperative canvas when sidebar selection or hover changes, including farms with no animation clock.
  useEffect(() => {
    engine.current.activePlotKey = activePlotKey;
    engine.current.sidebarHoverPlotKey = sidebarHoverPlotKey;
    engine.current.draw();
  }, [activePlotKey, sidebarHoverPlotKey]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Release the external sidebar hover indicator when the farm closes.
  useEffect(() => () => useFarmHoverStore.getState().setHovered(null), []);

  const point = (event: PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FARM_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * height,
    };
  };
  const highlight = (hit: FarmHit | null) => {
    setHover((previous) =>
      previous?.plotKey === hit?.plotKey && previous?.agent?.key === hit?.agent?.key
        ? previous
        : hit,
    );
    useFarmHoverStore.getState().setHovered(hit?.plotKey ?? null);
    engine.current.draw();
  };
  const hoverTask = tasks.find((task) => task.key === hover?.plotKey);
  const hoverAgent = hoverTask?.agents.find((agent) => agent.key === hover?.agent?.key);
  const count = hoverTask?.agents.length ?? 0;
  const activity =
    hoverAgent?.activity ??
    (["question", "working", "waiting", "offline", "rest"] as const).find((state) =>
      hoverTask?.agents.some((agent) => agent.activity === state),
    );
  const activityText =
    activity === "working"
      ? gt`Working`
      : activity === "question"
        ? gt`Needs your input`
        : activity === "waiting"
          ? gt`Waiting`
          : activity === "offline"
            ? gt`Blocked or disconnected`
            : gt`Resting`;

  return (
    <section
      aria-label={title}
      className="mt-2 overflow-hidden rounded-lg border border-sidebar-border bg-sidebar"
    >
      <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs text-sidebar-muted-foreground">
        <div className="flex min-w-0 items-center gap-1">
          <Menu>
            <MenuTrigger openOnHover render={<InlineButton />} aria-label={gt`Visualizer theme`}>
              {title}
              <ChevronDownIcon className="size-3" />
            </MenuTrigger>
            <MenuPopup align="start" width="content">
              <MenuRadioGroup
                value={theme}
                onValueChange={(value) => {
                  if (value === "farm" || value === "space" || value === "navy") setTheme(value);
                }}
              >
                <MenuRadioItem closeOnClick value="farm">{gt`Farm`}</MenuRadioItem>
                <MenuRadioItem closeOnClick value="space">{gt`Space`}</MenuRadioItem>
                <MenuRadioItem closeOnClick value="navy">{gt`Navy`}</MenuRadioItem>
              </MenuRadioGroup>
            </MenuPopup>
          </Menu>
          <span>· {tasks.length}</span>
        </div>
        <Button
          variant="ghost-muted"
          size="icon-micro"
          aria-label={expanded ? gt`Shrink visualizer` : gt`Expand visualizer`}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Minimize2Icon /> : <Maximize2Icon />}
        </Button>
      </div>
      <div
        ref={viewportRef}
        className={cn("overflow-auto", expanded ? "max-h-[65vh]" : "max-h-64")}
      >
        <div
          className="relative touch-pan-y"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            const p = point(event);
            const hit = farmHitAt(engine.current.hits, p.x, p.y);
            if (!hit || !plots[hit.plotKey]) return;
            const plot = plots[hit.plotKey]!;
            drag.current = {
              key: hit.plotKey,
              x: plot.x,
              y: plot.y,
              startX: p.x,
              startY: p.y,
              moved: false,
              hit,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const p = point(event);
            const current = drag.current;
            if (current && event.buttons === 1) {
              if (Math.abs(p.x - current.startX) + Math.abs(p.y - current.startY) > 3)
                current.moved = true;
              if (current.moved)
                useFarmStore
                  .getState()
                  .move(
                    current.key,
                    Math.round(current.x + (p.x - current.startX) / FARM_TILE),
                    Math.round(current.y + (p.y - current.startY) / FARM_TILE),
                    theme !== "farm",
                  );
            }
            highlight(farmHitAt(engine.current.hits, p.x, p.y));
          }}
          onPointerUp={(event) => {
            const current = drag.current;
            drag.current = null;
            if (!current || current.moved) return;
            const task = tasks.find((task) => task.key === current.key);
            if (task) onThreadClick(event, current.hit.agent?.ref ?? task.ref);
          }}
          onPointerCancel={() => {
            drag.current = null;
            highlight(null);
          }}
          onPointerLeave={() => {
            if (!drag.current) highlight(null);
          }}
        >
          <canvas
            ref={canvasRef}
            width={FARM_WIDTH * 2}
            height={height * 2}
            aria-hidden
            className="block h-auto w-full [image-rendering:pixelated]"
          />
          {tasks.map((task) => {
            const plot = plots[task.key];
            if (!plot) return null;
            return (
              <button
                key={task.key}
                type="button"
                data-farm-plot={task.key}
                aria-label={task.title}
                className="absolute cursor-grab rounded-sm bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:cursor-grabbing"
                style={{
                  left: `${((16 + plot.x * FARM_TILE) / FARM_WIDTH) * 100}%`,
                  top: `${((16 + plot.y * FARM_TILE) / height) * 100}%`,
                  width: `${((plot.width * FARM_TILE - 4) / FARM_WIDTH) * 100}%`,
                  height: `${((plot.height * FARM_TILE - 4) / height) * 100}%`,
                }}
                onClick={(event) => {
                  if (event.detail === 0) onThreadClick(event, task.ref);
                }}
                onFocus={() =>
                  highlight({ plotKey: task.key, agent: null, x: 0, y: 0, width: 0, height: 0 })
                }
                onBlur={() => highlight(null)}
                onKeyDown={(event) => {
                  if (
                    !event.shiftKey ||
                    !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)
                  )
                    return;
                  event.preventDefault();
                  useFarmStore
                    .getState()
                    .move(
                      task.key,
                      plot.x +
                        (event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0),
                      plot.y + (event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0),
                      theme !== "farm",
                    );
                }}
              />
            );
          })}
        </div>
      </div>
      <div className="min-h-10 px-2 py-1 text-xs text-sidebar-muted-foreground" role="status">
        {hoverTask ? (
          <>
            <div className="truncate text-sidebar-foreground">
              {hoverAgent?.title ?? hoverTask.title}
            </div>
            <div className="wrap-break-word">
              {activityText} · {hoverTask.project.name} ·{" "}
              {hoverAgent?.provider ??
                gt`${plural({ count }, { one: part`${{ count }} agent`, other: part`${{ count }} agents` })}`}
              {hoverAgent?.model ? ` · ${hoverAgent.model}` : null}
            </div>
            {hoverAgent?.detail ? <div className="line-clamp-2">{hoverAgent.detail}</div> : null}
          </>
        ) : tasks.length ? (
          gt`Hover to inspect · drag to move. Shift + arrows moves a focused plot.`
        ) : theme === "farm" ? (
          gt`New threads will plant their first crops here.`
        ) : (
          gt`New threads will join your fleet here.`
        )}
      </div>
    </section>
  );
}

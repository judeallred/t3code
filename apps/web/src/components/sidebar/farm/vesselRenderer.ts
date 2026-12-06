import type { FarmAgent } from "./farmModel";
import { FARM_TILE } from "./farmModel";
import { FARM_WIDTH, type FarmHit, type FarmScenePlot } from "./farmRenderer";
import { robotScale } from "./robotSprites";

type FleetTheme = "space" | "navy";

import { shipLook, spacecraft, sailingShip, signal } from "./vesselArt";

export function drawFleet(
  ctx: CanvasRenderingContext2D,
  scenes: readonly FarmScenePlot[],
  height: number,
  frame: number,
  now: number,
  highlighted: string | null,
  viewport: { top: number; bottom: number },
  selected: string | null,
  theme: FleetTheme,
): FarmHit[] {
  ctx.save();
  const resolution = ctx.canvas.width / FARM_WIDTH;
  ctx.scale(resolution, resolution);
  ctx.beginPath();
  ctx.rect(0, viewport.top, FARM_WIDTH, viewport.bottom - viewport.top);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = theme === "space" ? "#101b2d" : "#173e53";
  ctx.fillRect(0, viewport.top, FARM_WIDTH, viewport.bottom - viewport.top);
  if (theme === "space") {
    for (let i = 0; i < Math.ceil((height * FARM_WIDTH) / 450); i++) {
      const x = (i * 73.13 + frame * 0.025) % FARM_WIDTH;
      const y = (i * 41.71 + frame * 0.06 * ((i % 3) + 1)) % height;
      if (y < viewport.top || y > viewport.bottom) continue;
      ctx.fillStyle = i % 7 ? "#657b99" : "#c8dfed";
      ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, i % 7 ? 0.5 : 1, i % 7 ? 0.5 : 1);
    }
  } else {
    for (let y = Math.floor(viewport.top / 9) * 9; y < viewport.bottom; y += 9) {
      for (let x = 0; x < FARM_WIDTH; x += 19) {
        const drift = Math.round(Math.sin(frame / 28 + y / 17 + x / 19) * 3 * 2) / 2;
        ctx.fillStyle = (x + y) % 3 ? "#245467" : "#326e7c";
        ctx.fillRect(x + drift, y, 8, 0.5);
        ctx.fillRect(x + drift + 6, y + 0.5, 5, 0.5);
      }
    }
  }
  const hits: FarmHit[] = [];
  const vessels: {
    agent: FarmAgent;
    key: string;
    x: number;
    y: number;
    width: number;
    height: number;
    angle: number;
    progress: number;
    outline: string;
  }[] = [];
  for (const scene of scenes) {
    const { task, plot } = scene;
    const x = 16 + plot.x * FARM_TILE,
      y = 16 + plot.y * FARM_TILE;
    const w = plot.width * FARM_TILE - 4,
      h = plot.height * FARM_TILE - 4;
    if (y + h + 30 < viewport.top || y - 30 > viewport.bottom) continue;
    const progress =
      scene.harvestedAt === undefined ? 0 : Math.min(1, (now - scene.harvestedAt) / 1200);
    const color = task.key === highlighted ? "#f2ca72" : task.key === selected ? "#8cbfff" : null;
    if (color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      for (const [sx, sy] of [
        [x, y],
        [x + w, y],
        [x, y + h],
        [x + w, y + h],
      ]) {
        ctx.beginPath();
        ctx.moveTo(sx!, sy! + (sy === y ? 5 : -5));
        ctx.lineTo(sx!, sy!);
        ctx.lineTo(sx! + (sx === x ? 5 : -5), sy!);
        ctx.stroke();
      }
    }
    if (scene.harvestedAt === undefined)
      hits.push({ plotKey: task.key, agent: null, x, y, width: w, height: h });
    const columns = Math.max(1, Math.ceil(Math.sqrt((task.agents.length * w) / h)));
    const rows = Math.max(1, Math.ceil(task.agents.length / columns));
    task.agents.forEach((agent, i) => {
      const cellW = w / columns,
        cellH = h / rows;
      const strength = robotScale(agent.model);
      const width = Math.min(cellW + 4, 40 * strength),
        shipHeight = Math.min(cellH + 4, 48 * strength);
      const blocked = agent.activity === "question" || agent.activity === "offline";
      const angle = blocked
        ? frame / 48 + Math.sin(frame / 18) * 0.16
        : theme === "navy"
          ? Math.sin(frame / 36 + i) * 0.025
          : 0;
      vessels.push({
        agent,
        key: task.key,
        x: x + cellW * ((i % columns) + 0.5),
        y: y + cellH * (Math.floor(i / columns) + 0.5) - progress * 18,
        width,
        height: shipHeight,
        angle,
        progress,
        outline: color ?? shipLook(agent).light,
      });
    });
  }
  for (const vessel of vessels) {
    const { agent, x, y, width, height: shipHeight, angle, progress } = vessel;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale((width / 40) * (1 - progress), (shipHeight / 48) * (1 - progress));
    if (theme === "space") spacecraft(ctx, agent, frame, vessel.outline);
    else sailingShip(ctx, agent, frame, vessel.outline);
    ctx.restore();
    if (progress === 0) {
      ctx.save();
      signal(ctx, agent, x, y - shipHeight / 2 - 6, frame);
      ctx.restore();
      const halfW =
        (Math.abs(width * Math.cos(angle)) + Math.abs(shipHeight * Math.sin(angle))) / 2 + 4;
      const halfH =
        (Math.abs(width * Math.sin(angle)) + Math.abs(shipHeight * Math.cos(angle))) / 2 + 4;
      const badge = ["question", "rest", "offline"].includes(agent.activity) ? 20 : 0;
      hits.push({
        plotKey: vessel.key,
        agent,
        x: x - halfW,
        y: y - halfH - badge,
        width: halfW * 2,
        height: halfH * 2 + badge,
      });
    }
  }
  ctx.restore();
  return hits;
}

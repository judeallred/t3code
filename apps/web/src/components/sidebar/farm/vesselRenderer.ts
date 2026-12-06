import type { FarmAgent } from "./farmModel";
import { FARM_TILE } from "./farmModel";
import { formationOffset } from "./fleetLayout";
import { FARM_WIDTH, cropForProject, type FarmHit, type FarmScenePlot } from "./farmRenderer";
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
      const layer = i % 3;
      const speed = [0.18, 0.55, 1.1][layer]!;
      const x = (((i * 73.13 - frame * speed) % FARM_WIDTH) + FARM_WIDTH) % FARM_WIDTH;
      const y = (i * 41.71) % height;
      if (y < viewport.top || y > viewport.bottom) continue;
      const length = [1, 2, 4][layer]!;
      const starX = Math.round(x * 2) / 2;
      const starY = Math.round(y * 2) / 2;
      ctx.fillStyle = ["#4e627f", "#8095b0", "#bdcfe1"][layer]!;
      ctx.fillRect(starX, starY, length, 0.5);
      if (starX + length > FARM_WIDTH) ctx.fillRect(starX - FARM_WIDTH, starY, length, 0.5);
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
    departing: boolean;
    outline: string;
    livery: { color: string; kind: number };
  }[] = [];
  for (const scene of scenes) {
    const { task, plot } = scene;
    const offset = formationOffset(task.key);
    const x = 16 + plot.x * FARM_TILE + offset.x,
      y = 16 + plot.y * FARM_TILE + offset.y;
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
      const width = Math.min(cellW + 4, 48 * strength),
        shipHeight = Math.min(cellH + 4, (theme === "space" ? 32 : 44) * strength);
      const blocked = agent.activity === "question" || agent.activity === "offline";
      const heading = 0;
      const angle = blocked
        ? heading + ((frame / 48) % (Math.PI * 2)) + Math.sin(frame / 18) * 0.16
        : theme === "navy"
          ? Math.sin(frame / 36 + i) * 0.025
          : heading;
      vessels.push({
        agent,
        key: task.key,
        x: x + cellW * ((i % columns) + 0.5),
        y: y + cellH * (Math.floor(i / columns) + 0.5),
        width,
        height: shipHeight,
        angle,
        progress,
        departing: scene.harvestedAt !== undefined,
        outline: color ?? shipLook(agent).light,
        livery: cropForProject(task.project.key),
      });
    });
  }
  for (const vessel of vessels) {
    const { agent, x, y, width, height: shipHeight, angle, progress } = vessel;
    const launch = Math.max(0, Math.min(1, (progress - 0.3) / 0.55));
    const jumpX = theme === "space" && vessel.departing ? launch ** 3 * (FARM_WIDTH + width) : 0;
    if (theme === "space" && vessel.departing) {
      ctx.save();
      ctx.globalAlpha = (1 - progress) * 0.9;
      ctx.fillStyle = "#83deff";
      const charge = Math.min(1, progress / 0.3);
      ctx.fillRect(x - width / 2 - 4, y - shipHeight / 2 - 2, 1, (shipHeight + 4) * charge);
      ctx.fillRect(x - width / 2 - 4, y - 0.5, width / 2 + charge * 12 + jumpX, 1);
      for (let i = 0; i < 4; i++)
        ctx.fillRect(x - width / 2 - jumpX * 0.2, y - 4 + i * 2, width / 2 + jumpX, 0.5);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha =
      theme === "space" && vessel.departing
        ? 1 - Math.max(0, (progress - 0.85) / 0.15)
        : 1 - progress;
    ctx.translate(x + jumpX, y);
    ctx.rotate(
      vessel.departing && theme === "space" ? angle * (1 - Math.min(1, progress / 0.3)) : angle,
    );
    ctx.scale(
      (width / 48) * (theme === "space" ? 1 + launch * 2 : 1),
      (shipHeight / (theme === "space" ? 32 : 44)) * (theme === "space" ? 1 - launch * 0.85 : 1),
    );
    if (theme === "space")
      spacecraft(
        ctx,
        vessel.departing ? { ...agent, activity: "working" } : agent,
        frame,
        vessel.outline,
        vessel.livery,
      );
    else if (!vessel.departing || progress < 0.3)
      sailingShip(ctx, agent, frame, vessel.outline, vessel.livery);
    ctx.restore();
    if (theme === "navy" && vessel.departing) {
      ctx.save();
      const burst = Math.sin(Math.min(1, progress / 0.55) * Math.PI);
      const radius = Math.round((width / 2 + 7) * burst);
      ctx.globalAlpha = 1 - progress;
      ctx.fillStyle = "#ed8745";
      ctx.fillRect(x - radius, y - radius / 2, radius * 2, radius);
      ctx.fillRect(x - radius / 2, y - radius, radius, radius * 2);
      ctx.fillStyle = "#ffc65c";
      ctx.fillRect(x - radius * 0.65, y - radius * 0.65, radius * 1.3, radius * 1.3);
      ctx.fillStyle = "#fff0ad";
      ctx.fillRect(x - radius * 0.35, y - radius * 0.35, radius * 0.7, radius * 0.7);
      ctx.globalAlpha = 1 - progress;
      for (let i = 0; i < 18; i++) {
        const distance = progress * (12 + (i % 5) * 7);
        const px = x + Math.sin(i * 7) * distance;
        const py = y + Math.cos(i * 11) * distance + progress * progress * 12;
        const size = 2 + (1 - progress) * ((i % 3) + 1);
        ctx.fillStyle = ["#fff0ad", "#ffc65c", "#ed8745", "#bd473c"][i % 4]!;
        ctx.fillRect(Math.round(px * 2) / 2, Math.round(py * 2) / 2, size, size);
      }
      ctx.fillStyle = "#b38c57";
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.translate(
          x + Math.sin(i * 7) * progress * width,
          y + Math.cos(i * 11) * progress * width + progress * progress * 18,
        );
        ctx.rotate(i + progress * (i % 2 ? 4 : -4));
        ctx.fillRect(-3, -0.5, 6, 1);
        ctx.restore();
      }
      ctx.fillStyle = "#535d63";
      ctx.globalAlpha = (1 - progress) * 0.5;
      for (let i = 0; i < 5; i++)
        ctx.fillRect(
          x + Math.sin(i * 5) * progress * 20,
          y - progress * 25 + Math.cos(i * 3) * 8,
          4 + progress * 7,
          4 + progress * 7,
        );
      ctx.restore();
    }
    if (!vessel.departing) {
      const halfW =
        (Math.abs(width * Math.cos(angle)) + Math.abs(shipHeight * Math.sin(angle))) / 2 + 4;
      const halfH =
        (Math.abs(width * Math.sin(angle)) + Math.abs(shipHeight * Math.cos(angle))) / 2 + 4;
      ctx.save();
      signal(ctx, agent, x, Math.max(viewport.top + 14, y - halfH - 2), frame);
      ctx.restore();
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

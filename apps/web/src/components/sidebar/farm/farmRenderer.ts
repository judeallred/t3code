import { drawRobot, robotScale } from "./robotSprites";
import { FARM_COLUMNS, FARM_TILE, type FarmAgent, type FarmPlot, type FarmTask } from "./farmModel";

export const FARM_WIDTH = FARM_COLUMNS * FARM_TILE + 32;
export interface FarmScenePlot {
  readonly task: FarmTask;
  readonly plot: FarmPlot;
  readonly harvestedAt?: number;
}
export interface FarmHit {
  readonly plotKey: string;
  readonly agent: FarmAgent | null;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const palette = {
  grass: "#314f3c",
  grassDark: "#284632",
  grassLight: "#426847",
  soil: "#724b33",
  furrow: "#513725",
  rim: "#ae8555",
  leaf: "#8cb95b",
  stem: "#5c8d47",
  gold: "#f2ca72",
  selectedRim: "#8cbfff",
  selectedSoil: "#435d74",
  hoveredSoil: "#89623e",
};

export function cropForProject(key: string) {
  let hash = 2166136261;
  for (const letter of key) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0;
  return {
    kind: (hash >>> 16) % 6,
    color: `hsl(${hash % 360} ${55 + ((hash >>> 9) % 20)}% ${60 + ((hash >>> 20) % 12)}%)`,
  };
}

function crop(
  ctx: CanvasRenderingContext2D,
  look: ReturnType<typeof cropForProject>,
  x: number,
  y: number,
  growth: number,
) {
  ctx.fillStyle = palette.stem;
  ctx.fillRect(x + 1, y - 1, 1, 3);
  ctx.fillStyle = palette.leaf;
  ctx.fillRect(x, y - 2, 3, 1);
  if (growth < 1) return;
  ctx.fillStyle = growth < 2 ? palette.leaf : look.color;
  switch (look.kind) {
    case 0:
      ctx.fillRect(x, y - 1, 3, 2);
      ctx.fillRect(x + 1, y + 1, 1, 2);
      break;
    case 1:
      ctx.fillRect(x - 1, y - 3, 5, 3);
      ctx.fillRect(x, y - 4, 3, 5);
      ctx.fillStyle = palette.stem;
      ctx.fillRect(x + 1, y - 3, 1, 2);
      break;
    case 2:
      ctx.fillRect(x, y - 5, 1, 4);
      ctx.fillRect(x + 2, y - 4, 1, 4);
      ctx.fillRect(x + 1, y - 6, 1, 5);
      break;
    case 3:
      ctx.fillRect(x - 1, y - 4, 2, 2);
      ctx.fillRect(x + 2, y - 3, 2, 2);
      ctx.fillRect(x, y - 1, 2, 2);
      break;
    case 4:
      ctx.fillRect(x, y - 5, 3, 1);
      ctx.fillRect(x - 1, y - 4, 5, 3);
      ctx.fillRect(x, y - 1, 3, 1);
      ctx.fillStyle = palette.gold;
      ctx.fillRect(x + 1, y - 3, 1, 1);
      break;
    default:
      ctx.fillRect(x, y - 4, 3, 5);
      ctx.fillStyle = palette.leaf;
      ctx.fillRect(x - 1, y - 2, 1, 4);
      ctx.fillRect(x + 3, y - 1, 1, 3);
  }
}

export function drawFarm(
  ctx: CanvasRenderingContext2D,
  scenes: ReadonlyArray<FarmScenePlot>,
  height: number,
  frame: number,
  now: number,
  highlighted: string | null,
  viewport = { top: 0, bottom: height },
  selected: string | null = null,
): FarmHit[] {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, viewport.top, FARM_WIDTH, viewport.bottom - viewport.top);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = palette.grass;
  ctx.fillRect(0, 0, FARM_WIDTH, height);
  for (let y = Math.floor(viewport.top / 4) * 4; y < viewport.bottom; y += 4) {
    for (let x = 0; x < FARM_WIDTH; x += 4) {
      const seed = (x * 13 + y * 7) % 31;
      ctx.fillStyle = seed < 5 ? palette.grassLight : palette.grassDark;
      if (seed < 8) ctx.fillRect(x + (seed % 3), y, 1, 1);
    }
  }
  ctx.fillStyle = palette.rim;
  for (let x = 1; x < FARM_WIDTH; x += 16) {
    ctx.fillRect(x, 1, 2, 4);
    ctx.fillRect(x, height - 5, 2, 4);
  }
  ctx.fillRect(0, 2, FARM_WIDTH, 1);
  ctx.fillRect(0, height - 3, FARM_WIDTH, 1);
  const hits: FarmHit[] = [];
  const workers: { agent: FarmAgent; plotKey: string; x: number; y: number; frame: number }[] = [];
  for (const scene of scenes) {
    const { task, plot, harvestedAt } = scene;
    if (
      (plot.y + plot.height) * FARM_TILE + 48 < viewport.top ||
      plot.y * FARM_TILE > viewport.bottom
    )
      continue;
    const x = 16 + plot.x * FARM_TILE,
      y = 16 + plot.y * FARM_TILE;
    const width = plot.width * FARM_TILE - 4,
      h = plot.height * FARM_TILE - 4;
    const cropLook = cropForProject(task.project.key);
    const harvest = harvestedAt === undefined ? 0 : Math.min(1, (now - harvestedAt) / 1200);
    const isSelected = task.key === selected;
    const isHovered = task.key === highlighted;
    const rim = isHovered ? palette.gold : isSelected ? palette.selectedRim : palette.rim;
    ctx.fillStyle = rim;
    ctx.fillRect(x, y, width, h);
    ctx.fillStyle = isSelected
      ? palette.selectedSoil
      : isHovered
        ? palette.hoveredSoil
        : palette.soil;
    ctx.fillRect(x + 1, y + 1, width - 2, h - 2);
    for (let row = 10; row < h - 2; row += 12) {
      ctx.fillStyle = palette.furrow;
      ctx.fillRect(x + 3, y + row, width - 6, 2);
      for (let column = 10; column < width - 3; column += 14) {
        if (harvest > 0 && (row + column) % 17 < harvest * 18) continue;
        const growth = task.agents.some((agent) => agent.activity === "working")
          ? (frame / 24 + column + row) % 4
          : 3;
        crop(ctx, cropLook, x + column, y + row, growth);
      }
    }
    if (isSelected || isHovered) {
      ctx.fillStyle = rim;
      ctx.fillRect(x, y, width, 2);
      ctx.fillRect(x, y + h - 2, width, 2);
      ctx.fillRect(x, y, 2, h);
      ctx.fillRect(x + width - 2, y, 2, h);
    }
    if (harvest > 0) {
      ctx.fillStyle = palette.gold;
      for (let i = 0; i < 8; i++) {
        const px = x + width / 2 + Math.sin(i * 9) * harvest * width;
        const py = y + h / 2 - harvest * 20 + Math.cos(i * 5) * harvest * h;
        ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
      }
      ctx.globalAlpha = harvest;
      ctx.fillStyle = palette.grass;
      ctx.fillRect(x, y, width, h);
      ctx.globalAlpha = 1;
      continue;
    }
    hits.push({ plotKey: task.key, agent: null, x, y, width, height: h });
    task.agents.forEach((agent, index) => {
      const phase = (frame + index * 17) % 128;
      const walking = agent.activity === "working";
      const largeRobot = robotScale(agent.model) > 1;
      const ax =
        x +
        (largeRobot ? 10 : 6) +
        (walking
          ? Math.round(((Math.sin(phase / 14) + 1) / 2) * (width - (largeRobot ? 42 : 34)))
          : (index * 26) % (width - 24));
      const ay =
        y +
        24 +
        (walking
          ? Math.round(((Math.cos(phase / 19) + 1) / 2) * Math.max(0, h - 54))
          : (Math.floor(index / 3) * 20) % Math.max(1, h - 44));
      workers.push({ agent, plotKey: task.key, x: ax, y: ay, frame: frame + index });
    });
  }
  for (const worker of workers.sort((a, b) => a.y - b.y)) {
    drawRobot(ctx, worker.agent, worker.x, worker.y, worker.frame);
    const scale = robotScale(worker.agent.model);
    const left = worker.x + 10 + Math.round(-10 * scale) - 1;
    const top = worker.y + 22 + Math.round(-48 * scale) - 1;
    hits.push({
      plotKey: worker.plotKey,
      agent: worker.agent,
      x: left,
      y: top,
      width: worker.x + 10 + Math.round(18 * scale) + 1 - left,
      height: worker.y + 22 + Math.round(2 * scale) + 1 - top,
    });
  }
  ctx.restore();
  return hits;
}

export function farmHitAt(hits: ReadonlyArray<FarmHit>, x: number, y: number): FarmHit | null {
  return (
    [...hits]
      .reverse()
      .find((hit) => x >= hit.x && x < hit.x + hit.width && y >= hit.y && y < hit.y + hit.height) ??
    null
  );
}

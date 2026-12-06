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
  leafLight: "#c2d88a",
  soilLight: "#906448",
  soilDark: "#60402d",
  woodLight: "#d3b484",
  woodDark: "#654a36",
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
  const pixel = (color: string, dx: number, dy: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + dx, y + dy, w, h);
  };
  pixel(palette.soilDark, -2, 1, 8, 1);
  pixel(palette.stem, 1, -3, 1, 5);
  pixel(palette.leaf, -1, -3, 3, 1);
  pixel(palette.leafLight, -1, -3, 1.5, 0.5);
  pixel(palette.leaf, 2, -4, 2, 1);
  if (growth < 1) return;
  const color = growth < 2 ? palette.leaf : look.color;
  switch (look.kind) {
    case 0:
      pixel(color, 0, -2, 4, 3);
      pixel(color, 1, 1, 2, 2);
      pixel(color, 1.5, 3, 1, 1);
      pixel(palette.leafLight, 0.5, -2, 0.5, 2);
      pixel(palette.soilDark, 2, -0.5, 1.5, 0.5);
      pixel(palette.soilDark, 1.5, 1.5, 1, 0.5);
      break;
    case 1:
      pixel(palette.stem, -2, -5, 8, 5);
      pixel(color, -1, -6, 6, 7);
      pixel(color, -2, -4, 8, 3);
      pixel(palette.leafLight, -0.5, -5, 4, 0.5);
      pixel(palette.stem, 0, -4, 0.5, 4);
      pixel(palette.stem, 3, -3, 0.5, 3);
      pixel(palette.leafLight, 1, -2, 1, 1);
      break;
    case 2:
      for (let stalk = 0; stalk < 3; stalk++) {
        const dx = stalk * 2 - 1;
        const top = -7 + (stalk % 2);
        pixel(palette.stem, dx + 0.5, top, 0.5, 8);
        for (let grain = 0; grain < 3; grain++) {
          pixel(color, dx, top + grain * 2, 2, 1.5);
          pixel(palette.leafLight, dx, top + grain * 2, 0.5, 0.5);
        }
      }
      break;
    case 3:
      pixel(palette.leaf, -2, -5, 7, 5);
      for (const [dx, dy] of [
        [-1, -5],
        [2, -4],
        [0, -1],
      ]) {
        pixel(color, dx!, dy!, 3, 2.5);
        pixel(palette.leafLight, dx! + 0.5, dy!, 0.5, 0.5);
        pixel(palette.stem, dx! + 2, dy! + 1.5, 1, 1);
      }
      break;
    case 4:
      pixel(color, 0, -7, 3, 7);
      pixel(color, -2, -5, 7, 3);
      pixel(palette.leafLight, 0, -6.5, 1, 1);
      pixel(palette.gold, 0, -5, 3, 3);
      pixel(palette.soilDark, 1, -4, 0.5, 0.5);
      pixel(palette.gold, -1, -4, 1, 1);
      break;
    default:
      pixel(color, 0, -7, 4, 8);
      pixel(palette.leaf, -2, -3, 2, 6);
      pixel(palette.leaf, 4, -2, 2, 5);
      pixel(palette.leafLight, -1, -3, 0.5, 4);
      for (let row = -6; row < 0; row += 2) {
        pixel(palette.leafLight, 0.5, row, 0.5, 1);
        pixel(palette.soilDark, 2.5, row + 0.5, 0.5, 0.5);
      }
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
  const resolution = ctx.canvas.width / FARM_WIDTH;
  ctx.scale(resolution, resolution);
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
      if (seed < 8) {
        ctx.fillRect(x + (seed % 3), y, 0.5, 1.5);
        if (seed < 3) ctx.fillRect(x + 0.5, y + 1, 1, 0.5);
      }
      if (seed === 12) {
        ctx.fillStyle = "#788274";
        ctx.fillRect(x + 1, y + 1, 1, 0.5);
        ctx.fillStyle = palette.grassDark;
        ctx.fillRect(x + 1.5, y + 1.5, 1, 0.5);
      }
    }
  }
  for (const edge of [1, height - 7]) {
    ctx.fillStyle = palette.woodDark;
    ctx.fillRect(0, edge + 3, FARM_WIDTH, 2);
    ctx.fillStyle = palette.rim;
    ctx.fillRect(0, edge + 2, FARM_WIDTH, 1.5);
    ctx.fillStyle = palette.woodLight;
    ctx.fillRect(0, edge + 2, FARM_WIDTH, 0.5);
    for (let x = 2; x < FARM_WIDTH; x += 16) {
      ctx.fillStyle = palette.woodDark;
      ctx.fillRect(x, edge + 1, 3, 6);
      ctx.fillStyle = palette.rim;
      ctx.fillRect(x, edge, 2, 6);
      ctx.fillStyle = palette.woodLight;
      ctx.fillRect(x, edge, 0.5, 5);
      ctx.fillStyle = palette.woodDark;
      ctx.fillRect(x + 1, edge + 3, 0.5, 0.5);
    }
  }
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
    ctx.fillStyle = palette.soilLight;
    ctx.fillRect(x + 1, y + 1, width - 2, 0.5);
    ctx.fillStyle = palette.soilDark;
    ctx.fillRect(x + width - 1.5, y + 2, 0.5, h - 3);
    for (let row = 10; row < h - 2; row += 12) {
      ctx.fillStyle = palette.furrow;
      ctx.fillRect(x + 3, y + row, width - 6, 1);
      ctx.fillStyle = palette.soilLight;
      ctx.fillRect(x + 3.5, y + row + 1, width - 7, 0.5);
      for (let clod = 4; clod < width - 4; clod += 7) {
        ctx.fillStyle = (clod + row) % 3 ? palette.soilDark : palette.soilLight;
        ctx.fillRect(x + clod, y + row + 3.5, 1, 0.5);
      }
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

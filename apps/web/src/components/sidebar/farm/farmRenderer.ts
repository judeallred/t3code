import { FARM_COLUMNS, FARM_TILE, type FarmAgent, type FarmPlot, type FarmTask } from "./farmModel";

export const FARM_WIDTH = FARM_COLUMNS * FARM_TILE + 16;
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
  ink: "#222c33",
  skin: "#edc498",
  white: "#f2ebd6",
  water: "#78b9c4",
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

function providerLook(provider: string): { shirt: string; hat: string; kind: number } {
  const name = provider.toLowerCase();
  if (/claude|anthropic/.test(name)) return { shirt: "#d78563", hat: "#f0bc85", kind: 1 };
  if (/codex|gpt|openai/.test(name)) return { shirt: "#73b5a0", hat: "#e5ede1", kind: 0 };
  if (/gemini|google/.test(name)) return { shirt: "#7c91da", hat: "#c3b5f3", kind: 2 };
  let hash = 0;
  for (const letter of name) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return [
    { shirt: "#b598cd", hat: "#e1caeb", kind: 2 },
    { shirt: "#cba855", hat: "#ead59a", kind: 1 },
    { shirt: "#78a7c4", hat: "#bfd9df", kind: 0 },
  ][hash % 3]!;
}

function farmer(
  ctx: CanvasRenderingContext2D,
  agent: FarmAgent,
  x: number,
  y: number,
  frame: number,
) {
  const { shirt, hat, kind } = providerLook(agent.provider);
  const working = agent.activity === "working";
  const step = working && frame % 8 < 4 ? 1 : 0;
  const rect = (color: string, dx: number, dy: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + dx, y + dy, w, h);
  };
  rect("#23352e", 0, 10, 10, 2);
  if (agent.activity === "rest") {
    rect(shirt, 1, 6, 6, 3);
    rect(palette.skin, 6, 5, 3, 3);
    rect(hat, 6, 4, 4, 2);
    rect(palette.ink, 1, 9, 3, 1);
    rect(palette.white, 8, 0, 3, 1);
    rect(palette.white, 10, -2, 3, 1);
    return;
  }
  rect(palette.ink, 2, 8 + step, 2, 3 - step);
  rect(palette.ink, 6, 8, 2, 3);
  rect(shirt, 2, 5, 6, 4);
  rect(palette.skin, 3, 1, 5, 4);
  rect(hat, 2, 0, 7, 2);
  rect(hat, kind === 1 ? 0 : 1, 2, kind === 2 ? 9 : 10, 1);
  if (kind === 0) {
    rect(palette.ink, 3, 3, 2, 1);
    rect(palette.ink, 6, 3, 2, 1);
  } else {
    rect(palette.ink, 6, 3, 1, 1);
  }
  if (agent.activity === "question") {
    rect(palette.skin, 0, 1, 2, 5);
    rect(shirt, 1, 5, 2, 2);
    rect(palette.ink, 3, -10, 7, 11);
    const alpha = 0.6 + 0.4 * Math.sin(frame / 2) ** 2;
    ctx.globalAlpha = alpha;
    rect(palette.gold, 4, -8, 4, 1);
    rect(palette.gold, 7, -7, 1, 2);
    rect(palette.gold, 5, -5, 3, 1);
    rect(palette.gold, 5, -4, 1, 1);
    rect(palette.gold, 5, -2, 1, 1);
    ctx.globalAlpha = 1;
  } else if (working) {
    rect(palette.skin, 8, 5 + step, 2, 2);
    rect(palette.rim, 10, 4 + step, 1, 7);
    rect(frame % 24 < 12 ? palette.white : palette.water, 9, 9 + step, 4, 2);
  } else if (agent.activity === "offline") {
    rect("#e69b78", 4, -5, 1, 3);
    rect("#e69b78", 4, -1, 1, 1);
  } else {
    rect(palette.white, 4, -3, 1, 1);
    rect(palette.white, 6, -3, 1, 1);
    rect(palette.white, 8, -3, 1, 1);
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
  for (let x = 1; x < FARM_WIDTH; x += 8) {
    ctx.fillRect(x, 1, 2, 4);
    ctx.fillRect(x, height - 5, 2, 4);
  }
  ctx.fillRect(0, 2, FARM_WIDTH, 1);
  ctx.fillRect(0, height - 3, FARM_WIDTH, 1);
  const hits: FarmHit[] = [];
  for (const scene of scenes) {
    const { task, plot, harvestedAt } = scene;
    if (
      (plot.y + plot.height) * FARM_TILE + 24 < viewport.top ||
      plot.y * FARM_TILE > viewport.bottom
    )
      continue;
    const x = 8 + plot.x * FARM_TILE,
      y = 8 + plot.y * FARM_TILE;
    const width = plot.width * FARM_TILE - 2,
      h = plot.height * FARM_TILE - 2;
    const cropLook = cropForProject(task.project.key);
    const harvest = harvestedAt === undefined ? 0 : Math.min(1, (now - harvestedAt) / 1200);
    ctx.fillStyle = task.key === highlighted ? palette.gold : palette.rim;
    ctx.fillRect(x, y, width, h);
    ctx.fillStyle = palette.soil;
    ctx.fillRect(x + 1, y + 1, width - 2, h - 2);
    for (let row = 5; row < h - 2; row += 6) {
      ctx.fillStyle = palette.furrow;
      ctx.fillRect(x + 3, y + row, width - 6, 2);
      for (let column = 5; column < width - 3; column += 7) {
        if (harvest > 0 && (row + column) % 17 < harvest * 18) continue;
        const growth = task.agents.some((agent) => agent.activity === "working")
          ? (frame / 24 + column + row) % 4
          : 3;
        crop(ctx, cropLook, x + column, y + row, growth);
      }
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
      const ax =
        x +
        3 +
        (walking
          ? Math.round(((Math.sin(phase / 14) + 1) / 2) * (width - 17))
          : (index * 13) % (width - 12));
      const ay =
        y +
        12 +
        (walking
          ? Math.round(((Math.cos(phase / 19) + 1) / 2) * Math.max(0, h - 27))
          : (Math.floor(index / 3) * 10) % Math.max(1, h - 22));
      farmer(ctx, agent, ax, ay, frame + index);
      hits.push({ plotKey: task.key, agent, x: ax - 1, y: ay - 9, width: 14, height: 22 });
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

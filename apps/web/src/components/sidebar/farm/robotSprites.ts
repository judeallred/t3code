import type { FarmAgent } from "./farmModel";

const palette = {
  ink: "#222c33",
  white: "#f2ebd6",
  water: "#78b9c4",
  gold: "#f2ca72",
  rim: "#ae8555",
  done: "#87e3a4",
};

export function robotScale(model: string | undefined): number {
  const name = model?.toLowerCase() ?? "";
  if (/(?:^|[-_/:. ])(fable|astra|ultra|heavy|large)(?:$|[-_/:. ])/.test(name)) return 1.25;
  if (/(?:^|[-_/:. ])(haiku|luna|mini|nano|flash|lite|small)(?:$|[-_/:. ])/.test(name)) return 0.75;
  return 1;
}

function robotLook(provider: string): {
  shell: string;
  accent: string;
  outline: string;
  kind: "box" | "android" | "octopus";
} {
  const name = provider.toLowerCase();
  if (/gemini|google/.test(name))
    return { shell: "#9aca58", accent: "#d6f19a", outline: "#c7e972", kind: "android" };
  if (/codex/.test(name))
    return { shell: "#aab4be", accent: "#dce6ed", outline: "#75b6ef", kind: "box" };
  if (/gpt|openai/.test(name))
    return { shell: "#65b9aa", accent: "#b9eee0", outline: "#59e3ce", kind: "octopus" };
  if (/claude|anthropic/.test(name))
    return { shell: "#d78563", accent: "#f0bc85", outline: "#ffb493", kind: "box" };
  let hash = 0;
  for (const letter of name) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return [
    { shell: "#b598cd", accent: "#e1caeb", outline: "#d4adf5", kind: "box" as const },
    { shell: "#cba855", accent: "#ead59a", outline: "#f4cf74", kind: "octopus" as const },
    { shell: "#78a7c4", accent: "#bfd9df", outline: "#8dd0f0", kind: "android" as const },
  ][hash % 3]!;
}

interface PixelRect {
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly pulsing: boolean;
}

function robotArtwork(agent: FarmAgent, frame: number): PixelRect[] {
  const pixels: PixelRect[] = [];
  const { shell, accent, kind } = robotLook(agent.provider);
  const scale = robotScale(agent.model);
  const working = agent.activity === "working";
  const step = working && frame % 8 < 4 ? 1 : 0;
  let pulsing = false;
  const rect = (color: string, dx: number, dy: number, w: number, h: number) => {
    const x = Math.round((dx - 10) * scale) + 10;
    const y = Math.round((dy - 22) * scale) + 22;
    const width = Math.round((dx + w - 10) * scale) + 10 - x;
    const height = Math.round((dy + h - 22) * scale) + 22 - y;
    if (width && height) pixels.push({ color, x, y, width, height, pulsing });
  };
  const shadow = kind === "android" ? "#699734" : kind === "octopus" ? "#3d8d86" : "#73818e";
  if (kind === "octopus") {
    rect(shell, 4, -1, 12, 1);
    rect(shell, 2, 0, 16, 2);
    rect(shell, 1, 2, 18, 7);
    rect(shell, 2, 9, 16, 2);
    rect(shadow, 16, 3, 3, 5);
    rect(shadow, 3, 9, 14, 2);
    rect(accent, 3, 1, 6, 1);
    rect(accent, 2, 2, 2, 3);
    rect(palette.ink, 5, 4, 10, 4);
    rect(accent, 6, 5, 2, 1);
    rect(accent, 12, 5, 2, 1);
    rect(shell, 4, 10, 12, 6);
    rect(shell, 1, 13, 5, 3);
    rect(shell, 0, 16 + step, 4, 3);
    rect(shell, 2, 18 + step, 3, 2);
    rect(shell, 15, 13, 5, 3);
    rect(shell, 18, 16 - step, 5, 3);
    rect(shell, 20, 18 - step, 4, 2);
    rect(shell, 6, 15, 3, 5);
    rect(shell, 5, 19, 4, 3);
    rect(shell, 12, 15, 3, 6);
    rect(shell, 13, 20, 4, 2);
    rect(accent, 1, 16 + step, 1, 2);
    rect(accent, 3, 19 + step, 2, 1);
    rect(accent, 6, 20, 2, 1);
    rect(accent, 14, 21, 2, 1);
    rect(accent, 21, 18 - step, 2, 1);
    rect(shadow, 7, 16, 1, 3);
    rect(shadow, 13, 16, 1, 4);
  } else {
    rect(palette.ink, 4, 8, 12, 6);
    rect(palette.ink, 1, 12, 18, 7);
    if (kind === "android") {
      rect(shell, 4, 0, 12, 1);
      rect(shell, 2, 1, 16, 2);
      rect(shell, 1, 3, 18, 6);
      rect(shell, 2, 9, 16, 1);
      rect(shadow, 16, 4, 3, 5);
      rect(shadow, 3, 9, 14, 1);
      rect(accent, 4, 1, 7, 1);
      rect(shell, 3, -4, 1, 3);
      rect(shell, 2, -5, 1, 1);
      rect(shell, 16, -4, 1, 3);
      rect(shell, 17, -5, 1, 1);
      rect(palette.ink, 6, 5, 2, 2);
      rect(palette.ink, 13, 5, 2, 2);
    } else {
      rect(shell, 0, 1, 20, 8);
      rect(shell, 1, 0, 18, 10);
      rect(shadow, 1, 8, 18, 2);
      rect(shadow, 18, 2, 1, 6);
      rect(accent, 2, 1, 15, 1);
      rect(accent, 1, 2, 1, 5);
      rect(palette.ink, 4, 4, 3, 3);
      rect(palette.ink, 12, 4, 3, 3);
      rect(shell, 9, -4, 2, 4);
      rect(accent, 8, -6, 4, 2);
      rect(shadow, 10, -4, 1, 4);
    }
    rect(shell, 4, 12, 12, 8);
    rect(shadow, 4, 13, 2, 6);
    rect(shadow, 6, 19, 9, 1);
    rect(accent, 6, 12, 8, 1);
    rect(palette.ink, 7, 15, 6, 3);
    rect(accent, 9, 16, 2, 1);
    rect(accent, 14, 18, 1, 1);
    rect(shell, 0, 12, 3, 6);
    rect(shell, 17, 12, 3, 6);
    rect(accent, 1, 13, 1, 2);
    rect(accent, 18, 13, 1, 2);
    rect(palette.ink, 1, 16, 2, 1);
    rect(palette.ink, 17, 16, 2, 1);
    rect(shell, 1, 18, 2, 2);
    rect(shell, 17, 18, 2, 2);
    rect(shell, 4, 19 + step, 4, 3 - step);
    rect(shell, 12, 20 - step, 4, 2 + step);
    rect(shadow, 5, 21, 3, 1);
    rect(shadow, 13, 21, 3, 1);
  }
  if (agent.activity === "question" || agent.activity === "rest") {
    rect(palette.ink, 6, -26, 14, 20);
    rect("#33444a", 7, -25, 12, 1);
    if (agent.activity === "question") {
      rect(shell, 0, 2, 2, 12);
      rect(accent, 0, 0, 4, 3);
      rect(palette.ink, 1, 0, 2, 1);
      pulsing = true;
      rect(palette.gold, 9, -22, 6, 1);
      rect(palette.gold, 8, -21, 1, 2);
      rect(palette.gold, 15, -21, 1, 4);
      rect(palette.gold, 14, -17, 1, 1);
      rect(palette.gold, 11, -16, 4, 1);
      rect(palette.gold, 10, -15, 2, 3);
      rect(palette.gold, 10, -10, 2, 2);
      pulsing = false;
    } else {
      rect(palette.white, 8, -22, 10, 12);
      rect(palette.ink, 9, -21, 8, 10);
      rect(palette.done, 9, -15, 1, 2);
      rect(palette.done, 10, -14, 1, 2);
      rect(palette.done, 11, -13, 1, 1);
      rect(palette.done, 12, -14, 1, 1);
      rect(palette.done, 13, -15, 1, 1);
      rect(palette.done, 14, -16, 1, 1);
      rect(palette.done, 15, -17, 1, 1);
      rect(palette.done, 16, -19, 1, 2);
    }
  } else if (working) {
    rect(accent, 17, 10 + step, 3, 4);
    rect(palette.rim, 21, 8 + step, 2, 14);
    rect("#dbb984", 21, 8 + step, 1, 13);
    rect(frame % 24 < 12 ? palette.white : palette.water, 19, 19 + step, 7, 2);
    rect(frame % 24 < 12 ? "#a6b1b6" : "#488b9c", 20, 21 + step, 6, 1);
  } else if (agent.activity === "offline") {
    rect("#e69b78", 9, -10, 2, 5);
    rect("#e69b78", 9, -3, 2, 2);
  } else {
    rect(palette.white, 6, -8, 2, 2);
    rect(palette.white, 10, -8, 2, 2);
    rect(palette.white, 14, -8, 2, 2);
  }
  return pixels;
}

interface RobotSprite {
  readonly pixels: readonly PixelRect[];
  readonly outline: readonly { x: number; y: number; width: number }[];
}
const sprites = new Map<string, RobotSprite>();
const floodDirections = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

function exteriorOutline(pixels: readonly PixelRect[]): RobotSprite["outline"] {
  const minX = Math.min(...pixels.map((pixel) => pixel.x)) - 1;
  const minY = Math.min(...pixels.map((pixel) => pixel.y)) - 1;
  const width = Math.max(...pixels.map((pixel) => pixel.x + pixel.width)) + 1 - minX;
  const height = Math.max(...pixels.map((pixel) => pixel.y + pixel.height)) + 1 - minY;
  const occupied = new Uint8Array(width * height);
  for (const pixel of pixels) {
    for (let y = pixel.y; y < pixel.y + pixel.height; y++) {
      occupied.fill(
        1,
        (y - minY) * width + pixel.x - minX,
        (y - minY) * width + pixel.x - minX + pixel.width,
      );
    }
  }
  const outside = new Uint8Array(occupied.length);
  const queue = new Int32Array(occupied.length);
  let head = 0;
  let tail = 1;
  outside[0] = 1;
  while (head < tail) {
    const index = queue[head++]!;
    const x = index % width;
    const y = Math.floor(index / width);
    for (const [dx, dy] of floodDirections) {
      const nx = x + dx;
      const ny = y + dy;
      const next = ny * width + nx;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height || occupied[next] || outside[next])
        continue;
      outside[next] = 1;
      queue[tail++] = next;
    }
  }
  const outline = [];
  for (let y = 0; y < height; y++) {
    let start = -1;
    for (let x = 0; x <= width; x++) {
      let edge = false;
      if (x < width && outside[y * width + x]) {
        for (let dy = -1; dy <= 1 && !edge; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (
              x + dx >= 0 &&
              x + dx < width &&
              y + dy >= 0 &&
              y + dy < height &&
              occupied[(y + dy) * width + x + dx]
            )
              edge = true;
          }
        }
      }
      if (edge && start === -1) start = x;
      if (!edge && start !== -1) {
        outline.push({ x: minX + start, y: minY + y, width: x - start });
        start = -1;
      }
    }
  }
  return outline;
}

export function drawRobot(
  ctx: CanvasRenderingContext2D,
  agent: FarmAgent,
  x: number,
  y: number,
  frame: number,
) {
  const look = robotLook(agent.provider);
  const pose = agent.activity === "working" ? `${frame % 8 < 4}:${frame % 24 < 12}` : "still";
  const key = `${look.shell}:${look.kind}:${robotScale(agent.model)}:${agent.activity}:${pose}`;
  let sprite = sprites.get(key);
  if (!sprite) {
    const pixels = robotArtwork(agent, frame);
    sprite = { pixels, outline: exteriorOutline(pixels) };
    sprites.set(key, sprite);
  }
  ctx.fillStyle = "#23352e";
  ctx.fillRect(x, y + 20, 20, 3);
  ctx.fillStyle = look.outline;
  for (const edge of sprite.outline) ctx.fillRect(x + edge.x, y + edge.y, edge.width, 1);
  for (const pixel of sprite.pixels) {
    ctx.globalAlpha = pixel.pulsing ? 0.6 + 0.4 * Math.sin(frame / 2) ** 2 : 1;
    ctx.fillStyle = pixel.color;
    ctx.fillRect(x + pixel.x, y + pixel.y, pixel.width, pixel.height);
  }
  ctx.globalAlpha = 1;
  if (agent.activity === "question" || agent.activity === "rest") {
    const scale = robotScale(agent.model);
    const detail = (dx: number, dy: number, w: number, h: number) => {
      const left = Math.round(((dx - 10) * scale + 10) * 2) / 2;
      const top = Math.round(((dy - 22) * scale + 22) * 2) / 2;
      ctx.fillRect(x + left, y + top, w * scale, h * scale);
    };
    ctx.fillStyle = "#52646b";
    detail(7, -24, 0.5, 16);
    detail(7, -7.5, 12, 0.5);
    ctx.fillStyle = "#81969d";
    for (const dx of [7.5, 18]) {
      detail(dx, -24.5, 0.5, 0.5);
      detail(dx, -8.5, 0.5, 0.5);
    }
  }
}

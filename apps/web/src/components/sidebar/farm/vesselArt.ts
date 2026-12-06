import type { FarmAgent } from "./farmModel";
import { statusSign } from "./statusSign";

export function shipLook(agent: FarmAgent) {
  const name = agent.provider.toLowerCase();
  if (/gemini|google/.test(name))
    return { hull: "#9ac47c", light: "#d6eead", dark: "#4c7055", kind: 1 };
  if (/gpt|openai/.test(name) && !/codex/.test(name))
    return { hull: "#73b6b1", light: "#b5e3db", dark: "#386969", kind: 2 };
  if (/claude|anthropic/.test(name))
    return { hull: "#c48d70", light: "#f0c7a2", dark: "#76503f", kind: 2 };
  return { hull: "#9ba9be", light: "#d6dfeb", dark: "#4d596f", kind: 0 };
}
function polygon(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
  fill: string,
  stroke?: string,
) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }
}
function emblem(
  ctx: CanvasRenderingContext2D,
  livery: { color: string; kind: number },
  x: number,
  y: number,
) {
  ctx.fillStyle = livery.color;
  if (livery.kind % 3 === 0) ctx.fillRect(x - 2, y - 2, 4, 4);
  else if (livery.kind % 3 === 1)
    polygon(
      ctx,
      [
        [x, y - 3],
        [x + 3, y],
        [x, y + 3],
        [x - 3, y],
      ],
      livery.color,
    );
  else {
    ctx.fillRect(x - 3, y - 2, 2, 4);
    ctx.fillRect(x + 1, y - 2, 2, 4);
  }
}

export function spacecraft(
  ctx: CanvasRenderingContext2D,
  agent: FarmAgent,
  frame: number,
  outline: string,
  livery: { color: string; kind: number },
) {
  const look = shipLook(agent);
  const rect = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  if (agent.activity === "working") {
    const thrust = 8 + Math.sin(frame * 1.3) * 2;
    polygon(
      ctx,
      [
        [-23, -4],
        [-23, 4],
        [-24 - thrust, 0],
      ],
      "#418ccc",
    );
    polygon(
      ctx,
      [
        [-23, -2],
        [-23, 2],
        [-26 - thrust / 2, 0],
      ],
      "#bdefff",
    );
  }
  if (look.kind === 1) {
    polygon(
      ctx,
      [
        [-14, -5],
        [-8, -13],
        [5, -13],
        [14, -5],
      ],
      look.hull,
      outline,
    );
    polygon(
      ctx,
      [
        [-24, -4],
        [17, -4],
        [25, 0],
        [17, 6],
        [-20, 6],
        [-25, 1],
      ],
      look.hull,
      outline,
    );
    rect(look.dark, -20, 2, 37, 3);
    rect(look.light, -18, -3, 35, 0.5);
    rect("#213f4e", -6, -11, 10, 5);
    rect("#91cfdb", -5, -10, 8, 1);
  } else if (look.kind === 2) {
    polygon(
      ctx,
      [
        [-20, -5],
        [-9, -10],
        [9, -8],
        [21, -3],
        [25, 2],
        [14, 8],
        [-12, 8],
        [-22, 3],
      ],
      look.hull,
      outline,
    );
    polygon(
      ctx,
      [
        [-17, 4],
        [-6, 8],
        [-12, 14],
        [-21, 12],
        [-23, 7],
      ],
      look.dark,
      outline,
    );
    polygon(
      ctx,
      [
        [-6, 5],
        [5, 6],
        [0, 14],
        [-7, 16],
        [-13, 13],
      ],
      look.hull,
      outline,
    );
    rect(look.light, -10, -7, 16, 0.5);
    rect("#203b46", 5, -5, 9, 4);
    rect("#a6e3df", 6, -4, 6, 1);
    rect(livery.color, -19, 9, 5, 1);
    rect(livery.color, -7, 12, 5, 1);
  } else {
    polygon(
      ctx,
      [
        [-21, -6],
        [-11, -6],
        [-7, -13],
        [-3, -13],
        [2, -6],
        [14, -5],
        [25, 1],
        [15, 7],
        [-20, 7],
      ],
      look.hull,
      outline,
    );
    polygon(
      ctx,
      [
        [-17, 5],
        [-7, 5],
        [-12, 13],
        [-19, 13],
      ],
      look.dark,
      outline,
    );
    rect(look.light, -17, -5, 28, 0.5);
    rect("#223348", 10, -3, 9, 4);
    rect("#a6d9ea", 11, -2, 6, 1);
    rect(look.dark, -15, 4, 27, 2);
  }
  rect("#223043", -24, -3, 4, 6);
  rect(agent.activity === "working" ? "#a0e8ff" : "#46556a", -24, -2, 2, 4);
  rect(livery.color, -15, 0, 13, 1.5);
  rect(look.dark, -13, -4, 6, 3);
  emblem(ctx, livery, -9, -2);
  rect(look.light, 0, 4, 1, 1);
  rect("#dfae6a", 3, 4, 1, 1);
}

export function sailingShip(
  ctx: CanvasRenderingContext2D,
  agent: FarmAgent,
  frame: number,
  outline: string,
  livery: { color: string; kind: number },
) {
  const look = shipLook(agent);
  const working = agent.activity === "working";
  if (working) {
    ctx.fillStyle = "#6babb6";
    for (let i = 0; i < 4; i++) ctx.fillRect(-30 - i * 3 - (frame % 8) / 2, 13 + (i % 2), 4, 0.5);
  }
  polygon(
    ctx,
    [
      [-23, 3],
      [22, 3],
      [17, 14],
      [-15, 14],
      [-22, 9],
    ],
    "#68432b",
    outline,
  );
  polygon(
    ctx,
    [
      [-20, 4],
      [20, 4],
      [17, 8],
      [-18, 8],
    ],
    "#bd8d51",
  );
  ctx.fillStyle = "#dab77c";
  ctx.fillRect(-20, 3, 39, 1);
  ctx.fillStyle = livery.color;
  ctx.fillRect(-18, 8, 36, 1.5);
  ctx.fillStyle = "#382b24";
  ctx.fillRect(-16, 12, 31, 1);
  for (let x = -15; x < 17; x += 6) {
    ctx.fillStyle = "#352a27";
    ctx.fillRect(x, 10, 2, 1.5);
  }
  const masts = look.kind === 0 ? [-14, -2, 10] : look.kind === 1 ? [-9, 7] : [-1];
  for (const [index, x] of masts.entries()) {
    const top = -20 + (index === 0 ? 2 : 0);
    ctx.fillStyle = "#5b4029";
    ctx.fillRect(x, top, 1, 24);
    ctx.strokeStyle = "#84735b";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x - 10, 3);
    ctx.moveTo(x, top);
    ctx.lineTo(x + 11, 3);
    ctx.stroke();
    for (const y of [top + 4, top + 12]) {
      ctx.fillStyle = "#563e2b";
      ctx.fillRect(x - 6, y - 1, 13, 0.75);
      if (working) {
        const billow = Math.sin(frame / 6 + index) * 0.5;
        polygon(
          ctx,
          [
            [x - 5, y],
            [x + 5, y],
            [x + 7 + billow, y + 5],
            [x + 4, y + 8],
            [x - 5, y + 7],
          ],
          "#e9e1c5",
          "#9e947a",
        );
        ctx.fillStyle = "#fff1d3";
        ctx.fillRect(x - 4, y + 1, 8, 0.5);
        ctx.fillStyle = "#c5ba9d";
        ctx.fillRect(x + 4, y + 2, 0.5, 4);
        emblem(ctx, livery, x, y + 4);
      } else {
        ctx.fillStyle = "#ddd4b8";
        ctx.fillRect(x - 5, y, 11, 1.5);
        ctx.fillStyle = "#a89b80";
        ctx.fillRect(x - 4, y + 1, 9, 0.5);
      }
    }
    polygon(
      ctx,
      [
        [x + 1, top],
        [x + 7, top + 1],
        [x + 1, top + 3],
      ],
      livery.color,
    );
  }
  ctx.strokeStyle = "#68432b";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(18, 3);
  ctx.lineTo(29, -3);
  ctx.stroke();
  ctx.fillStyle = "#977047";
  ctx.fillRect(-21, -1, 8, 4);
  if (look.kind === 2) {
    for (let x = -12; x < 16; x += 7) {
      const stroke = working ? Math.sin(frame / 4) * 4 : 0;
      ctx.strokeStyle = "#d2ab6c";
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(x, 7);
      ctx.lineTo(x - 4 + stroke, 17);
      ctx.stroke();
      ctx.fillStyle = "#c5a36d";
      ctx.fillRect(x - 5 + stroke, 16, 3, 1.5);
    }
  }
}

export function signal(
  ctx: CanvasRenderingContext2D,
  agent: FarmAgent,
  x: number,
  y: number,
  frame: number,
) {
  if (agent.activity !== "question" && agent.activity !== "offline" && agent.activity !== "rest")
    return;
  ctx.translate(x - 14, y + 13);
  statusSign(agent.activity, (color, dx, dy, width, height, pulsing) => {
    ctx.globalAlpha = pulsing ? 0.85 + Math.sin(frame / 5) ** 2 * 0.15 : 1;
    ctx.fillStyle = color;
    ctx.fillRect(dx, dy, width, height);
  });
  ctx.globalAlpha = 1;
  ctx.strokeStyle = shipLook(agent).light;
  ctx.lineWidth = 0.5;
  ctx.strokeRect(4, -26, 20, 20);
}

import type { FarmAgent } from "./farmModel";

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

export function spacecraft(
  ctx: CanvasRenderingContext2D,
  agent: FarmAgent,
  frame: number,
  outline: string,
) {
  const look = shipLook(agent);
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  if (agent.activity === "working") {
    const thrust = 5 + (frame % 8 < 4 ? 3 : 0);
    for (const x of [-10, 8]) {
      polygon(
        ctx,
        [
          [x, 16],
          [x + 4, 16],
          [x + 2, 17 + thrust],
        ],
        "#4ba4da",
      );
      rect("#c5f2ff", x + 1, 16, 2, thrust / 2);
    }
  }
  if (look.kind === 1) {
    polygon(
      ctx,
      [
        [0, -23],
        [9, -16],
        [17, -4],
        [19, 8],
        [10, 17],
        [-10, 17],
        [-19, 8],
        [-17, -4],
        [-9, -16],
      ],
      look.dark,
      outline,
    );
    polygon(
      ctx,
      [
        [0, -20],
        [8, -13],
        [14, 0],
        [13, 10],
        [6, 15],
        [-6, 15],
        [-13, 10],
        [-14, 0],
        [-8, -13],
      ],
      look.hull,
    );
    rect(look.light, -9, -8, 18, 1);
    rect(look.light, -13, 1, 26, 1);
    rect(look.light, -9, 10, 18, 0.5);
  } else if (look.kind === 2) {
    for (const side of [-1, 1]) {
      polygon(
        ctx,
        [
          [side * 6, -12],
          [side * 16, -16],
          [side * 19, -11],
          [side * 14, 2],
          [side * 20, 12],
          [side * 15, 18],
          [side * 8, 9],
        ],
        look.hull,
        outline,
      );
      rect(look.light, side < 0 ? -18 : 13, 7, 5, 1);
    }
    polygon(
      ctx,
      [
        [0, -22],
        [8, -16],
        [9, 8],
        [4, 18],
        [-4, 18],
        [-9, 8],
        [-8, -16],
      ],
      look.hull,
      outline,
    );
    rect(look.light, -4, -16, 1, 28);
  } else {
    polygon(
      ctx,
      [
        [0, -24],
        [7, -16],
        [8, -4],
        [17, 6],
        [18, 16],
        [8, 12],
        [6, 19],
        [-6, 19],
        [-8, 12],
        [-18, 16],
        [-17, 6],
        [-8, -4],
        [-7, -16],
      ],
      look.hull,
      outline,
    );
    polygon(
      ctx,
      [
        [0, -20],
        [4, -13],
        [5, 10],
        [-5, 10],
        [-4, -13],
      ],
      look.dark,
    );
    rect(look.light, -16, 8, 7, 1);
    rect(look.light, 9, 8, 7, 1);
    rect(look.light, -6, -10, 1, 9);
  }
  rect("#1a2c40", -4, -12, 8, 6);
  rect("#89d8e9", -3, -11, 6, 2);
  rect("#d9f5f0", -3, -11, 2, 0.5);
  rect(look.dark, -5, 2, 10, 8);
  rect(look.light, -3, 4, 6, 0.5);
  for (const x of [-10, 8]) {
    rect("#263348", x, 13, 4, 4);
    rect(agent.activity === "working" ? "#a0e8ff" : "#46556a", x + 1, 16, 2, 1);
  }
  rect("#dfae6a", 3, 7, 1, 1);
}

export function sailingShip(
  ctx: CanvasRenderingContext2D,
  agent: FarmAgent,
  frame: number,
  outline: string,
) {
  const look = shipLook(agent);
  const working = agent.activity === "working";
  if (working) {
    ctx.strokeStyle = "#6babb6";
    ctx.lineWidth = 0.5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 8, 12);
      ctx.lineTo(side * (13 + (frame % 4)), 25);
      ctx.stroke();
    }
  }
  polygon(
    ctx,
    [
      [0, -24],
      [8, -15],
      [11, 7],
      [8, 18],
      [3, 23],
      [-3, 23],
      [-8, 18],
      [-11, 7],
      [-8, -15],
    ],
    "#533e30",
    outline,
  );
  polygon(
    ctx,
    [
      [0, -21],
      [6, -13],
      [8, 8],
      [5, 17],
      [-5, 17],
      [-8, 8],
      [-6, -13],
    ],
    "#b88b56",
  );
  ctx.fillStyle = "#d4af76";
  ctx.fillRect(-4, -11, 8, 27);
  ctx.fillStyle = "#795532";
  for (let y = -10; y < 17; y += 4) ctx.fillRect(-6, y, 12, 0.5);
  ctx.fillStyle = "#5a3925";
  ctx.fillRect(-9, 12, 18, 4);
  ctx.fillStyle = look.hull;
  ctx.fillRect(-8, 16, 16, 2);
  const masts = look.kind === 0 ? [-12, 0, 11] : look.kind === 1 ? [-7, 8] : [0];
  for (const y of masts) {
    ctx.fillStyle = "#49372b";
    ctx.fillRect(-0.5, y - 7, 1, 13);
    ctx.fillStyle = "#ddd4af";
    if (working) {
      const billow = frame % 12 < 6 ? 1 : 0;
      polygon(
        ctx,
        [
          [-12, y - 5],
          [11, y - 5],
          [13, y + billow],
          [9, y + 4],
          [-9, y + 4],
          [-13, y],
        ],
        "#e7dfc1",
        "#8c846c",
      );
      ctx.fillStyle = "#f6eed3";
      ctx.fillRect(-10, y - 4, 19, 0.5);
      ctx.fillStyle = "#b8b29c";
      ctx.fillRect(0, y - 3, 0.5, 6);
    } else {
      ctx.fillRect(-10, y - 2, 20, 2);
      ctx.fillStyle = "#a9a48c";
      ctx.fillRect(-9, y - 1, 18, 0.5);
    }
    ctx.fillStyle = "#5b4732";
    ctx.fillRect(-13, y - 5, 26, 0.5);
  }
  polygon(
    ctx,
    [
      [0, -24],
      [6, -22],
      [0, -19],
    ],
    look.hull,
  );
  ctx.fillStyle = "#292e2e";
  for (const side of [-1, 1])
    for (let y = -5; y < 12; y += 5) ctx.fillRect(side < 0 ? -8 : 7, y, 1.5, 1.5);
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
  ctx.translate(x - 13, y + 13);
  ctx.fillStyle = "#172832";
  ctx.fillRect(6, -26, 14, 20);
  ctx.strokeStyle = shipLook(agent).light;
  ctx.lineWidth = 0.5;
  ctx.strokeRect(6, -26, 14, 20);
  ctx.fillStyle = "#52646b";
  ctx.fillRect(7, -24, 0.5, 16);
  ctx.fillRect(7, -7.5, 12, 0.5);
  if (agent.activity === "rest") {
    ctx.strokeStyle = "#b7d9c1";
    ctx.lineWidth = 0.5;
    ctx.strokeRect(8.5, -22, 10, 12);
    ctx.strokeStyle = "#87e3a4";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(9, -15);
    ctx.lineTo(12, -12);
    ctx.lineTo(17, -19);
    ctx.stroke();
  } else {
    ctx.globalAlpha *= 0.65 + Math.sin(frame / 5) ** 2 * 0.35;
    ctx.fillStyle = "#f2ca72";
    ctx.fillRect(9, -22, 6, 1);
    ctx.fillRect(8, -21, 1, 2);
    ctx.fillRect(15, -21, 1, 4);
    ctx.fillRect(11, -17, 4, 1);
    ctx.fillRect(10, -16, 1, 4);
    ctx.fillRect(10, -10, 2, 2);
  }
}

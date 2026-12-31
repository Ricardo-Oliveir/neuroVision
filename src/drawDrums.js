// Desenho da bateria: peças em perspectiva, com cromado, pratos de latão e baquetas.
import { PADS } from './drums.js';

const TAU = Math.PI * 2;

function gradient(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
  return g;
}

const chrome = (ctx, x0, x1) => gradient(ctx, x0, 0, x1, 0, ['#4a515c', '#f7fbff', '#7d8794', '#e8eef5', '#3d434d']);

function ellipse(ctx, x, y, rx, ry, from = 0, to = TAU) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, from, to);
}

function line(ctx, x0, y0, x1, y1, width, style) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.stroke();
}

/** Tripé cromado até o chão. */
function stand(ctx, x, top, floor, spread, u) {
  line(ctx, x, top, x, floor - 22 * u, 5 * u, chrome(ctx, x - 3 * u, x + 3 * u));
  for (const side of [-1, 0, 1]) {
    line(ctx, x, floor - 22 * u, x + side * spread, floor - (side ? 0 : 8 * u), 4 * u, '#9aa4b2');
  }
}

/** Tambor: casco laqueado, aros, canoas e pele. */
function barrel(ctx, x, y, rx, depth, colors, hit, u) {
  const ry = rx * 0.34;
  const push = Math.sin(hit * Math.PI) * 5 * u;
  ctx.beginPath();
  ctx.moveTo(x - rx, y);
  ctx.lineTo(x - rx, y + depth);
  ctx.ellipse(x, y + depth, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(x + rx, y);
  ctx.closePath();
  ctx.fillStyle = gradient(ctx, x - rx, 0, x + rx, 0, [colors[0], colors[1], colors[2], colors[1], colors[0]]);
  ctx.fill();

  for (const k of [-0.82, -0.42, 0.42, 0.82]) {
    const lx = x + k * rx;
    const drop = Math.sqrt(1 - k * k) * ry;
    line(ctx, lx, y + drop + 4 * u, lx, y + depth + drop - 4 * u, 5 * u, chrome(ctx, lx - 3 * u, lx + 3 * u));
  }
  for (const rim of [y + depth, y]) {
    ellipse(ctx, x, rim, rx, ry, 0, rim === y ? TAU : Math.PI);
    ctx.lineWidth = 6 * u;
    ctx.strokeStyle = chrome(ctx, x - rx, x + rx);
    ctx.stroke();
  }
  const head = ctx.createRadialGradient(x, y + push, 0, x, y, rx);
  head.addColorStop(0, '#ffffff');
  head.addColorStop(0.6, '#e9e6de');
  head.addColorStop(1, '#b9b6ae');
  ellipse(ctx, x, y + push * 0.4, rx - 5 * u, ry - 3 * u);
  ctx.fillStyle = head;
  ctx.fill();
  ellipse(ctx, x, y + push, rx * 0.34, ry * 0.34);
  ctx.strokeStyle = 'rgba(90,85,75,.25)';
  ctx.lineWidth = u;
  ctx.stroke();
}

/** Prato de latão com sulcos e cúpula; balança quando é tocado. */
function cymbal(ctx, x, y, rx, tilt, u) {
  const ry = rx * 0.27;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ellipse(ctx, 0, 3 * u, rx, ry);
  ctx.fillStyle = '#6e5417';
  ctx.fill();
  ellipse(ctx, 0, 0, rx, ry);
  ctx.fillStyle = gradient(ctx, -rx, -ry, rx, ry, ['#8a6a1f', '#ffe9a0', '#b8902f', '#f6d777', '#7d5f1b']);
  ctx.fill();
  ctx.lineWidth = u;
  ctx.strokeStyle = 'rgba(80,55,10,.4)';
  for (let r = 0.3; r < 1; r += 0.11) {
    ellipse(ctx, 0, 0, rx * r, ry * r);
    ctx.stroke();
  }
  ellipse(ctx, 0, -2 * u, rx * 0.2, ry * 0.34);
  ctx.fillStyle = gradient(ctx, -rx * 0.2, 0, rx * 0.2, 0, ['#9c7a26', '#fff1b8', '#9c7a26']);
  ctx.fill();
  line(ctx, 0, -2 * u, 0, -12 * u, 4 * u, '#cfd6df');
  ctx.restore();
}

function kick(ctx, x, y, r, hit, u) {
  const s = 1 + Math.sin(hit * Math.PI) * 0.04;
  for (const side of [-1, 1]) line(ctx, x + side * r * 0.75, y + r * 0.5, x + side * r * 1.15, y + r * 1.08, 6 * u, '#aab3c0');
  ellipse(ctx, x, y, r * s, r * s);
  ctx.fillStyle = gradient(ctx, x - r, y - r, x + r, y + r, ['#e0293f', '#6d0716', '#b3142b']);
  ctx.fill();
  ellipse(ctx, x, y, r * 0.96 * s, r * 0.96 * s);
  ctx.lineWidth = 6 * u;
  ctx.strokeStyle = chrome(ctx, x - r, x + r);
  ctx.stroke();
  const head = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  head.addColorStop(0, '#3a3f4a');
  head.addColorStop(1, '#0b0d12');
  ellipse(ctx, x, y, r * 0.84 * s, r * 0.84 * s);
  ctx.fillStyle = head;
  ctx.fill();
  ellipse(ctx, x, y, r * 0.55 * s, r * 0.55 * s);
  ctx.strokeStyle = 'rgba(255,255,255,.16)';
  ctx.lineWidth = 2 * u;
  ctx.stroke();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.39;
    line(ctx, x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86, x + Math.cos(a) * r * 1.01, y + Math.sin(a) * r * 1.01, 7 * u, '#dfe5ec');
  }
}

export function drawDrums(ctx, drums, { x, y, w, h, unit: u }, time) {
  const floor = y + h * 0.99;
  ctx.save();
  ctx.fillStyle = gradient(ctx, 0, y + h * 0.4, 0, y + h, ['rgba(4,5,10,0)', 'rgba(4,5,10,.8)']);
  ctx.fillRect(x, y + h * 0.4, w, h * 0.6);
  ctx.lineCap = 'round';

  // De trás para a frente
  for (const id of ['prato', 'conducao', 'chimbal', 'bumbo', 'surdo', 'tom', 'caixa']) {
    const pad = PADS.find((p) => p.id === id);
    const age = (time - (drums.flash.get(id) ?? -1e9)) / 1000;
    const hit = age < 0.25 ? 1 - age / 0.25 : 0;
    const cx = x + pad.x * w;
    const cy = y + pad.y * h;
    const rx = pad.rx * w * 0.95;
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = 12 * u;

    if (pad.kind === 'cymbal') {
      const tilt = age < 1.2 ? 0.16 * Math.sin(age * 22) * Math.exp(-age * 3.5) : 0;
      stand(ctx, cx, cy, floor, rx * 0.4, u);
      if (id === 'chimbal') cymbal(ctx, cx, cy + 13 * u, rx, -tilt * 0.3, u);
      cymbal(ctx, cx, cy, rx, tilt, u);
    } else if (pad.kind === 'kick') {
      kick(ctx, cx, cy, Math.min(rx * 1.05, h * 0.17), hit, u);
    } else {
      const depth = h * pad.depth;
      if (id === 'surdo') {
        for (const side of [-1, 1]) line(ctx, cx + side * rx * 0.95, cy + depth * 0.4, cx + side * rx * 1.02, floor, 5 * u, '#aab3c0');
      } else {
        stand(ctx, cx, cy + depth, floor, rx * 0.5, u);
      }
      barrel(ctx, cx, cy, rx, depth, pad.shell, hit, u);
    }

    ctx.shadowBlur = 0;
    if (hit) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit;
      ellipse(ctx, cx, cy, rx * (1 + (1 - hit) * 0.5), rx * 0.34 * (1 + (1 - hit) * 0.9));
      ctx.lineWidth = 6 * u * hit + u;
      ctx.strokeStyle = pad.color;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.font = `600 ${11 * u}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = hit ? pad.color : 'rgba(255,255,255,.85)';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 4;
    ctx.fillText(pad.name, cx, cy - rx * 0.34 - 14 * u);
    ctx.shadowBlur = 0;
  }
  ctx.textAlign = 'start';
  ctx.restore();
}

/** Uma baqueta por mão, com a ponta exatamente onde a batida é detectada (ponta do indicador). */
export function drawSticks(ctx, hands, P, u) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const hand of hands) {
    const tip = P(hand.points[8]);
    const wrist = P(hand.points[0]);
    const dx = wrist.x - tip.x;
    const dy = wrist.y - tip.y;
    const length = Math.hypot(dx, dy) || 1;
    const end = { x: tip.x + (dx / length) * Math.max(length * 1.25, 120 * u), y: tip.y + (dy / length) * Math.max(length * 1.25, 120 * u) };
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 8 * u;
    line(ctx, end.x, end.y, tip.x, tip.y, 9 * u, gradient(ctx, end.x, end.y, tip.x, tip.y, ['#8a5526', '#d79a54', '#f4cf95']));
    ellipse(ctx, tip.x, tip.y, 8 * u, 8 * u);
    ctx.fillStyle = '#ffe9c4';
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

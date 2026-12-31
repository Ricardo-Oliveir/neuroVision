// Desenho do piano: corpo preto, teclas de marfim e ébano, tecla afundando e feixe de luz.
import { AREA, KEYS } from './keyboard.js';

const COLORS = ['#ff6b9d', '#ffa64d', '#ffe066', '#6bf0a8', '#63d8ff', '#8c9bff', '#d28bff'];

function vertical(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}

function box(ctx, x, y, w, h, radii, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radii);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawPiano(ctx, keyboard, { x, y, w, h, unit: u }, time) {
  const top = y + AREA.top * h;
  const height = (AREA.bottom - AREA.top) * h;
  const left = x + AREA.x0 * w;
  const width = (AREA.x1 - AREA.x0) * w;
  const lit = (note) => Math.max(0, 1 - (time - (keyboard.pressed.get(note) ?? -1e9)) / 550);
  const color = (note) => COLORS['CDEFGAB'.indexOf(note[0])];
  ctx.save();

  // Feixes de luz que sobem das teclas tocadas
  ctx.globalCompositeOperation = 'lighter';
  for (const key of KEYS) {
    const hit = lit(key.note);
    if (!hit) continue;
    const kx = x + key.x0 * w;
    const kw = (key.x1 - key.x0) * w;
    const reach = h * 0.3 * (1.2 - hit * 0.4);
    ctx.globalAlpha = hit * 0.75;
    ctx.fillStyle = vertical(ctx, top - reach, top, [[0, `${color(key.note)}00`], [1, color(key.note)]]);
    ctx.fillRect(kx, top - reach, kw, reach);
    ctx.globalAlpha = hit;
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${18 * u}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(key.note.replace('#', '♯'), kx + kw / 2, top - reach * (1 - hit) - 22 * u);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // Corpo do instrumento
  ctx.shadowColor = 'rgba(0,0,0,.65)';
  ctx.shadowBlur = 24 * u;
  ctx.shadowOffsetY = 8 * u;
  box(ctx, left - 12 * u, top - 24 * u, width + 24 * u, height + 34 * u, 10 * u,
    vertical(ctx, top - 24 * u, top + height, [[0, '#3a3f4b'], [0.08, '#15171d'], [1, '#08090c']]));
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#b3142b'; // feltro vermelho
  ctx.fillRect(left, top - 5 * u, width, 5 * u);

  ctx.textAlign = 'center';
  ctx.font = `600 ${11 * u}px system-ui, sans-serif`;
  for (const key of KEYS.filter((k) => !k.black)) {
    const hit = lit(key.note);
    const sink = hit > 0.45 ? 4 * u : 0;
    const kx = x + key.x0 * w + 1.5 * u;
    const kw = (key.x1 - key.x0) * w - 3 * u;
    const radius = [0, 0, 7 * u, 7 * u];
    box(ctx, kx, top, kw, height, radius, '#8d8a80'); // espessura da tecla
    box(ctx, kx, top, kw, height - 8 * u + sink, radius,
      vertical(ctx, top, top + height, [[0, '#c9c5ba'], [0.12, '#fffdf6'], [1, '#e9e5da']]));
    if (hit) {
      ctx.globalAlpha = hit * 0.8;
      box(ctx, kx, top, kw, height - 8 * u + sink, radius, color(key.note));
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#4a4d55';
    ctx.fillText(key.note, kx + kw / 2, top + height - 18 * u);
  }

  for (const key of KEYS.filter((k) => k.black)) {
    const hit = lit(key.note);
    const sink = hit > 0.45 ? 3 * u : 0;
    const kx = x + key.x0 * w;
    const kw = (key.x1 - key.x0) * w;
    const tall = height * 0.6;
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 8 * u;
    ctx.shadowOffsetY = 4 * u - sink;
    box(ctx, kx, top, kw, tall + sink, [0, 0, 5 * u, 5 * u],
      vertical(ctx, top, top + tall, [[0, '#050507'], [0.85, '#2a2d36'], [1, '#0c0d11']]));
    ctx.shadowColor = 'transparent';
    box(ctx, kx + kw * 0.18, top, kw * 0.64, tall - 10 * u + sink, [0, 0, 4 * u, 4 * u],
      vertical(ctx, top, top + tall, [[0, '#101116'], [1, '#41454f']]));
    if (hit) {
      ctx.globalAlpha = hit;
      box(ctx, kx + kw * 0.18, top, kw * 0.64, tall - 10 * u + sink, 4 * u, color(key.note));
      ctx.globalAlpha = 1;
    }
  }
  ctx.textAlign = 'start';
  ctx.restore();
}

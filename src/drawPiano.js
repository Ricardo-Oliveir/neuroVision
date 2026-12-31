// Teclado colorido com as notas caindo, placar e mensagens.
import { AREA, KEYS, NAMES, COLORS } from './keyboard.js';
import { LEAD } from './player.js';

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

function text(ctx, value, x, y, size, color = '#fff', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

export function drawPiano(ctx, keyboard, player, { x, y, w, h, unit: u }, time) {
  const top = y + AREA.top * h;
  const height = (AREA.bottom - AREA.top) * h;
  const lit = (note) => Math.max(0, 1 - (time - (keyboard.pressed.get(note) ?? -1e9)) / 450);
  const lane = (note) => {
    const key = KEYS.find((k) => k.note === note);
    return { left: x + key.x0 * w, size: (key.x1 - key.x0) * w };
  };
  const next = player.playing ? player.next : null;
  ctx.save();
  ctx.textAlign = 'center';

  // Escurece a imagem para as notas aparecerem e marca as raias
  ctx.fillStyle = 'rgba(5,6,14,.45)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.08)';
  for (const key of KEYS) ctx.fillRect(x + key.x0 * w, y, 1, AREA.top * h);

  // Notas caindo
  if (player.playing) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, AREA.top * h);
    ctx.clip();
    const speed = (AREA.top * h) / LEAD; // pixels por segundo
    for (const n of player.notes) {
      if (n.state === 'hit') continue;
      const bottom = top - (n.time - player.time) * speed;
      const tall = Math.max(30 * u, n.length * speed - 8 * u);
      if (bottom < y || bottom - tall > top) continue;
      const { left, size } = lane(n.note);
      const color = n.state === 'missed' ? '#6b6f7a' : COLORS[n.note[0]];
      ctx.shadowColor = color;
      ctx.shadowBlur = (n === next ? 26 : 12) * u;
      box(ctx, left + size * 0.12, bottom - tall, size * 0.76, tall, 12 * u, color);
      ctx.shadowBlur = 0;
      box(ctx, left + size * 0.2, bottom - tall + 4 * u, size * 0.18, tall - 8 * u, 6 * u, 'rgba(255,255,255,.35)');
      text(ctx, NAMES[n.note[0]], left + size / 2, bottom - 10 * u, 16 * u, '#10121a');
    }
    ctx.restore();
  }

  // Linha de acerto
  ctx.shadowColor = '#fff';
  ctx.shadowBlur = 14 * u;
  ctx.fillStyle = '#fff';
  ctx.fillRect(x + AREA.x0 * w, top - 5 * u, (AREA.x1 - AREA.x0) * w, 4 * u);
  ctx.shadowBlur = 0;

  for (const key of KEYS) {
    const { left, size } = lane(key.note);
    const color = COLORS[key.note[0]];
    const hit = lit(key.note);
    const sink = hit > 0.4 ? 5 * u : 0;
    const waiting = next?.note === key.note && next.time - player.time < 0.4;
    const kx = left + 3 * u;
    const kw = size - 6 * u;
    box(ctx, kx, top + 5 * u, kw, height, 12 * u, 'rgba(0,0,0,.55)');
    box(ctx, kx, top + sink, kw, height - 6 * u, 12 * u,
      vertical(ctx, top, top + height, [[0, '#ffffff'], [1, '#d9dce6']]));
    box(ctx, kx, top + sink + height - 6 * u - height * 0.3, kw, height * 0.3, [0, 0, 12 * u, 12 * u], color);
    if (hit || waiting) {
      ctx.globalAlpha = hit ? hit * 0.85 : 0.35 + 0.3 * Math.sin(time / 110);
      box(ctx, kx, top + sink, kw, height - 6 * u, 12 * u, color);
      ctx.globalAlpha = 1;
    }
    text(ctx, NAMES[key.note[0]], left + size / 2, top + sink + height * 0.56, 19 * u, '#222634');
    if (hit) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3 * u;
      ctx.beginPath();
      ctx.arc(left + size / 2, top, (1 - hit) * size * 0.8 + 10 * u, Math.PI, 0);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // Placar e mensagens
  const middle = x + w / 2;
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 8;
  if (player.playing) {
    const done = player.notes.filter((n) => n.state !== 'waiting').length / player.notes.length;
    text(ctx, player.title, middle, y + h * 0.17, 17 * u);
    if (player.mode !== 'ouvir') {
      text(ctx, `acertos ${player.hits}   sequência ${player.streak}`, middle, y + h * 0.17 + 24 * u, 14 * u, '#ffe066');
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.2)';
    ctx.fillRect(x, y, w, 5 * u);
    ctx.fillStyle = '#6bf0a8';
    ctx.fillRect(x, y, w * done, 5 * u);
  } else if (player.finished) {
    text(ctx, 'Música concluída!', middle, y + h * 0.35, 34 * u, '#ffe066');
    if (player.mode !== 'ouvir') {
      text(ctx, `${player.hits} de ${player.notes.length} notas · ${player.mistakes} erros`, middle, y + h * 0.35 + 34 * u, 17 * u);
    }
  } else {
    text(ctx, 'Escolha a música e aperte Tocar', middle, y + h * 0.35, 20 * u);
    text(ctx, 'ou toque as teclas livremente', middle, y + h * 0.35 + 26 * u, 14 * u, '#c9d1d9', 500);
  }
  ctx.restore();
}

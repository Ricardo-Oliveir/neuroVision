import { StringVibration } from './StringVibration.js';
import { ParticleEffects } from './ParticleEffects.js';

const COLORS = ['#b46cff', '#8f7bff', '#5f8cff', '#4cc3ff', '#bfeaff', '#ffffff', '#c9b0ff', '#8fd4ff'];
const X0 = 0.04;
const X1 = 0.96;

/** Cordas suspensas sobre a imagem, em coordenadas normalizadas da tela. */
export class VirtualStrings {
  constructor() {
    this.particles = new ParticleEffects();
    this.strings = [];
    this.guitar = true;
  }

  setNotes(notes) {
    const top = notes.length > 6 ? 0.26 : 0.34;
    const bottom = notes.length > 6 ? 0.82 : 0.74;
    this.strings = notes.map((note, i) => ({
      note,
      x0: X0,
      x1: X1,
      y: top + ((bottom - top) * i) / (notes.length - 1),
      color: COLORS[i % COLORS.length],
      width: 3.4 - (2.2 * i) / (notes.length - 1),
      vibration: new StringVibration(),
    }));
    this.particles.clear();
  }

  hit(hit, time, sparks) {
    const s = this.strings[hit.string];
    s.vibration.hit((hit.x - s.x0) / (s.x1 - s.x0), hit.intensity, time);
    this.particles.burst(hit.x, s.y, s.color, s.note.replace(/\d/, ''), hit.intensity, time, sparks);
  }

  /** Contorno holográfico de um violão atrás das cordas (braço à esquerda, caixa à direita). */
  drawGuitar(ctx, { x, y, w, h, unit }) {
    const first = this.strings[0].y;
    const last = this.strings[this.strings.length - 1].y;
    const mid = (first + last) / 2;
    const half = (last - first) / 2;
    const P = (u, v) => [x + u * w, y + (mid + v) * h];
    ctx.strokeStyle = '#7fbfff';
    ctx.lineWidth = 1.4 * unit;
    ctx.globalAlpha = 0.34;
    ctx.beginPath();
    const curve = (a, b, c) => ctx.bezierCurveTo(...P(...a), ...P(...b), ...P(...c));
    const body = half + 0.13;
    ctx.moveTo(...P(0.5, -half - 0.03));
    curve([0.5, -body], [0.62, -body], [0.66, -body * 0.72]);
    curve([0.69, -body * 0.62], [0.71, -body * 0.62], [0.74, -body * 0.85]);
    curve([0.8, -body * 1.25], [0.95, -body * 1.15], [0.95, 0]);
    curve([0.95, body * 1.15], [0.8, body * 1.25], [0.74, body * 0.85]);
    curve([0.71, body * 0.62], [0.69, body * 0.62], [0.66, body * 0.72]);
    curve([0.62, body], [0.5, body], [0.5, half + 0.03]);
    // Braço e mão do violão
    ctx.lineTo(...P(0.09, half + 0.022));
    ctx.lineTo(...P(0.03, half + 0.05));
    ctx.lineTo(...P(0.03, -half - 0.05));
    ctx.lineTo(...P(0.09, -half - 0.022));
    ctx.lineTo(...P(0.5, -half - 0.03));
    // Trastes com espaçamento decrescente
    for (let n = 1; n <= 12; n++) {
      const u = 0.09 + 0.82 * (1 - 2 ** (-n / 12));
      ctx.moveTo(...P(u, -half - 0.022));
      ctx.lineTo(...P(u, half + 0.022));
    }
    // Cavalete
    ctx.rect(...P(0.84, -half - 0.02), 0.018 * w, (2 * half + 0.04) * h);
    ctx.stroke();
    const radius = Math.min(half * 0.85 * h, 0.09 * w);
    for (const r of [radius, radius * 1.18]) {
      ctx.beginPath();
      ctx.arc(...P(0.64, 0), r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  draw(ctx, rect, time, dt) {
    const { x, y, w, h, unit } = rect;
    if (this.guitar) this.drawGuitar(ctx, rect);
    ctx.font = `${12 * unit}px ui-monospace, Consolas, monospace`;
    for (const s of this.strings) {
      const energy = s.vibration.energy(time);
      ctx.beginPath();
      const steps = energy ? 64 : 1;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const px = x + (s.x0 + (s.x1 - s.x0) * u) * w;
        const py = y + (s.y + s.vibration.offset(u, time)) * h;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.strokeStyle = s.color;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.18 + energy * 8;
      ctx.lineWidth = (s.width * 4 + 4) * unit;
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = s.width * unit;
      ctx.stroke();
      ctx.fillStyle = s.color;
      ctx.fillText(s.note, x + 8 * unit, y + s.y * h - 6 * unit);
      ctx.globalAlpha = 1;
    }
    this.particles.draw(ctx, rect, time, dt);
  }
}

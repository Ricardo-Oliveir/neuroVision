const MAX = 220;

export class ParticleEffects {
  constructor() {
    this.clear();
  }

  clear() {
    this.sparks = [];
    this.impacts = [];
  }

  /** Coordenadas normalizadas; a conversão para pixels é feita no desenho. */
  burst(x, y, color, note, intensity, time, sparks = true) {
    this.impacts.push({ x, y, color, note, start: time });
    if (this.impacts.length > 24) this.impacts.shift();
    if (!sparks) return;
    for (let i = 0; i < 8 + intensity * 14 && this.sparks.length < MAX; i++) {
      this.sparks.push({
        x,
        y,
        color,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.45,
        life: 1,
      });
    }
  }

  draw(ctx, rect, time, dt) {
    const { x, y, w, h, unit } = rect;
    ctx.globalCompositeOperation = 'lighter';
    this.sparks = this.sparks.filter((p) => (p.life -= dt * 1.5) > 0);
    for (const p of this.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.25 * dt;
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(x + p.x * w, y + p.y * h, 2.5 * unit, 2.5 * unit);
    }
    this.impacts = this.impacts.filter((i) => time - i.start < 800);
    ctx.textAlign = 'center';
    ctx.font = `600 ${20 * unit}px ui-monospace, Consolas, monospace`;
    for (const i of this.impacts) {
      const t = Math.max(0, (time - i.start) / 800);
      const px = x + i.x * w;
      const py = y + i.y * h;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = i.color;
      ctx.lineWidth = 2 * unit;
      ctx.beginPath();
      ctx.arc(px, py, (6 + t * 45) * unit, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = i.color;
      ctx.fillText(i.note, px, py - (18 + t * 25) * unit);
    }
    ctx.textAlign = 'start';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

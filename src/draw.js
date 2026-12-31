import { PADS } from './drums.js';
import { AREA, KEYS } from './keyboard.js';

// Polegar, indicador, médio, anelar, mínimo
const TIPS = [
  { i: 4, color: '#ffa64d' },
  { i: 8, color: '#ff5c9d' },
  { i: 12, color: '#d27bff' },
  { i: 16, color: '#7fd8ff' },
  { i: 20, color: '#f4f8ff' },
];
const SERIF = "'Cormorant Garamond', 'Times New Roman', serif";

export class Renderer {
  constructor(canvas, video) {
    this.canvas = canvas;
    this.video = video;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.reset();
  }

  reset() {
    this.sparks = [];
    this.plucks = new Map();
    this.trails = new Map();
    this.rings = [];
    this.title = '';
    this.last = 0;
  }

  pluck(string, u, intensity, time) {
    this.plucks.set(string.id, { u: Math.min(0.92, Math.max(0.08, u)), amp: 0.012 + 0.03 * intensity, time });
    const x = string.a.x + (string.b.x - string.a.x) * u;
    const y = string.a.y + (string.b.y - string.a.y) * u;
    this.rings.push({ x, y, time });
    for (let i = 0; i < 26 && this.sparks.length < 300; i++) {
      this.sparks.push({ x, y, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.4) * 0.4, life: 1 });
    }
  }

  draw(hands, strings, connections, mirrored, time, style, mode, drums, keyboard) {
    const { canvas, ctx, video } = this;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const cw = Math.round(canvas.clientWidth * dpr);
    const ch = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) Object.assign(canvas, { width: cw, height: ch });
    const dt = Math.min(0.05, (time - this.last) / 1000 || 0.016);
    this.last = time;
    ctx.fillStyle = '#0a0b10';
    ctx.fillRect(0, 0, cw, ch);
    if (!video.videoWidth) return;

    const scale = Math.min(cw / video.videoWidth, ch / video.videoHeight);
    const w = video.videoWidth * scale;
    const h = video.videoHeight * scale;
    const x = (cw - w) / 2;
    const y = (ch - h) / 2;
    ctx.save();
    if (mirrored) {
      ctx.translate(cw, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, x, y, w, h);
    ctx.restore();
    const neon = style === 'neon';
    this.neon = neon;
    this.scaleInfo = strings.scale;
    this.aspect = video.videoWidth / video.videoHeight;
    if (neon) {
      ctx.fillStyle = 'rgba(12,6,8,.48)';
      ctx.fillRect(x, y, w, h);
    }

    const unit = Math.max(0.8, h / 600);
    const S = (p) => ({ x: x + p.x * h, y: y + p.y * h }); // unidades de altura → pixels
    const P = (p) => ({ x: x + (mirrored ? 1 - p.x : p.x) * w, y: y + p.y * h });
    ctx.lineCap = 'round';

    const rect = { x, y, w, h, unit };
    if (mode === 'bateria') this.drumKit(drums, rect, time);
    if (mode === 'teclado') this.piano(keyboard, rect, time);
    if (neon) this.lights(hands, P, unit, time);
    for (const hand of neon ? [] : hands) {
      const pts = hand.points.map(P);
      ctx.beginPath();
      for (const { start, end } of connections) {
        ctx.moveTo(pts[start].x, pts[start].y);
        ctx.lineTo(pts[end].x, pts[end].y);
      }
      ctx.strokeStyle = 'rgba(255,40,40,.25)';
      ctx.lineWidth = 11 * unit;
      ctx.stroke();
      ctx.strokeStyle = '#ff2b1f';
      ctx.lineWidth = 2.4 * unit;
      ctx.stroke();
      for (const p of pts) {
        this.circle(p, 7 * unit, 'rgba(150,255,40,.28)');
        this.circle(p, 3.6 * unit, '#9dff2e');
      }
    }

    const all = mode !== 'cordas' ? [] : strings.pulling ? [...strings.list, strings.pulling] : strings.list;
    for (const s of all) this.string(s, S, unit, time);
    for (const id of this.plucks.keys()) if (!all.some((s) => s.id === id)) this.plucks.delete(id);

    ctx.fillStyle = '#fff';
    this.sparks = this.sparks.filter((p) => (p.life -= dt * 1.3) > 0);
    for (const p of this.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.3 * dt;
      const q = S(p);
      ctx.globalAlpha = p.life;
      ctx.fillRect(q.x, q.y, 2.2 * unit, 2.2 * unit);
    }
    ctx.globalAlpha = 1;

    this.rings = this.rings.filter((r) => time - r.time < 500);
    if (neon) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = unit;
      for (const r of this.rings) {
        const t = Math.max(0, (time - r.time) / 500);
        const c = S(r);
        const radius = (12 + t * 38) * unit;
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          ctx.moveTo(c.x + Math.cos(a) * radius * 0.45, c.y + Math.sin(a) * radius * 0.45);
          ctx.lineTo(c.x + Math.cos(a) * radius * 0.65, c.y + Math.sin(a) * radius * 0.65);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (this.title && mode === 'cordas') {
        ctx.fillStyle = '#f2ece8';
        ctx.font = `italic ${19 * unit}px ${SERIF}`;
        ctx.fillText(`${this.title} string`, x + 16 * unit, y + 30 * unit);
      }
    }
  }

  /** Luzes nas pontas dos dedos, com rastro e o "osso" do dedo aceso quando ele se move. */
  lights(hands, P, unit, time) {
    const { ctx } = this;
    const live = new Set();
    ctx.globalCompositeOperation = 'lighter';
    for (const hand of hands) {
      for (const { i, color } of TIPS) {
        const key = `${hand.id}:${i}`;
        live.add(key);
        const tip = P(hand.points[i]);
        const trail = this.trails.get(key) || [];
        while (trail.length && time - trail[0].t > 180) trail.shift();
        const last = trail[trail.length - 1];
        const moved = last ? Math.hypot(tip.x - last.x, tip.y - last.y) : 0;
        if (moved > 200 * unit) trail.length = 0;
        trail.push({ x: tip.x, y: tip.y, t: time });
        this.trails.set(key, trail);
        ctx.strokeStyle = color;
        for (let k = 1; k < trail.length; k++) {
          ctx.globalAlpha = (k / trail.length) * 0.7;
          ctx.lineWidth = (k / trail.length) * 4 * unit;
          ctx.beginPath();
          ctx.moveTo(trail[k - 1].x, trail[k - 1].y);
          ctx.lineTo(trail[k].x, trail[k].y);
          ctx.stroke();
        }
        const speed = trail.length > 1 ? Math.hypot(tip.x - trail[0].x, tip.y - trail[0].y) : 0;
        const bone = Math.min(1, speed / (60 * unit));
        if (bone > 0.1) {
          ctx.globalAlpha = bone;
          ctx.lineWidth = 2.5 * unit;
          ctx.beginPath();
          ctx.moveTo(tip.x, tip.y);
          for (const j of [i - 1, i - 2]) {
            const q = P(hand.points[j]);
            ctx.lineTo(q.x, q.y);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        this.glow(tip, 14 * unit, color);
      }
    }
    for (const key of this.trails.keys()) if (!live.has(key)) this.trails.delete(key);
    ctx.globalCompositeOperation = 'source-over';
  }

  glow(p, r, color) {
    const g = this.ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, color);
    g.addColorStop(1, `${color}00`);
    this.ctx.fillStyle = g;
    this.ctx.beginPath();
    this.ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    this.ctx.fill();
  }

  drumKit(drums, { x, y, w, h, unit }, time) {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.font = `700 ${13 * unit}px ui-monospace, Consolas, monospace`;
    for (const pad of PADS) {
      const hit = Math.max(0, 1 - (time - (drums.flash.get(pad.id) ?? -1e9)) / 280);
      const grow = 1 + hit * 0.08;
      ctx.beginPath();
      ctx.ellipse(x + pad.x * w, y + pad.y * h, pad.rx * w * grow, pad.ry * h * grow, 0, 0, Math.PI * 2);
      ctx.fillStyle = pad.color;
      ctx.globalAlpha = 0.12 + hit * 0.5;
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = pad.color;
      ctx.lineWidth = (2 + hit * 5) * unit;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText(pad.name, x + pad.x * w, y + pad.y * h + 4 * unit);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'start';
  }

  piano(keyboard, { x, y, w, h, unit }, time) {
    const { ctx } = this;
    const top = y + AREA.top * h;
    const height = (AREA.bottom - AREA.top) * h;
    ctx.textAlign = 'center';
    ctx.font = `700 ${11 * unit}px ui-monospace, Consolas, monospace`;
    // brancas primeiro, pretas por cima
    for (const key of [...KEYS].sort((a, b) => a.black - b.black)) {
      const hit = Math.max(0, 1 - (time - (keyboard.pressed.get(key.note) ?? -1e9)) / 300);
      const left = x + key.x0 * w;
      const size = (key.x1 - key.x0) * w;
      const tall = key.black ? height * 0.6 : height;
      ctx.fillStyle = key.black ? 'rgba(10,12,20,.88)' : 'rgba(235,242,255,.34)';
      ctx.fillRect(left, top, size, tall);
      if (hit) {
        ctx.globalAlpha = hit;
        ctx.fillStyle = '#7fd4ff';
        ctx.fillRect(left, top, size, tall);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = 'rgba(255,255,255,.7)';
      ctx.lineWidth = unit;
      ctx.strokeRect(left, top, size, tall);
      if (!key.black) {
        ctx.fillStyle = '#fff';
        ctx.fillText(key.note, left + size / 2, top + height - 8 * unit);
      }
    }
    ctx.textAlign = 'start';
  }

  circle(p, r, color) {
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    this.ctx.fill();
  }

  string(s, S, unit, time) {
    const { ctx } = this;
    const a = S(s.a);
    const b = S(s.b);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const pluck = this.plucks.get(s.id);
    const age = pluck ? (time - pluck.time) / 1000 : 9;
    const amp = age < 1.5 ? pluck.amp * Math.exp(-age * 2.6) * (this.video.videoHeight ? len / s.length : 1) : 0;

    const path = (factor) => {
      ctx.beginPath();
      const steps = amp ? 48 : 1;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        let off = 0;
        if (amp) {
          const shape = u < pluck.u ? u / pluck.u : (1 - u) / (1 - pluck.u);
          off = amp * factor * (shape * Math.cos(age * 52) + 0.25 * Math.sin(Math.PI * u * 5) * Math.sin(age * 80));
        }
        const px = a.x + (b.x - a.x) * u + nx * off;
        const py = a.y + (b.y - a.y) * u + ny * off;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
    };

    // No visual neon a cor vem do tamanho: curta = azul claro, longa = violeta.
    const color = !this.neon ? s.color : s.length / this.aspect < 0.22 ? '#7fd4ff' : '#c58bff';
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    if (amp) {
      // rastros da vibração
      ctx.lineWidth = unit;
      for (const factor of [-1.3, -0.6, 0.6, 1.3]) {
        ctx.globalAlpha = 0.35;
        path(factor);
        ctx.stroke();
      }
    }
    path(1);
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 13 * unit;
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 6 * unit;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2 * unit;
    ctx.stroke();

    const name = this.scaleInfo.label(s.note);
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 5;
    if (this.neon) {
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'lighter';
      const pulling = s.born === undefined;
      for (const p of [a, b]) this.glow(p, (pulling ? 18 : 10) * unit, color);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#fff';
      ctx.font = `italic ${(pulling ? 24 : 13) * unit}px ${SERIF}`;
      ctx.textAlign = pulling ? 'center' : 'left';
      ctx.fillText(name, pulling ? (a.x + b.x) / 2 : a.x + 6 * unit, (pulling ? (a.y + b.y) / 2 : a.y) - 10 * unit);
      ctx.textAlign = 'start';
      return;
    }

    ctx.shadowBlur = 0;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 3 * unit;
    ctx.beginPath();
    for (const p of [a, b]) {
      ctx.moveTo(p.x - nx * 7 * unit, p.y - ny * 7 * unit);
      ctx.lineTo(p.x + nx * 7 * unit, p.y + ny * 7 * unit);
    }
    ctx.stroke();

    ctx.font = `700 ${13 * unit}px ui-monospace, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 5;
    ctx.fillText(name, (a.x + b.x) / 2, (a.y + b.y) / 2 - 11 * unit);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'start';
  }
}

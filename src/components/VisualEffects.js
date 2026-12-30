const PALETTES = [
  { point: '#3dff8f', line: '#ff3b4e', face: '#5fe8ff' }, // verde e vermelho (referência)
  { point: '#e8fbff', line: '#19c8ff', face: '#19c8ff' }, // ciano
  { point: '#ffd166', line: '#b56cff', face: '#c79bff' }, // âmbar e violeta
];
const TIPS = [4, 8, 12, 16, 20];
const MAX_PARTICLES = 260;
const TRAIL_MS = 320;

export class VisualEffects {
  constructor(canvas, video) {
    this.canvas = canvas;
    this.video = video;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.palette = 0;
    this.sprites = new Map();
    this.reset();
  }

  reset() {
    this.particles = [];
    this.trails = new Map();
    this.waves = [];
    this.pending = [];
    this.lastTime = 0;
  }

  nextPalette() {
    this.palette = (this.palette + 1) % PALETTES.length;
  }

  /** Brilho pré-renderizado: muito mais barato que shadowBlur em cada ponto. */
  glow(color) {
    if (!this.sprites.has(color)) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, color);
      grad.addColorStop(0.2, `${color}aa`);
      grad.addColorStop(1, `${color}00`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      this.sprites.set(color, c);
    }
    return this.sprites.get(color);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.round(this.canvas.clientWidth * dpr);
    const h = Math.round(this.canvas.clientHeight * dpr);
    if (w && h && (w !== this.canvas.width || h !== this.canvas.height)) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.unit = Math.max(1, Math.min(this.canvas.width, this.canvas.height) / 600);
  }

  /** Desenha um quadro. Vídeo e marcações usam o mesmo retângulo, então nunca desalinham. */
  draw({ hands, face, faceTask, handConnections }, settings, time) {
    this.resize();
    const { ctx, canvas, video } = this;
    const dt = Math.min(0.05, (time - this.lastTime) / 1000 || 0.016);
    this.lastTime = time;
    ctx.fillStyle = '#05080c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!video.videoWidth) return;

    const scale = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const w = video.videoWidth * scale;
    const h = video.videoHeight * scale;
    const x = (canvas.width - w) / 2;
    const y = (canvas.height - h) / 2;
    const scan = settings.scan;

    ctx.save();
    if (settings.mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, x, y, w, h);
    ctx.restore();
    ctx.fillStyle = scan ? 'rgba(2,12,18,.66)' : 'rgba(3,7,12,.28)';
    ctx.fillRect(x, y, w, h);

    const map = (p) => ({ x: x + (settings.mirror ? 1 - p.x : p.x) * w, y: y + p.y * h });
    const colors = PALETTES[this.palette];
    const k = settings.intensity;

    for (const { point, start } of this.pending.splice(0)) {
      if (this.waves.length < 8) this.waves.push({ ...map(point), start });
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (face && faceTask) this.drawFace(face.map(map), faceTask, colors, k, scan, time);
    // Camada do instrumento: atrás das mãos, para os dedos aparecerem na frente das cordas.
    this.layer?.draw(ctx, { x, y, w, h, unit: this.unit }, time, dt);
    for (const hand of hands) this.drawHand(hand, hand.points.map(map), handConnections, colors, k, time);
    this.drawTrails(colors, k, time);
    if (settings.particles) this.drawParticles(dt, k);
    else this.particles.length = 0;
    this.drawWaves(colors, k, time);
    if (scan) this.drawScan(x, y, w, h, colors, k, time);
    ctx.restore();
  }

  addWave(point, time) {
    this.pending.push({ point, start: time });
  }

  lines(points, connections, color, width, alpha) {
    const { ctx } = this;
    ctx.beginPath();
    for (const { start, end } of connections) {
      ctx.moveTo(points[start].x, points[start].y);
      ctx.lineTo(points[end].x, points[end].y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  dot(p, radius, color, halo) {
    const { ctx } = this;
    if (halo > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(this.glow(color), p.x - halo, p.y - halo, halo * 2, halo * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHand(hand, pts, connections, colors, k, time) {
    const u = this.unit;
    this.lines(pts, connections, colors.line, 7 * u, 0.22 * k);
    this.lines(pts, connections, colors.line, 2 * u, 0.95);
    const pulse = 1 + 0.25 * Math.sin(time / 180);
    pts.forEach((p, i) => {
      const tip = TIPS.includes(i);
      this.dot(p, (tip ? 4 : 3) * u, colors.point, (tip ? 16 : 10) * u * k * pulse);
    });

    for (const i of TIPS) {
      const key = `${hand.id}:${i}`;
      const trail = this.trails.get(key) || [];
      const last = trail[trail.length - 1];
      const moved = last ? Math.hypot(pts[i].x - last.x, pts[i].y - last.y) : 0;
      if (moved > 250 * u) trail.length = 0;
      trail.push({ x: pts[i].x, y: pts[i].y, t: time });
      this.trails.set(key, trail);
      if (moved > 6 * u && this.particles.length < MAX_PARTICLES && Math.random() < 0.5 * k) {
        this.particles.push({
          x: pts[i].x,
          y: pts[i].y,
          vx: (Math.random() - 0.5) * 80 * u,
          vy: (Math.random() - 0.5) * 80 * u,
          life: 1,
          color: colors.point,
        });
      }
    }
  }

  drawTrails(colors, k, time) {
    const { ctx } = this;
    ctx.strokeStyle = colors.point;
    ctx.lineWidth = 2 * this.unit;
    for (const [key, trail] of this.trails) {
      while (trail.length && time - trail[0].t > TRAIL_MS) trail.shift();
      if (!trail.length) {
        this.trails.delete(key);
        continue;
      }
      for (let i = 1; i < trail.length; i++) {
        ctx.globalAlpha = (1 - (time - trail[i].t) / TRAIL_MS) * 0.6 * k;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawFace(pts, faceTask, colors, k, scan, time) {
    const { ctx } = this;
    const u = this.unit;
    if (scan) this.lines(pts, faceTask.mesh, colors.face, 0.6 * u, 0.3);
    for (const c of faceTask.contours) {
      this.lines(pts, c, colors.face, 5 * u, 0.14 * k);
      this.lines(pts, c, colors.face, 1.1 * u, 0.85);
    }
    for (let i = 0; i < pts.length; i += 12) this.dot(pts[i], 1.3 * u, colors.point, 0);
    // Íris (pontos 468 e 473), olhos, nariz e boca
    for (const i of [468, 473, 1, 61, 291]) {
      if (pts[i]) this.dot(pts[i], 2.2 * u, colors.point, 9 * u * k);
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const pad = (maxX - minX) * 0.12;
    minX -= pad;
    maxX += pad;
    minY -= pad;
    maxY += pad;

    // Feixes que saem dos pontos extremos do rosto
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    ctx.strokeStyle = colors.face;
    ctx.lineWidth = u;
    for (const i of [10, 152, 234, 454]) {
      const p = pts[i];
      const dx = p.x - cx;
      const dy = p.y - cy;
      const len = 0.35 + 0.1 * Math.sin(time / 300 + i);
      const grad = ctx.createLinearGradient(p.x, p.y, p.x + dx * len, p.y + dy * len);
      grad.addColorStop(0, colors.face);
      grad.addColorStop(1, `${colors.face}00`);
      ctx.strokeStyle = grad;
      ctx.globalAlpha = 0.8 * k;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + dx * len, p.y + dy * len);
      ctx.stroke();
    }

    // Cantoneiras da análise biométrica
    const s = (maxX - minX) * 0.14;
    ctx.strokeStyle = colors.face;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    for (const [px, py, sx, sy] of [
      [minX, minY, 1, 1],
      [maxX, minY, -1, 1],
      [minX, maxY, 1, -1],
      [maxX, maxY, -1, -1],
    ]) {
      ctx.moveTo(px + s * sx, py);
      ctx.lineTo(px, py);
      ctx.lineTo(px, py + s * sy);
    }
    ctx.stroke();

    const sweep = minY + ((Math.sin(time / 700) + 1) / 2) * (maxY - minY);
    ctx.globalAlpha = 0.35 * k;
    ctx.beginPath();
    ctx.moveTo(minX, sweep);
    ctx.lineTo(maxX, sweep);
    ctx.stroke();

    // Medidas reais calculadas dos pontos detectados
    const roll = (Math.atan2(pts[263].y - pts[33].y, pts[263].x - pts[33].x) * 180) / Math.PI;
    const tilt = ((roll + 270) % 180) - 90;
    const mouth = Math.hypot(pts[14].x - pts[13].x, pts[14].y - pts[13].y) / (maxY - minY);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = colors.face;
    ctx.font = `${11 * u}px ui-monospace, Consolas, monospace`;
    ctx.fillText(`INCLINAÇÃO ${tilt.toFixed(0)}°`, minX, maxY + 16 * u);
    ctx.fillText(`ABERTURA BOCA ${(mouth * 100).toFixed(0)}%`, minX, maxY + 30 * u);
    ctx.globalAlpha = 1;
  }

  /** Ondas emitidas pela pinça (ponto já em pixels do canvas). */
  drawWaves(colors, k, time) {
    const { ctx } = this;
    this.waves = this.waves.filter((wv) => time - wv.start < 700);
    ctx.strokeStyle = colors.point;
    ctx.lineWidth = 2 * this.unit;
    for (const wv of this.waves) {
      const t = Math.max(0, (time - wv.start) / 700);
      ctx.globalAlpha = Math.min(1, (1 - t) * k);
      ctx.beginPath();
      ctx.arc(wv.x, wv.y, (8 + t * 80) * this.unit, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawParticles(dt, k) {
    const { ctx } = this;
    this.particles = this.particles.filter((p) => (p.life -= dt * 1.6) > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = p.life * Math.min(1, k);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 2 * this.unit, 2 * this.unit);
    }
    ctx.globalAlpha = 1;
  }

  drawScan(x, y, w, h, colors, k, time) {
    const { ctx } = this;
    ctx.strokeStyle = colors.face;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.1;
    const step = 48 * this.unit;
    ctx.beginPath();
    for (let gx = x; gx <= x + w; gx += step) {
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
    }
    for (let gy = y; gy <= y + h; gy += step) {
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
    }
    ctx.stroke();
    const line = y + ((time / 2600) % 1) * h;
    const grad = ctx.createLinearGradient(0, line - 60 * this.unit, 0, line);
    grad.addColorStop(0, `${colors.face}00`);
    grad.addColorStop(1, colors.face);
    ctx.globalAlpha = 0.3 * k;
    ctx.fillStyle = grad;
    ctx.fillRect(x, line - 60 * this.unit, w, 60 * this.unit);
    ctx.globalAlpha = 1;
  }
}

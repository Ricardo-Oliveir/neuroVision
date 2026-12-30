// Filtro One Euro: suaviza bastante quando parado e quase nada em movimento rápido (pouco atraso).
const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));

export class LandmarkSmoother {
  constructor({ minCutoff = 1.7, beta = 12, dCutoff = 1 } = {}) {
    this.opts = { minCutoff, beta, dCutoff };
    this.reset();
  }

  reset() {
    this.prev = null;
    this.deriv = null;
    this.time = 0;
  }

  filter(points, timeMs) {
    const dt = (timeMs - this.time) / 1000;
    if (!this.prev || this.prev.length !== points.length || dt <= 0 || dt > 0.5) {
      this.prev = points.map((p) => ({ x: p.x, y: p.y, z: p.z || 0 }));
      this.deriv = points.map(() => ({ x: 0, y: 0, z: 0 }));
      this.time = timeMs;
      return this.prev;
    }
    const { minCutoff, beta, dCutoff } = this.opts;
    const ad = alpha(dCutoff, dt);
    this.prev = points.map((p, i) => {
      const out = {};
      for (const k of ['x', 'y', 'z']) {
        const raw = p[k] || 0;
        const old = this.prev[i][k];
        const d = this.deriv[i][k] + ad * ((raw - old) / dt - this.deriv[i][k]);
        this.deriv[i][k] = d;
        out[k] = old + alpha(minCutoff + beta * Math.abs(d), dt) * (raw - old);
      }
      return out;
    });
    this.time = timeMs;
    return this.prev;
  }
}

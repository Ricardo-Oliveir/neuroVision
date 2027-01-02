// Reconhece um círculo desenhado com o dedo. Pontos em unidades da altura do vídeo: { x, y, t }.
const WINDOW_MS = 2000;
const TURN = 5.2; // radianos em volta do centro (≈ 300°)

export class CircleDetector {
  constructor() {
    this.points = [];
  }

  reset() {
    this.points = [];
  }

  /** `size` = menor lado da imagem. Devolve o centro do círculo quando ele se fecha, senão null. */
  add(point, size) {
    const pts = this.points;
    if (pts.length && point.t - pts[pts.length - 1].t > 250) pts.length = 0;
    pts.push(point);
    while (point.t - pts[0].t > WINDOW_MS) pts.shift();

    // Procura, do trecho mais curto ao mais longo, um pedaço final do traço que seja um círculo.
    for (let from = pts.length - 7; from >= 0; from--) {
      const part = pts.slice(from);
      const cx = part.reduce((s, p) => s + p.x, 0) / part.length;
      const cy = part.reduce((s, p) => s + p.y, 0) / part.length;
      const radii = part.map((p) => Math.hypot(p.x - cx, p.y - cy));
      const radius = radii.reduce((s, r) => s + r, 0) / radii.length;
      if (radius < size * 0.025 || radius > size * 0.2) continue;
      if (Math.min(...radii) < radius * 0.45 || Math.max(...radii) > radius * 1.7) continue;

      let turn = 0;
      let total = 0;
      let jumped = false;
      for (let i = 1; i < part.length; i++) {
        let d = Math.atan2(part[i].y - cy, part[i].x - cx) - Math.atan2(part[i - 1].y - cy, part[i - 1].x - cx);
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) > 2.3) jumped = true; // atravessou pelo meio: não é círculo
        turn += d;
        total += Math.abs(d);
      }
      if (!jumped && Math.abs(turn) >= TURN && total < Math.abs(turn) * 1.4) {
        this.reset();
        return { x: cx, y: cy, radius };
      }
    }
    return null;
  }
}

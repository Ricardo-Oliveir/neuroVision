/**
 * Detecta quando a trajetória de um dedo atravessa uma corda horizontal.
 * Cada par dedo/corda lembra de que lado o dedo está; o lado só muda depois de sair
 * de uma faixa morta, então um dedo parado (ou tremendo) sobre a corda não repete a nota.
 */
export class StringCrossingDetector {
  constructor() {
    this.margin = 0.008;
    this.minSpeed = 0.25; // alturas de tela por segundo
    this.cooldownMs = 90;
    this.reset();
  }

  /** sensitivity de 1 (exige gesto firme) a 10 (toque leve). */
  setSensitivity(sensitivity) {
    this.minSpeed = 0.7 - (sensitivity - 1) * 0.07;
    this.margin = 0.014 - (sensitivity - 1) * 0.001;
  }

  reset() {
    this.sides = new Map();
    this.lastHit = new Map();
  }

  /** @param strings [{ y, x0, x1 }] em coordenadas 0..1 */
  detect(motions, strings, time) {
    const hits = [];
    for (const m of motions) {
      strings.forEach((s, i) => {
        const key = `${m.key}:${i}`;
        const offset = m.current.y - s.y;
        const side = offset > this.margin ? 1 : offset < -this.margin ? -1 : 0;
        if (!m.previous) {
          if (side) this.sides.set(key, side);
          else this.sides.delete(key);
          return;
        }
        if (!side) return;
        const before = this.sides.get(key);
        this.sides.set(key, side);
        if (!before || before === side || m.speed < this.minSpeed) return;

        const span = m.current.y - m.previous.y;
        const t = span ? Math.min(1, Math.max(0, (s.y - m.previous.y) / span)) : 1;
        const x = m.previous.x + (m.current.x - m.previous.x) * t;
        if (x < s.x0 || x > s.x1) return;

        // Vários dedos da mesma mão no mesmo instante não duplicam a nota; a outra mão é independente.
        const handKey = `${m.hand}:${i}`;
        if (time - (this.lastHit.get(handKey) ?? -Infinity) < this.cooldownMs) return;
        this.lastHit.set(handKey, time);
        hits.push({
          string: i,
          x,
          hand: m.hand,
          speed: m.speed,
          direction: m.direction,
          intensity: Math.min(1, 0.2 + m.speed / 3),
          delay: t * Math.min(m.dt, 0.05), // ordem real dentro do quadro (efeito de rasgueado)
        });
      });
    }
    // O primeiro cruzamento soa imediatamente.
    const first = Math.min(...hits.map((h) => h.delay));
    for (const h of hits) h.delay -= first;
    return hits;
  }
}

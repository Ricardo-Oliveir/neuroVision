export const FINGERTIPS = [
  { index: 8, name: 'indicador' },
  { index: 12, name: 'médio' },
  { index: 16, name: 'anelar' },
  { index: 20, name: 'mínimo' },
  { index: 4, name: 'polegar' },
];
const LOST_MS = 150;
const MAX_SPEED = 18; // alturas de tela por segundo; acima disso é salto de detecção

/** Guarda a posição anterior de cada dedo de cada mão, em coordenadas da tela (0 a 1). */
export class FingerTracker {
  constructor() {
    this.fingers = new Map();
  }

  reset() {
    this.fingers.clear();
  }

  update(hands, mirrored, time, onlyIndex = false) {
    const motions = [];
    const tips = onlyIndex ? FINGERTIPS.slice(0, 1) : FINGERTIPS;
    for (const hand of hands) {
      for (const tip of tips) {
        const p = hand.points[tip.index];
        const key = `${hand.id}:${tip.index}`;
        const current = { x: mirrored ? 1 - p.x : p.x, y: p.y, time };
        const previous = this.fingers.get(key);
        this.fingers.set(key, current);
        const dt = previous ? (time - previous.time) / 1000 : 0;
        const fresh = !previous || dt <= 0 || time - previous.time > LOST_MS;
        const vy = fresh ? 0 : (current.y - previous.y) / dt;
        const jumped = Math.abs(vy) > MAX_SPEED;
        motions.push({
          key,
          hand: hand.id,
          current,
          previous: fresh || jumped ? null : previous,
          speed: jumped ? 0 : Math.abs(vy),
          direction: vy > 0 ? 'descendo' : 'subindo',
          dt: fresh ? 0 : dt,
        });
      }
    }
    for (const [key, f] of this.fingers) if (time - f.time > LOST_MS) this.fingers.delete(key);
    return motions;
  }
}

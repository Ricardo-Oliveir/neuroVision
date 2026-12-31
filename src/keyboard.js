// Teclado no ar: a tecla toca quando a ponta do dedo desce e cruza o topo do teclado.
import { FingerTracker } from './FingerTracker.js';

export const AREA = { x0: 0.04, x1: 0.96, top: 0.62, bottom: 0.86 };
const WHITE = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5'];
const width = (AREA.x1 - AREA.x0) / WHITE.length;

export const KEYS = [
  // pretas primeiro: elas ficam por cima das brancas
  ...WHITE.flatMap((note, i) => {
    if ('EB'.includes(note[0]) || i === WHITE.length - 1) return [];
    const x = AREA.x0 + width * (i + 1);
    return [{ note: `${note[0]}#${note[1]}`, black: true, x0: x - width * 0.3, x1: x + width * 0.3 }];
  }),
  ...WHITE.map((note, i) => ({ note, black: false, x0: AREA.x0 + width * i, x1: AREA.x0 + width * (i + 1) })),
];

const MARGIN = 0.008;
const MIN_SPEED = 0.25;

export class Keyboard {
  constructor() {
    this.tracker = new FingerTracker();
    this.allFingers = false;
    this.reset();
  }

  reset() {
    this.tracker.reset();
    this.above = new Set();
    this.pressed = new Map();
  }

  update(hands, time) {
    const hits = [];
    for (const m of this.tracker.update(hands, true, time, !this.allFingers)) {
      if (m.current.y < AREA.top - MARGIN) {
        this.above.add(m.key);
        continue;
      }
      if (m.current.y < AREA.top + MARGIN || !this.above.has(m.key)) continue;
      this.above.delete(m.key);
      if (!m.previous || m.speed < MIN_SPEED) continue;
      const t = Math.min(1, Math.max(0, (AREA.top - m.previous.y) / (m.current.y - m.previous.y || 1)));
      const x = m.previous.x + (m.current.x - m.previous.x) * t;
      const key = KEYS.find((k) => x >= k.x0 && x < k.x1);
      // Dois dedos da mesma mão na mesma tecla, ao mesmo tempo, contam uma vez.
      if (!key || time - (this.pressed.get(key.note) ?? -Infinity) < 90) continue;
      this.pressed.set(key.note, time);
      hits.push({ key, speed: m.speed, intensity: Math.min(1, 0.35 + m.speed / 3) });
    }
    return hits;
  }
}

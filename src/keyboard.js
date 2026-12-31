// Teclado no ar. Uma tecla toca de dois jeitos:
//  1. toque: o dedo dobra para baixo sobre a tecla (a mão pode ficar parada em cima do teclado);
//  2. entrada: o indicador desce de fora e cruza o topo do teclado.
import { FingerTracker } from './FingerTracker.js';

export const AREA = { x0: 0.03, x1: 0.97, top: 0.6, bottom: 0.93 };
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

const BLACK_BOTTOM = AREA.top + (AREA.bottom - AREA.top) * 0.6;
export const keyAt = (x, y) => KEYS.find((k) => x >= k.x0 && x < k.x1 && (!k.black || y <= BLACK_BOTTOM));

const TAP_DISTANCE = 0.16; // quanto o dedo precisa dobrar, em tamanhos de mão
const TAP_SPEED = 0.8; // tamanhos de mão por segundo

export class Keyboard {
  constructor() {
    this.tracker = new FingerTracker();
    this.reset();
  }

  reset() {
    this.tracker.reset();
    this.fingers = new Map();
    this.pressed = new Map();
  }

  update(hands, time) {
    const hits = [];
    const byId = new Map(hands.map((h) => [h.id, h]));
    for (const m of this.tracker.update(hands, true, time)) {
      const tip = Number(m.key.split(':').pop());
      if (tip === 4) continue; // o polegar se move de lado e só causaria toques sem querer
      const points = byId.get(m.hand).points;
      const size = Math.hypot(points[9].x - points[0].x, points[9].y - points[0].y) || 0.15;
      const bend = (points[tip].y - points[tip - 3].y) / size; // ponta em relação à base do dedo
      let f = this.fingers.get(m.key);
      if (!f || !m.previous) {
        this.fingers.set(m.key, { bend, low: bend, high: bend, down: false, above: m.current.y < AREA.top });
        continue;
      }
      const speed = (bend - f.bend) / m.dt;
      f.bend = bend;

      let pressed = false;
      if (f.down) {
        f.high = Math.max(f.high, bend);
        if (f.high - bend > TAP_DISTANCE * 0.6) Object.assign(f, { down: false, low: bend });
      } else {
        f.low = Math.min(f.low, bend);
        const tap = bend - f.low > TAP_DISTANCE && speed > TAP_SPEED && m.current.y > m.previous.y;
        if (tap && m.current.y >= AREA.top) {
          Object.assign(f, { down: true, high: bend });
          pressed = true;
        }
      }

      let point = m.current;
      if (m.current.y < AREA.top - 0.008) f.above = true;
      else if (f.above && m.current.y > AREA.top + 0.008) {
        f.above = false;
        if (!pressed && tip === 8 && m.speed > 0.25) {
          const t = Math.min(1, Math.max(0, (AREA.top - m.previous.y) / (m.current.y - m.previous.y || 1)));
          point = { x: m.previous.x + (m.current.x - m.previous.x) * t, y: AREA.top };
          pressed = true;
        }
      }

      if (!pressed || point.y > AREA.bottom + 0.04) continue;
      const key = keyAt(point.x, point.y);
      if (!key || time - (this.pressed.get(key.note) ?? -Infinity) < 120) continue;
      this.pressed.set(key.note, time);
      hits.push({ key, speed: m.speed, intensity: Math.min(1, 0.4 + Math.max(speed / 8, m.speed / 3)) });
    }
    return hits;
  }
}

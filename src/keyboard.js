// Teclado no ar. Uma tecla toca de dois jeitos:
//  1. toque: o dedo dobra para baixo sobre a tecla (a mão pode ficar parada em cima do teclado);
//  2. entrada: o indicador desce de fora e cruza o topo do teclado.
import { FingerTracker } from './FingerTracker.js';

export const AREA = { x0: 0.04, x1: 0.96, top: 0.68, bottom: 0.94 };
// Só oito teclas brancas, bem largas: mais fáceis de acertar com o dedo no ar.
const WHITE = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
export const NAMES = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };
export const COLORS = { C: '#ff6b9d', D: '#ffa64d', E: '#ffe066', F: '#6bf0a8', G: '#63d8ff', A: '#8c9bff', B: '#d28bff' };
const width = (AREA.x1 - AREA.x0) / WHITE.length;

export const KEYS = WHITE.map((note, i) => ({ note, x0: AREA.x0 + width * i, x1: AREA.x0 + width * (i + 1) }));
export const keyAt = (x) => KEYS.find((k) => x >= k.x0 && x < k.x1);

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
      const key = keyAt(point.x);
      if (!key || time - (this.pressed.get(key.note) ?? -Infinity) < 120) continue;
      this.pressed.set(key.note, time);
      hits.push({ key, speed: m.speed, intensity: Math.min(1, 0.4 + Math.max(speed / 8, m.speed / 3)) });
    }
    return hits;
  }
}

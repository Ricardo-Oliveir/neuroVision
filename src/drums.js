// Bateria no ar: o indicador de cada mão funciona como baqueta. Coordenadas da tela (0 a 1).
import { FingerTracker } from './FingerTracker.js';

export const PADS = [
  { id: 'prato', name: 'PRATO', x: 0.13, y: 0.27, rx: 0.11, ry: 0.07, color: '#ffd166' },
  { id: 'tom', name: 'TOM', x: 0.87, y: 0.27, rx: 0.11, ry: 0.07, color: '#c58bff' },
  { id: 'chimbal', name: 'CHIMBAL', x: 0.12, y: 0.57, rx: 0.105, ry: 0.07, color: '#7fd4ff' },
  { id: 'surdo', name: 'SURDO', x: 0.88, y: 0.57, rx: 0.105, ry: 0.07, color: '#ff8fab' },
  { id: 'caixa', name: 'CAIXA', x: 0.31, y: 0.8, rx: 0.13, ry: 0.09, color: '#f4f8ff' },
  { id: 'bumbo', name: 'BUMBO', x: 0.69, y: 0.8, rx: 0.13, ry: 0.09, color: '#ff7a59' },
];
const MIN_SPEED = 0.5; // alturas de tela por segundo, para baixo

const inside = (p, pad) => ((p.x - pad.x) / pad.rx) ** 2 + ((p.y - pad.y) / pad.ry) ** 2 <= 1;

export class Drums {
  constructor() {
    this.tracker = new FingerTracker();
    this.reset();
  }

  reset() {
    this.tracker.reset();
    this.armed = new Map();
    this.flash = new Map();
  }

  /** Uma batida exige movimento para baixo; para bater de novo é preciso subir ou sair da peça. */
  update(hands, time) {
    const hits = [];
    for (const m of this.tracker.update(hands, true, time, true)) {
      for (const pad of PADS) {
        const key = `${m.key}:${pad.id}`;
        if (!m.previous) {
          this.armed.set(key, false);
          continue;
        }
        const middle = { x: (m.previous.x + m.current.x) / 2, y: (m.previous.y + m.current.y) / 2 };
        const touching = inside(m.current, pad) || inside(middle, pad); // golpe rápido pode pular a peça
        const vy = (m.current.y - m.previous.y) / m.dt;
        if (touching && this.armed.get(key) && vy > MIN_SPEED) {
          this.armed.set(key, false);
          this.flash.set(pad.id, time);
          hits.push({ pad, speed: vy, intensity: Math.min(1, 0.3 + vy / 4) });
        } else if (!touching || vy < -0.3) {
          this.armed.set(key, true);
        }
      }
    }
    return hits;
  }
}

// Bateria no ar: o indicador de cada mão funciona como baqueta. Coordenadas da tela (0 a 1).
import { FingerTracker } from './FingerTracker.js';

// x, y, rx, ry = área que aceita a batida (um pouco maior que o desenho)
export const PADS = [
  { id: 'prato', name: 'PRATO', kind: 'cymbal', x: 0.14, y: 0.33, rx: 0.12, ry: 0.075, color: '#ffd166' },
  { id: 'conducao', name: 'CONDUÇÃO', kind: 'cymbal', x: 0.85, y: 0.37, rx: 0.125, ry: 0.075, color: '#ffe7a3' },
  { id: 'chimbal', name: 'CHIMBAL', kind: 'cymbal', x: 0.11, y: 0.57, rx: 0.1, ry: 0.07, color: '#7fd4ff' },
  { id: 'caixa', name: 'CAIXA', kind: 'drum', x: 0.29, y: 0.73, rx: 0.11, ry: 0.085, depth: 0.09, color: '#cfe6ff', shell: ['#2a2f38', '#8b95a5', '#eef3fa'] },
  { id: 'bumbo', name: 'BUMBO', kind: 'kick', x: 0.5, y: 0.81, rx: 0.095, ry: 0.15, color: '#ff7a59' },
  { id: 'tom', name: 'TOM', kind: 'drum', x: 0.69, y: 0.69, rx: 0.095, ry: 0.085, depth: 0.12, color: '#ff8fab', shell: ['#3d040d', '#a3112a', '#ff4a63'] },
  { id: 'surdo', name: 'SURDO', kind: 'drum', x: 0.885, y: 0.72, rx: 0.095, ry: 0.085, depth: 0.19, color: '#c58bff', shell: ['#3d040d', '#a3112a', '#ff4a63'] },
];
const MIN_SPEED = 0.35; // alturas de tela por segundo, para baixo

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
        } else if (!touching || vy < -0.15) {
          this.armed.set(key, true);
        }
      }
    }
    return hits;
  }
}

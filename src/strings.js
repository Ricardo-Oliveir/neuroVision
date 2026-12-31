// Lógica das cordas (sem DOM nem áudio). Coordenadas na tela, em unidades da altura do vídeo:
// x vai de 0 até `aspect`, y vai de 0 a 1. Comprimentos e ângulos ficam corretos.
import { FingerTracker } from './FingerTracker.js';

// Cada visual usa a escala do seu vídeo. Notas da mais aguda (corda curta) para a mais grave.
export const SCALES = {
  // Mi maior; comprimentos medidos no segundo vídeo (E6 ≈ 8% da largura, E5 ≈ 31%)
  neon: {
    notes: ['E6', 'D#6', 'C#6', 'B5', 'A5', 'G#5', 'F#5', 'E5', 'D#5', 'C#5', 'B4', 'A4', 'G#4', 'F#4', 'E4'],
    longest: 0.56,
    label: (note) => note.replace('#', '♯'),
  },
  // Dó, Ré, Mi♭, Sol, Lá♭: as notas do registro do primeiro vídeo
  rastreio: {
    notes: ['G6', 'D#6', 'D6', 'C6', 'G#5', 'G5', 'D#5', 'D5', 'C5', 'G#4', 'G4', 'D#4', 'D4', 'C4', 'G#3', 'G3'],
    longest: 0.45,
    label: (note) => note.replace('G#', 'A♭').replace('D#', 'E♭'),
  },
};
export const COLORS = ['#e9dcff', '#ffe7a3', '#ffc4f1', '#bdefff'];

const MAX_STRINGS = 8;
const MIN_LENGTH = 0.08; // fração da largura
const PINCH_ON = 0.3;
const PINCH_OFF = 0.48;
const MARGIN = 0.008;
const MIN_SPEED = 0.3; // alturas de tela por segundo, perpendicular à corda
const ARM_MS = 350; // corda recém-criada não toca enquanto os dedos a soltam

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

/** Corda curta = nota aguda, corda longa = nota grave. */
export function noteForLength(length, aspect, scale = SCALES.neon) {
  const t = Math.min(1, Math.max(0, (length / aspect - MIN_LENGTH) / (scale.longest - MIN_LENGTH)));
  return scale.notes[Math.round(t * (scale.notes.length - 1))];
}

export class Strings {
  constructor() {
    this.scale = SCALES.neon;
    this.tracker = new FingerTracker();
    this.clear();
    this.pinches = new Map();
  }

  clear() {
    this.list = [];
    this.pulling = null;
    this.created = 0;
    this.sides = new Map();
    this.lastHit = new Map();
  }

  /** Devolve os eventos do quadro: new-hand, lost-hand, pinch, pull, stretch, release, play. */
  update(hands, { aspect, mirrored, time }) {
    const events = [];
    const toScreen = (p) => ({ x: (mirrored ? 1 - p.x : p.x) * aspect, y: p.y });
    const seen = new Set();

    for (const hand of hands) {
      seen.add(hand.id);
      let s = this.pinches.get(hand.id);
      if (!s) {
        s = { on: false, frames: 0 };
        this.pinches.set(hand.id, s);
        events.push({ type: 'new-hand' });
      }
      const w = hand.world;
      const palm = (dist(w[0], w[9]) + dist(w[5], w[17])) / 2 || 1e-6;
      s.gap = dist(w[4], w[8]) / palm;
      const want = s.on ? s.gap < PINCH_OFF : s.gap < PINCH_ON && dist(w[0], w[8]) / palm > 1;
      // Exige quadros seguidos, para uma leitura ruim não criar nem soltar a corda.
      s.frames = want === s.on ? 0 : s.frames + 1;
      if (s.frames >= (s.on ? 3 : 2)) {
        s.on = want;
        s.frames = 0;
        if (s.on) events.push({ type: 'pinch', gap: s.gap });
      }
      const thumb = toScreen(hand.points[4]);
      const index = toScreen(hand.points[8]);
      // Enquanto os dedos se abrem, a ponta da corda fica onde estava a pinça.
      if (!s.on || s.gap < PINCH_OFF) s.point = { x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 };
      s.index = index;
    }
    for (const id of this.pinches.keys()) {
      if (!seen.has(id)) {
        this.pinches.delete(id);
        events.push({ type: 'lost-hand' });
      }
    }

    this.updatePull(aspect, time, events);
    this.updatePlucks(hands, aspect, mirrored, time, events);
    return events;
  }

  updatePull(aspect, time, events) {
    const pinching = [...this.pinches].filter(([, s]) => s.on);
    if (this.pulling) {
      const ends = this.pulling.hands.map((id) => this.pinches.get(id));
      if (ends.every((s) => s?.on)) {
        const [a, b] = ends.map((s) => ({ ...s.point })).sort((p, q) => p.x - q.x);
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const note = noteForLength(length, aspect, this.scale);
        if (note !== this.pulling.note) events.push({ type: 'stretch', note });
        Object.assign(this.pulling, { a, b, length, note });
      } else {
        const s = this.pulling;
        this.pulling = null;
        if (s.length / aspect < MIN_LENGTH) return;
        s.born = time;
        this.list.push(s);
        if (this.list.length > MAX_STRINGS) this.list.shift();
        events.push({ type: 'release', string: s, number: this.list.length });
      }
    } else if (pinching.length === 2) {
      const [a, b] = pinching.map(([, s]) => ({ ...s.point })).sort((p, q) => p.x - q.x);
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const id = ++this.created;
      this.pulling = {
        id,
        a,
        b,
        length,
        note: noteForLength(length, aspect, this.scale),
        color: COLORS[(id - 1) % COLORS.length],
        hands: pinching.map(([handId]) => handId),
      };
      events.push({ type: 'pull' });
    }
  }

  updatePlucks(hands, aspect, mirrored, time, events) {
    const free = hands.filter((h) => !this.pulling?.hands.includes(h.id));
    const scaled = free.map((h) => ({ id: h.id, points: h.points.map((p) => ({ x: p.x, y: p.y })) }));
    for (const m of this.tracker.update(scaled, mirrored, time)) {
      for (const s of this.list) {
        const key = `${m.key}:${s.id}`;
        const ux = (s.b.x - s.a.x) / s.length;
        const uy = (s.b.y - s.a.y) / s.length;
        const offset = (p) => (p.y - s.a.y) * ux - (p.x * aspect - s.a.x) * uy;
        const d1 = offset(m.current);
        const side = d1 > MARGIN ? 1 : d1 < -MARGIN ? -1 : 0;
        if (!m.previous) {
          this.sides.delete(key);
          if (side) this.sides.set(key, side);
          continue;
        }
        if (!side) continue;
        const before = this.sides.get(key);
        this.sides.set(key, side);
        if (!before || before === side || time - s.born < ARM_MS) continue;

        const d0 = offset(m.previous);
        const speed = Math.abs(d1 - d0) / m.dt;
        if (speed < MIN_SPEED) continue;
        const t = Math.min(1, Math.max(0, d0 / (d0 - d1)));
        const x = (m.previous.x + (m.current.x - m.previous.x) * t) * aspect;
        const y = m.previous.y + (m.current.y - m.previous.y) * t;
        const u = ((x - s.a.x) * ux + (y - s.a.y) * uy) / s.length;
        if (u < 0 || u > 1) continue;

        const handKey = `${m.hand}:${s.id}`;
        if (time - (this.lastHit.get(handKey) ?? -Infinity) < 90) continue;
        this.lastHit.set(handKey, time);
        events.push({ type: 'play', string: s, u, speed, intensity: Math.min(1, 0.25 + speed / 3) });
      }
    }
  }
}

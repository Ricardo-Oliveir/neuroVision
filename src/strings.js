// Lógica das cordas (sem DOM nem áudio). Coordenadas na tela, em unidades da altura do vídeo:
// x vai de 0 até `aspect`, y vai de 0 a 1. Comprimentos e ângulos ficam corretos.
import { FingerTracker } from './FingerTracker.js';
import { CircleDetector } from './circle.js';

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
const ANCHOR_TIMEOUT = 8000; // desiste se o segundo círculo não vier
const LOST_MS = 1200;
const QUIET_MS = 700; // o resto do movimento de um círculo não conta como outro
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
    this.method = 'circulo'; // ou 'pinca'
    this.pinches = new Map();
    this.circles = new Map();
    this.clear();
  }

  clear() {
    this.list = [];
    this.pulling = null;
    this.circles.clear();
    this.quiet = new Map();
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
      if (this.method === 'pinca' && s.frames >= (s.on ? 3 : 2)) {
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

    if (this.method === 'circulo') this.updateCircle(hands, toScreen, aspect, time, events);
    else this.updatePull(aspect, time, events);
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

  /** Troca o jeito de criar cordas, descartando o que estava pela metade. */
  setMethod(method) {
    this.method = method;
    this.cancel();
  }

  cancel() {
    this.pulling = null;
    this.circles.clear();
    this.pinches.clear();
  }

  /** Primeiro círculo prende uma ponta, o dedo arrasta a corda e o segundo círculo fecha. */
  updateCircle(hands, toScreen, aspect, time, events) {
    const size = Math.min(aspect, 1);
    for (const hand of hands) {
      if (!this.circles.has(hand.id)) this.circles.set(hand.id, new CircleDetector());
      const tip = toScreen(hand.points[8]);
      const detector = this.circles.get(hand.id);
      let circle = null;
      if (time < (this.quiet.get(hand.id) ?? 0)) detector.reset();
      else circle = detector.add({ ...tip, t: time }, size);
      if (circle) this.quiet.set(hand.id, time + QUIET_MS);
      const s = this.pulling;

      if (!s) {
        if (!circle) continue;
        const id = ++this.created;
        const a = { x: circle.x, y: circle.y };
        this.pulling = {
          id,
          a,
          b: { ...a },
          length: 0,
          note: noteForLength(0, aspect, this.scale),
          color: COLORS[(id - 1) % COLORS.length],
          hands: [hand.id],
          started: time,
          seen: time,
        };
        events.push({ type: 'anchor' });
        continue;
      }
      if (s.hands[0] !== hand.id) continue;
      s.seen = time;
      const b = circle ? { x: circle.x, y: circle.y } : tip;
      const length = Math.hypot(b.x - s.a.x, b.y - s.a.y);
      const note = noteForLength(length, aspect, this.scale);
      if (note !== s.note && length / aspect >= MIN_LENGTH) events.push({ type: 'stretch', note });
      Object.assign(s, { b, length, note });
      if (!circle) continue;

      this.pulling = null;
      if (length / aspect < MIN_LENGTH) {
        events.push({ type: 'cancel' }); // círculo no mesmo lugar desiste da corda
        continue;
      }
      s.born = time;
      this.list.push(s);
      if (this.list.length > MAX_STRINGS) this.list.shift();
      events.push({ type: 'release', string: s, number: this.list.length });
    }
    const s = this.pulling;
    if (s && (time - s.seen > LOST_MS || time - s.started > ANCHOR_TIMEOUT)) {
      this.pulling = null;
      events.push({ type: 'cancel' });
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

import { bendAngle, clamp, dist, fingerBends, palmSize } from '../utils/geometry.js';

export const DEFAULT_THRESHOLDS = {
  pinchOn: 0.3, // distância polegar-indicador / palma para ativar a pinça
  pinchOff: 0.45, // histerese: só solta acima disto
  holdMs: 180, // tempo estável antes de confirmar um gesto
  fastSpeed: 5, // palmas por segundo
  approachSpeed: 0.9, // palmas por segundo entre as duas mãos
};

/** Estado dos dedos a partir de worldLandmarks (métricos, independem da rotação da mão). */
export function analyzeFingers(world) {
  const bends = fingerBends(world);
  const extended = bends.map((b, i) => {
    const tip = 8 + i * 4;
    return b < 70 && dist(world[0], world[tip]) > dist(world[0], world[tip - 2]) * 1.05;
  });
  const thumbBend = bendAngle(world[1], world[2], world[3]) + bendAngle(world[2], world[3], world[4]);
  const spread = dist(world[4], world[9]) / palmSize(world);
  const thumb = thumbBend < 65 && spread > 0.75;
  const openness = [
    clamp(1 - (thumbBend - 20) / 90),
    ...bends.map((b) => clamp(1 - (b - 15) / 150)),
  ];
  return { thumb, extended, openness };
}

/**
 * Gesto estático instantâneo (sem suavização temporal).
 * `image` precisa estar em coordenadas com x corrigido pelo aspecto (y cresce para baixo).
 */
export function classifyHand(world, image, wasPinching, t = DEFAULT_THRESHOLDS) {
  const { thumb, extended } = analyzeFingers(world);
  const [index, middle, ring, pinky] = extended;
  const count = extended.filter(Boolean).length;
  const palm = palmSize(world);
  const pinch = dist(world[4], world[8]) / palm;
  // No punho o indicador volta para a palma; na pinça ele fica projetado.
  const indexReach = dist(world[0], world[8]) / palm;

  if (pinch < (wasPinching ? t.pinchOff : t.pinchOn) && indexReach > 1.15) return 'Pinça';

  if (count === 0) {
    const dx = image[4].x - image[2].x;
    const dy = image[4].y - image[2].y;
    const up = dy < 0 && Math.abs(dy) > Math.abs(dx) * 1.2;
    const above = image[4].y < Math.min(image[5].y, image[9].y);
    if (thumb && up && above) return 'Positivo';
    return thumb ? 'Indefinido' : 'Punho fechado';
  }
  if (count === 4 && thumb) return 'Mão aberta';
  if (index && !middle && !ring && !pinky) return 'Indicador levantado';
  if (index && middle && !ring && !pinky) return 'Dois dedos';
  return 'Indefinido';
}

/** Confirma um rótulo só depois de ele permanecer estável por `holdMs`. */
export class Debouncer {
  constructor() {
    this.stable = 'Indefinido';
    this.candidate = 'Indefinido';
    this.since = 0;
  }

  update(label, now, holdMs) {
    if (label !== this.candidate) {
      this.candidate = label;
      this.since = now;
    }
    if (now - this.since >= holdMs) this.stable = this.candidate;
    return this.stable;
  }
}

export class GestureRecognizer {
  constructor(thresholds) {
    this.t = { ...DEFAULT_THRESHOLDS, ...thresholds };
    this.reset();
  }

  reset() {
    this.hands = new Map();
    this.pair = null;
  }

  /**
   * @param hands [{ id, world, image }]
   * @returns { hands: [{ id, gesture, pinch, fast, speed, openness }], pair: 'Aproximando'|'Afastando'|null }
   */
  update(hands, now) {
    const seen = new Set();
    const result = hands.map(({ id, world, image }) => {
      seen.add(id);
      const state = this.hands.get(id) || { debounce: new Debouncer(), last: null, speed: 0, fastUntil: 0 };
      this.hands.set(id, state);

      const center = { x: (image[0].x + image[9].x) / 2, y: (image[0].y + image[9].y) / 2 };
      const size = dist({ ...image[0], z: 0 }, { ...image[9], z: 0 }) || 1e-6;
      if (state.last && now > state.last.time) {
        const dt = (now - state.last.time) / 1000;
        const v = dt < 0.3 ? dist(center, state.last.center) / size / dt : 0;
        state.speed += 0.4 * (v - state.speed);
      }
      state.last = { center, time: now };
      if (state.speed > this.t.fastSpeed) state.fastUntil = now + 350;

      const raw = classifyHand(world, image, state.debounce.stable === 'Pinça', this.t);
      return {
        id,
        gesture: state.debounce.update(raw, now, this.t.holdMs),
        pinch: dist(world[4], world[8]) / palmSize(world),
        fast: now < state.fastUntil,
        speed: state.speed,
        openness: analyzeFingers(world).openness,
      };
    });
    for (const id of this.hands.keys()) if (!seen.has(id)) this.hands.delete(id);

    return { hands: result, pair: this.updatePair(hands, now) };
  }

  updatePair(hands, now) {
    if (hands.length !== 2) {
      this.pair = null;
      return null;
    }
    const [a, b] = hands.map((h) => h.image);
    const size = (dist({ ...a[0], z: 0 }, { ...a[9], z: 0 }) + dist({ ...b[0], z: 0 }, { ...b[9], z: 0 })) / 2 || 1e-6;
    const gap = dist({ ...a[9], z: 0 }, { ...b[9], z: 0 }) / size;
    if (!this.pair || now - this.pair.time > 300) {
      this.pair = { gap, time: now, rate: 0, debounce: new Debouncer() };
      return null;
    }
    const dt = (now - this.pair.time) / 1000;
    if (dt > 0) this.pair.rate += 0.25 * ((gap - this.pair.gap) / dt - this.pair.rate);
    Object.assign(this.pair, { gap, time: now });
    const { rate } = this.pair;
    const label =
      rate < -this.t.approachSpeed ? 'Aproximando' : rate > this.t.approachSpeed ? 'Afastando' : 'Indefinido';
    const stable = this.pair.debounce.update(label, now, 100);
    return stable === 'Indefinido' ? null : stable;
  }
}

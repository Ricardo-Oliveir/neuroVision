// Testa a matemática dos gestos com mãos geométricas sintéticas (não substitui o teste na câmera).
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyHand, GestureRecognizer } from '../src/components/GestureRecognition.js';

const P = (x, y) => ({ x, y, z: 0 });

/** Mão apontando para cima. `ext` = dedos esticados [ind, méd, anel, mín]. */
function hand({ ext = [0, 0, 0, 0], thumb = 'folded', dx = 0 } = {}) {
  const lm = [P(0, 0)];
  const thumbs = {
    folded: [P(-0.3, -0.2), P(-0.4, -0.5), P(-0.25, -0.7), P(-0.05, -0.75)],
    out: [P(-0.3, -0.2), P(-0.6, -0.45), P(-0.85, -0.65), P(-1.1, -0.85)],
    up: [P(-0.3, -0.3), P(-0.45, -0.7), P(-0.48, -1.1), P(-0.5, -1.5)],
  };
  lm.push(...thumbs[thumb]);
  [-0.3, 0, 0.27, 0.52].forEach((x, i) => {
    lm.push(P(x, -1));
    if (ext[i]) lm.push(P(x, -1.4), P(x, -1.7), P(x, -2));
    else lm.push(P(x, -1.35), P(x, -1.1), P(x, -0.8));
  });
  return lm.map((p) => P(p.x + dx, p.y));
}
const classify = (opts) => classifyHand(hand(opts), hand(opts), false);

test('gestos estáticos', () => {
  assert.equal(classify({ ext: [1, 1, 1, 1], thumb: 'out' }), 'Mão aberta');
  assert.equal(classify({}), 'Punho fechado');
  assert.equal(classify({ ext: [1, 0, 0, 0] }), 'Indicador levantado');
  assert.equal(classify({ ext: [1, 1, 0, 0] }), 'Dois dedos');
  assert.equal(classify({ thumb: 'up' }), 'Positivo');
});

test('pinça com histerese', () => {
  const lm = hand({ ext: [0, 1, 1, 1], thumb: 'out' });
  lm[6] = P(-0.55, -1.3);
  lm[7] = P(-0.75, -1.35);
  lm[8] = P(-0.9, -1.2);
  lm[4] = P(-0.95, -1.15);
  assert.equal(classifyHand(lm, lm, false), 'Pinça');
});

test('gesto só é confirmado depois do tempo de espera', () => {
  const g = new GestureRecognizer({ holdMs: 180 });
  const input = [{ id: 'a', world: hand(), image: hand() }];
  assert.equal(g.update(input, 0).hands[0].gesture, 'Indefinido');
  assert.equal(g.update(input, 100).hands[0].gesture, 'Indefinido');
  assert.equal(g.update(input, 200).hands[0].gesture, 'Punho fechado');
});

test('movimento rápido e mão parada', () => {
  const g = new GestureRecognizer();
  let r;
  for (let i = 0; i < 6; i++) r = g.update([{ id: 'a', world: hand(), image: hand() }], i * 33);
  assert.equal(r.hands[0].fast, false);
  for (let i = 6; i < 14; i++) r = g.update([{ id: 'a', world: hand(), image: hand({ dx: (i - 5) * 0.4 }) }], i * 33);
  assert.equal(r.hands[0].fast, true);
});

test('aproximação e afastamento das mãos', () => {
  for (const [sign, label] of [[-1, 'Aproximando'], [1, 'Afastando']]) {
    const g = new GestureRecognizer();
    let r;
    for (let i = 0; i < 20; i++) {
      const gap = 4 + sign * i * 0.1;
      r = g.update(
        [
          { id: 'a', world: hand(), image: hand() },
          { id: 'b', world: hand(), image: hand({ dx: gap }) },
        ],
        i * 33,
      );
    }
    assert.equal(r.pair, label);
  }
});

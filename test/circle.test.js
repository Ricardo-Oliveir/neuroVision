import test from 'node:test';
import assert from 'node:assert/strict';
import { CircleDetector } from '../src/circle.js';
import { Strings } from '../src/strings.js';

const circle = (cx, cy, r = 0.07, steps = 16, dir = 1) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = (dir * i * 2 * Math.PI) / steps;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
const line = (from, to, steps = 10) =>
  Array.from({ length: steps }, (_, i) => [0, 1].map((k) => from[k] + ((to[k] - from[k]) * (i + 1)) / steps));

const count = (path, step = 60) => {
  const d = new CircleDetector();
  return path.filter(([x, y], i) => d.add({ x, y, t: i * step }, 1)).length;
};

test('reconhece círculo nos dois sentidos, mesmo tremido, oval ou com poucos quadros', () => {
  assert.equal(count(circle(0.5, 0.5)), 1);
  assert.equal(count(circle(0.5, 0.5, 0.07, 16, -1)), 1);
  assert.equal(count(circle(0.5, 0.5, 0.06, 9), 90), 1);
  assert.equal(count(circle(0.5, 0.5).map(([x, y], i) => [x + (i % 2) * 0.006, 0.5 + (y - 0.5) * 0.7])), 1);
});

test('não confunde com linha, vai e vem, tremor, zigue-zague ou arco', () => {
  assert.equal(count(line([0.1, 0.1], [0.9, 0.9], 30)), 0);
  assert.equal(count([0, 1, 2, 3].flatMap(() => [...line([0.5, 0.3], [0.5, 0.6], 5), ...line([0.5, 0.6], [0.5, 0.3], 5)])), 0);
  assert.equal(count(Array.from({ length: 60 }, (_, i) => [0.5 + (i % 3) * 0.004, 0.5 + (i % 2) * 0.004])), 0);
  assert.equal(count(Array.from({ length: 30 }, (_, i) => [0.2 + i * 0.02, i % 2 ? 0.45 : 0.55])), 0);
  assert.equal(count(circle(0.5, 0.5).slice(0, 9)), 0);
});

/** Mão direita só com a ponta do indicador em (x, y). */
const hand = ([x, y]) => {
  const points = Array.from({ length: 21 }, () => ({ x, y }));
  const world = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  return [{ id: 'D', points, world }];
};
function draw(s, path, clock) {
  return path.flatMap((p) => s.update(hand(p), { aspect: 1, mirrored: false, time: (clock.t += 60) }));
}

test('círculo, arrastar e círculo criam a corda de centro a centro', () => {
  const s = new Strings();
  const clock = { t: 0 };
  assert.ok(draw(s, circle(0.2, 0.5), clock).some((e) => e.type === 'anchor'));
  draw(s, line([0.27, 0.5], [0.77, 0.5]), clock);
  assert.ok(s.pulling.length > 0.4);
  const events = draw(s, circle(0.7, 0.5), clock);
  assert.ok(events.some((e) => e.type === 'release'));
  assert.equal(s.list.length, 1);
  assert.ok(Math.abs(s.list[0].a.x - 0.2) < 0.03 && Math.abs(s.list[0].b.x - 0.7) < 0.03);
});

test('dois círculos no mesmo lugar cancelam; mão que some também', () => {
  const s = new Strings();
  const clock = { t: 0 };
  draw(s, circle(0.5, 0.5), clock);
  draw(s, Array(14).fill([0.57, 0.5]), clock);
  assert.ok(draw(s, circle(0.5, 0.5), clock).some((e) => e.type === 'cancel'));
  draw(s, Array(14).fill([0.57, 0.5]), clock);
  draw(s, circle(0.3, 0.3), clock);
  assert.ok(s.pulling);
  s.update([], { aspect: 1, mirrored: false, time: (clock.t += 2000) });
  assert.equal(s.pulling, null);
  assert.equal(s.list.length, 0);
});

test('passar do ponto no círculo não cancela nem começa outra corda', () => {
  const s = new Strings();
  const clock = { t: 0 };
  const generous = (x) => [...circle(x, 0.5), ...circle(x, 0.5).slice(1, 9)]; // uma volta e meia
  draw(s, generous(0.2), clock);
  assert.ok(s.pulling);
  draw(s, line([0.13, 0.5], [0.77, 0.5]), clock);
  const events = draw(s, [...generous(0.7), ...Array(15).fill([0.65, 0.5])], clock);
  assert.equal(events.filter((e) => e.type === 'release').length, 1);
  assert.equal(events.filter((e) => e.type === 'anchor' || e.type === 'cancel').length, 0);
  assert.equal(s.pulling, null);
});

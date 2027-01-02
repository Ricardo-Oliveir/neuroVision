import test from 'node:test';
import assert from 'node:assert/strict';
import { Strings, noteForLength, SCALES } from '../src/strings.js';
import { renderNote, noteFrequency } from '../src/synthesis.js';

/** Mão com a ponta do indicador em (x, y); pinch junta o polegar. */
function hand(id, x, y, pinch = false) {
  const points = Array.from({ length: 21 }, () => ({ x, y }));
  const world = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  world[9] = world[5] = { x: 0, y: -1 };
  world[17] = { x: 1, y: -1 };
  world[8] = { x: 0, y: -1.6 };
  world[4] = pinch ? { x: 0.05, y: -1.6 } : { x: -1, y: -1 };
  return { id, points, world };
}
function session() {
  const s = new Strings();
  s.setMethod('pinca');
  let time = 0;
  const run = (hands, n = 1) =>
    Array.from({ length: n }, () => s.update(hands, { aspect: 1.5, mirrored: false, time: (time += 33) })).flat();
  return { s, run };
}
const pinchBoth = (y1 = 0.5, y2 = 0.5) => [hand('E', 0.3, y1, true), hand('D', 0.7, y2, true)];
const open = () => [hand('E', 0.3, 0.5), hand('D', 0.7, 0.5)];

test('pinça nas duas mãos puxa a corda e soltar a prende', () => {
  const { s, run } = session();
  run(pinchBoth(), 3);
  assert.ok(s.pulling);
  const events = run(open(), 4);
  assert.equal(events.filter((e) => e.type === 'release').length, 1);
  assert.equal(s.list.length, 1);
  assert.equal(s.pulling, null);
});

test('uma mão só não cria corda; soltar com as mãos juntas também não', () => {
  const { s, run } = session();
  run([hand('E', 0.3, 0.5, true)], 6);
  assert.equal(s.pulling, null);
  run([hand('E', 0.5, 0.5, true), hand('D', 0.52, 0.5, true)], 4);
  run(open(), 4);
  assert.equal(s.list.length, 0);
});

test('dedo atravessa a corda e toca uma vez; parado não repete', () => {
  const { run } = session();
  run(pinchBoth(), 3);
  run(open(), 4);
  run([hand('E', 0.5, 0.4)], 12);
  const plays = run([hand('E', 0.5, 0.6)], 30).filter((e) => e.type === 'play');
  assert.equal(plays.length, 1);
  assert.ok(Math.abs(plays[0].u - 0.5) < 0.05);
});

test('funciona com corda inclinada e ignora o dedo fora dela', () => {
  const { run } = session();
  run(pinchBoth(0.2, 0.8), 3);
  run(open(), 4);
  run([hand('E', 0.9, 0.2)], 12);
  assert.equal(run([hand('E', 0.9, 0.9)], 3).filter((e) => e.type === 'play').length, 0);
  run([hand('E', 0.6, 0.25)], 12);
  assert.equal(run([hand('E', 0.4, 0.75)], 3).filter((e) => e.type === 'play').length, 1);
});

test('corda curta é aguda, longa é grave', () => {
  for (const scale of Object.values(SCALES)) {
    assert.equal(noteForLength(0.05, 1, scale), scale.notes[0]);
    assert.equal(noteForLength(0.8, 1, scale), scale.notes.at(-1));
  }
  // comprimentos observados no segundo vídeo
  assert.deepEqual([0.083, 0.12, 0.25, 0.31].map((l) => noteForLength(l, 1)), ['E6', 'D#6', 'G#5', 'E5']);
});

test('todas as notas soam afinadas', () => {
  const rate = 48000;
  for (const note of Object.values(SCALES).flatMap((s) => s.notes)) {
    const data = renderNote('nylon', note, rate);
    let best = 0, at = 0;
    for (let cents = -60; cents <= 60; cents += 3) {
      const w = (2 * Math.PI * noteFrequency(note) * 2 ** (cents / 1200)) / rate;
      let re = 0, im = 0;
      for (let i = 2400; i < 19200; i++) {
        re += data[i] * Math.cos(w * i);
        im += data[i] * Math.sin(w * i);
      }
      if (re * re + im * im > best) [best, at] = [re * re + im * im, cents];
    }
    assert.ok(Math.abs(at) <= 18, `${note}: ${at} cents`);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { FingerTracker } from '../src/interaction/FingerTracker.js';
import { StringCrossingDetector } from '../src/interaction/StringCrossingDetector.js';
import { renderNote, noteFrequency } from '../src/audio/synthesis.js';
import { SCALES, INSTRUMENTS } from '../src/audio/InstrumentManager.js';

const strings = [0.3, 0.4, 0.5, 0.6].map((y) => ({ y, x0: 0.04, x1: 0.96 }));
const hand = (id, y, x = 0.5) => ({ id, points: Array.from({ length: 21 }, () => ({ x, y })) });

/** Executa uma sequência de quadros (cada um = lista de mãos) e devolve os toques. */
function play(frames, { onlyIndex = true, step = 33 } = {}) {
  const tracker = new FingerTracker();
  const detector = new StringCrossingDetector();
  return frames.flatMap((hands, i) => detector.detect(tracker.update(hands, false, i * step, onlyIndex), strings, i * step));
}
const path = (...ys) => ys.map((y) => [hand('Direita', y)]);

test('cruzar uma corda toca uma nota, nos dois sentidos', () => {
  const hits = play(path(0.25, 0.28, 0.33, 0.36, 0.33, 0.27));
  assert.deepEqual(hits.map((h) => [h.string, h.direction]), [[0, 'descendo'], [0, 'subindo']]);
});

test('dedo parado ou tremendo sobre a corda não repete', () => {
  assert.equal(play(path(...Array(60).fill(0.3))).length, 0);
  assert.equal(play(path(0.27, ...Array.from({ length: 60 }, (_, i) => 0.3 + (i % 2 ? 0.006 : -0.006)))).length, 0);
});

test('movimento rápido toca todas as cordas atravessadas num quadro', () => {
  assert.deepEqual(play(path(0.2, 0.7)).map((h) => h.string), [0, 1, 2, 3]);
});

test('movimento lento demais é ignorado', () => {
  assert.equal(play(path(...Array.from({ length: 40 }, (_, i) => 0.27 + i * 0.002))).length, 0);
});

test('longe das cordas ou fora delas não dispara', () => {
  assert.equal(play(path(0.05, 0.2, 0.08, 0.25, 0.1)).length, 0);
  assert.equal(play([[hand('Direita', 0.2, 0.99)], [hand('Direita', 0.45, 0.99)]]).length, 0);
});

test('duas mãos tocam ao mesmo tempo, inclusive a mesma corda', () => {
  const hits = play([
    [hand('Direita', 0.25, 0.3), hand('Esquerda', 0.55, 0.7)],
    [hand('Direita', 0.35, 0.3), hand('Esquerda', 0.45, 0.7)],
  ]);
  assert.deepEqual(hits.map((h) => [h.hand, h.string]), [['Direita', 0], ['Esquerda', 2]]);
  const same = play([[hand('Direita', 0.25), hand('Esquerda', 0.25)], [hand('Direita', 0.35), hand('Esquerda', 0.35)]]);
  assert.equal(same.length, 2);
});

test('cinco dedos juntos na mesma corda não duplicam a nota', () => {
  assert.equal(play(path(0.25, 0.35), { onlyIndex: false }).length, 1);
});

test('mão que some e reaparece do outro lado não dispara', () => {
  assert.equal(play([[hand('Direita', 0.2)], ...Array(8).fill([]), [hand('Direita', 0.7)]]).length, 0);
});

test('todas as notas soam afinadas (violão, harpa e piano)', () => {
  const rate = 48000;
  const notes = new Set(Object.values(SCALES).flatMap((s) => s.notes));
  for (const instrument of ['nylon', 'steel', 'harp', 'piano']) {
    for (const note of notes) {
      const data = renderNote(instrument, note, rate);
      const f = noteFrequency(note);
      // correlação com senos ao redor da nota: o pico deve ficar a menos de 15 cents
      let best = 0, bestCents = 0;
      for (let cents = -60; cents <= 60; cents += 3) {
        const w = (2 * Math.PI * f * 2 ** (cents / 1200)) / rate;
        let re = 0, im = 0;
        for (let i = 4800; i < 43200; i++) {
          re += data[i] * Math.cos(w * i);
          im += data[i] * Math.sin(w * i);
        }
        if (re * re + im * im > best) [best, bestCents] = [re * re + im * im, cents];
      }
      assert.ok(Math.abs(bestCents) <= 15, `${instrument} ${note}: ${bestCents} cents`);
    }
  }
  for (const id of Object.keys(INSTRUMENTS)) assert.ok(renderNote(id, 'A2', rate).every(Number.isFinite));
});

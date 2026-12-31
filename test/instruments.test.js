import test from 'node:test';
import assert from 'node:assert/strict';
import { Drums, PADS } from '../src/drums.js';
import { Keyboard, KEYS } from '../src/keyboard.js';
import { renderNote } from '../src/synthesis.js';

// x já em coordenada de tela (a função espelha, como na câmera)
const hand = (x, y, id = 'D') => ({ id, points: Array.from({ length: 21 }, () => ({ x: 1 - x, y })) });

function play(instrument, frames) {
  return frames.flatMap((f, i) => instrument.update(f, (i + 1) * 33));
}
const path = (x, ...ys) => ys.map((y) => [hand(x, y)]);
const snare = PADS.find((p) => p.id === 'caixa');

test('bateria: golpe para baixo toca uma vez; subir e bater de novo repete', () => {
  const hits = play(new Drums(), path(snare.x, 0.5, 0.55, 0.74, 0.78, 0.8, 0.55, 0.75));
  assert.deepEqual(hits.map((h) => h.pad.id), ['caixa', 'caixa']);
});

test('bateria: dedo parado ou subindo não toca', () => {
  assert.equal(play(new Drums(), path(snare.x, ...Array(20).fill(0.8))).length, 0);
  assert.equal(play(new Drums(), path(snare.x, 0.98, 0.9, 0.8, 0.7, 0.6)).length, 0);
});

const middleOf = (note) => {
  const k = KEYS.find((key) => key.note === note);
  return k.black ? (k.x0 + k.x1) / 2 : k.x0 + (k.x1 - k.x0) * 0.45;
};

test('teclado: descer toca a tecla certa, branca ou preta, sem repetir', () => {
  for (const note of ['C4', 'E4', 'F#4', 'E5']) {
    const hits = play(new Keyboard(), path(middleOf(note), 0.55, 0.59, 0.66, 0.7, 0.7, 0.71));
    assert.deepEqual(hits.map((h) => h.key.note), [note]);
  }
});

test('teclado: deslizar por baixo ou subir não toca', () => {
  const k = new Keyboard();
  const slide = [0.1, 0.3, 0.5, 0.7].map((x) => [hand(x, 0.75)]);
  assert.equal(play(k, slide).length, 0);
  assert.equal(play(new Keyboard(), path(0.5, 0.8, 0.7, 0.6, 0.5)).length, 0);
});

/** Mão parada sobre o teclado; só o dedo indicado dobra. */
function still(x, tipY, tip = 12) {
  const points = Array.from({ length: 21 }, () => ({ x: 1 - x, y: 0.68 }));
  points[0] = { x: 1 - x, y: 0.88 };
  points[9] = { x: 1 - x, y: 0.72 };
  points[tip - 3] = { x: 1 - x, y: 0.7 };
  points[tip] = { x: 1 - x, y: tipY };
  return [{ id: 'D', points }];
}

test('teclado: dobrar um dedo com a mão parada toca uma vez por toque', () => {
  const x = middleOf('A4');
  const frames = [0.66, 0.66, 0.7, 0.75, 0.75, 0.75, 0.66, 0.66, 0.71, 0.76, 0.76].map((y) => still(x, y));
  assert.deepEqual(play(new Keyboard(), frames).map((h) => h.key.note), ['A4', 'A4']);
});

test('teclado: tremor do dedo não toca', () => {
  const frames = Array.from({ length: 40 }, (_, i) => still(0.5, 0.7 + (i % 2) * 0.008));
  assert.equal(play(new Keyboard(), frames).length, 0);
});

test('teclado: as duas mãos tocam juntas', () => {
  const hits = play(new Keyboard(), [
    [hand(middleOf('C4'), 0.58, 'E'), hand(middleOf('G4'), 0.58, 'D')],
    [hand(middleOf('C4'), 0.66, 'E'), hand(middleOf('G4'), 0.66, 'D')],
  ]);
  assert.deepEqual(hits.map((h) => h.key.note), ['C4', 'G4']);
});

test('todas as peças e teclas geram som válido', () => {
  for (const [instrument, notes] of [['drums', PADS.map((p) => p.id)], ['piano', KEYS.map((k) => k.note)]]) {
    for (const note of notes) {
      const data = renderNote(instrument, note, 48000);
      assert.ok(data.every(Number.isFinite) && data.some((v) => Math.abs(v) > 0.5), note);
    }
  }
});

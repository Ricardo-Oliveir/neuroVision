import test from 'node:test';
import assert from 'node:assert/strict';
import { Keyboard, KEYS } from '../src/keyboard.js';
import { renderNote } from '../src/synthesis.js';
import { SongPlayer } from '../src/player.js';
import { SONGS } from '../src/songs.js';

// x já em coordenada de tela (a função espelha, como na câmera)
const hand = (x, y, id = 'D') => ({ id, points: Array.from({ length: 21 }, () => ({ x: 1 - x, y })) });

function play(instrument, frames) {
  return frames.flatMap((f, i) => instrument.update(f, (i + 1) * 33));
}
const path = (x, ...ys) => ys.map((y) => [hand(x, y)]);
const middleOf = (note) => {
  const k = KEYS.find((key) => key.note === note);
  return k.x0 + (k.x1 - k.x0) * 0.45;
};

test('teclado: descer toca a tecla certa, sem repetir', () => {
  for (const note of ['C4', 'E4', 'G4', 'C5']) {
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
    [hand(middleOf('C4'), 0.64, 'E'), hand(middleOf('G4'), 0.64, 'D')],
    [hand(middleOf('C4'), 0.73, 'E'), hand(middleOf('G4'), 0.73, 'D')],
  ]);
  assert.deepEqual(hits.map((h) => h.key.note), ['C4', 'G4']);
});

test('todas as músicas usam só teclas que existem', () => {
  const notes = new Set(KEYS.map((k) => k.note));
  for (const song of Object.values(SONGS)) for (const [note, beats] of song.notes) assert.ok(notes.has(note) && beats > 0, `${song.title}: ${note}`);
});

const run = (player, seconds) => Array.from({ length: Math.round(seconds * 30) }, () => player.tick(1 / 30)).flat();
const song = SONGS.estrelinha;

test('aprender: a música espera a tecla certa', () => {
  const p = new SongPlayer();
  p.start(song, 'aprender');
  run(p, 20);
  assert.equal(p.time, p.next.time);
  assert.equal(p.press('D4'), 'wrong');
  assert.equal(p.press('C4'), 'hit');
  assert.equal(p.hits, 1);
});

test('tocar todas as notas certas conclui a música', () => {
  const p = new SongPlayer();
  p.start(song, 'aprender');
  while (p.next) {
    run(p, 3);
    assert.equal(p.press(p.next.note), 'hit');
  }
  run(p, 5);
  assert.ok(p.finished);
  assert.equal(p.hits, song.notes.length);
});

test('ritmo conta as notas perdidas e ouvir toca sozinho', () => {
  const p = new SongPlayer();
  p.start(song, 'ritmo');
  run(p, 60);
  assert.equal(p.mistakes, song.notes.length);
  p.start(song, 'ouvir');
  assert.equal(run(p, 60).length, song.notes.length);
  assert.ok(p.finished);
});

test('todas as teclas geram som válido', () => {
  for (const { note } of KEYS) {
    const data = renderNote('piano', note, 48000);
    assert.ok(data.every(Number.isFinite) && data.some((v) => Math.abs(v) > 0.5), note);
  }
});

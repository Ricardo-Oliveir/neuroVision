import './style.css';
import { Camera } from './Camera.js';
import { HandTracking } from './HandTracking.js';
import { AudioEngine } from './AudioEngine.js';
import { Strings, SCALES } from './strings.js';
import { Renderer } from './draw.js';
import { Keyboard, KEYS } from './keyboard.js';
import { SongPlayer } from './player.js';
import { SONGS } from './songs.js';

const $ = (id) => document.getElementById(id);
const video = $('video');
const camera = new Camera(video, () => stop('A câmera foi desconectada.'));
const tracker = new HandTracking();
const audio = new AudioEngine();
const strings = new Strings();
const renderer = new Renderer($('canvas'), video);
const player = new SongPlayer();
let lastTick = 0;
const keyboard = new Keyboard();
let mode = 'cordas';

let style = 'neon';
let running = false;
let frame = 0;
let hands = [];
let lastVideoTime = -1;
let latency = 0;
let frames = 0;
let since = 0;
let fps = 0;
let lastInfo = 0;
let lines = [];

function log(text, result, color = '#8b949e') {
  lines.push({ text, result, color });
  lines = lines.slice(-10);
  $('log').replaceChildren(
    ...lines.map((l) => {
      const li = document.createElement('li');
      const left = Object.assign(document.createElement('span'), { textContent: `> ${l.text}` });
      left.style.color = l.color;
      li.append(left, Object.assign(document.createElement('b'), { textContent: `→ ${l.result}` }));
      return li;
    }),
  );
}

function handle(events, time) {
  const label = strings.scale.label;
  for (const e of events) {
    if (e.note || e.string) renderer.title = label(e.note || e.string.note);
    if (e.type === 'new-hand') log('mão nova, 21 pontos', 'seguir', '#7ee787');
    else if (e.type === 'lost-hand') log('mão saiu da imagem', 'soltar');
    else if (e.type === 'pinch') log(`dedos se tocam, vão ${e.gap.toFixed(2)}`, 'pinça', '#67e8f9');
    else if (e.type === 'pull') log('pinça nas duas mãos', 'puxar corda', '#67e8f9');
    else if (e.type === 'anchor') {
      log('círculo', 'ponta presa', '#67e8f9');
      audio.play('nylon', strings.scale.notes[0], 0.2);
    } else if (e.type === 'cancel') log('corda cancelada', 'recomeçar');
    else if (e.type === 'stretch') audio.play('nylon', e.note, 0.15);
    else if (e.type === 'release') {
      const px = Math.round(e.string.length * video.videoHeight);
      log(`soltou, ${px} px`, `corda ${e.number} é ${label(e.string.note)}`, '#67e8f9');
      audio.play('nylon', e.string.note, 0.6);
      renderer.pluck(e.string, 0.5, 0.5, time);
    } else if (e.type === 'play') {
      log(`toque ${Math.round(e.speed * video.videoHeight)} px/s`, `tocar ${label(e.string.note)}`, e.string.color);
      audio.play('nylon', e.string.note, e.intensity);
      renderer.pluck(e.string, e.u, e.intensity, time);
    }
  }
}

/** Analisa as mãos no modo de instrumento escolhido. */
function play(now, time) {
  if (mode === 'cordas') {
    handle(strings.update(hands, { aspect: video.videoWidth / video.videoHeight, mirrored: true, time: now }), time);
  } else {
    for (const hit of keyboard.update(hands, now)) {
      audio.play('piano', hit.key.note, hit.intensity);
      keyboard.pressed.set(hit.key.note, time);
      player.press(hit.key.note);
    }
  }
}

/** Faz as notas caírem; no modo "ouvir", toca e acende as teclas sozinho. */
function advanceSong(time) {
  for (const n of player.tick((time - lastTick) / 1000)) {
    audio.play('piano', n.note, 0.8);
    keyboard.pressed.set(n.note, time);
  }
  lastTick = time;
  $('play').textContent = player.playing ? 'Parar' : 'Tocar';
}

function setMode(next) {
  mode = next;
  strings.cancel();
  strings.tracker.reset();
  keyboard.reset();
  player.stop();
  $('song').hidden = mode !== 'teclado';
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', button.dataset.mode === mode);
  }
  $('clear').hidden = mode !== 'cordas';
  $('method').hidden = mode !== 'cordas';
  $('panel').hidden = !running || style === 'neon' || mode !== 'cordas';
}

function loop(time) {
  if (!running) return;
  frame = requestAnimationFrame(loop);

  if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const now = performance.now();
    try {
      hands = tracker.detect(video, now);
      latency = latency * 0.9 + (performance.now() - now) * 0.1;
      frames++;
      play(now, time);
      const s = [...strings.pinches.values()][0];
      if (s?.index && now - lastInfo > 700) {
        lastInfo = now;
        const aspect = video.videoWidth / video.videoHeight;
        log(`ponta do indicador ${(s.index.x / aspect).toFixed(3)}, ${s.index.y.toFixed(3)}`, `vão ${s.gap.toFixed(2)}`);
      }
    } catch (err) {
      console.error(err);
      stop('O rastreamento falhou. Recarregue a página.');
      return;
    }
  }

  if (time - since >= 1000) {
    fps = Math.round((frames * 1000) / (time - since));
    frames = 0;
    since = time;
  }
  advanceSong(time);
  renderer.draw(hands, strings, tracker.connections, true, time, style, mode, keyboard, player);
  $('perf').textContent = `${fps} fps  ${Math.round(latency)} ms`;
  const points = hands.length * 21;
  $('summary').textContent =
    `mãos ${hands.length}   pontos ${points}   rosto —   cordas ${strings.list.length}`;
}

async function start() {
  const button = $('start');
  button.disabled = true;
  $('error').textContent = '';
  try {
    button.textContent = 'Ativando som…';
    await audio.start(); // dentro do clique, por exigência do navegador
    audio.prepare('nylon', Object.values(SCALES).flatMap((s) => s.notes));
    audio.prepare('piano', KEYS.map((k) => k.note));
    button.textContent = 'Abrindo câmera…';
    await camera.start().catch((e) => {
      throw Object.assign(e, { camera: true });
    });
    button.textContent = 'Carregando modelo de mãos…';
    await tracker.init();
    running = true;
    since = performance.now();
    $('intro').hidden = true;
    $('tools').hidden = false;
    $('song').hidden = mode !== 'teclado';
    $('panel').hidden = style === 'neon' || mode !== 'cordas';
    frame = requestAnimationFrame(loop);
  } catch (err) {
    console.error(err);
    stop(err.camera ? err.message : 'Não consegui carregar. Na primeira vez é preciso internet.');
  }
}

function stop(message = '') {
  running = false;
  cancelAnimationFrame(frame);
  camera.stop();
  tracker.reset();
  audio.stopAll();
  strings.clear();
  strings.cancel();
  keyboard.reset();
  player.stop();
  $('song').hidden = true;
  renderer.reset();
  hands = [];
  $('intro').hidden = false;
  $('panel').hidden = true;
  $('tools').hidden = true;
  $('error').textContent = message;
  $('start').disabled = false;
  $('start').textContent = 'Começar';
}

function clear(source) {
  strings.clear();
  renderer.reset();
  log(source, 'limpar cordas');
}

/** Alterna entre os visuais dos dois vídeos (cada um com sua escala, por isso limpa as cordas). */
function switchStyle() {
  style = style === 'neon' ? 'rastreio' : 'neon';
  strings.scale = SCALES[style];
  $('panel').hidden = !running || style === 'neon' || mode !== 'cordas';
  clear('troca de visual');
}

function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}

$('start').addEventListener('click', start);
$('clear').addEventListener('click', () => clear('botão limpar'));
$('style').addEventListener('click', switchStyle);
$('method').addEventListener('click', () => {
  strings.setMethod(strings.method === 'circulo' ? 'pinca' : 'circulo');
  $('method').textContent = strings.method === 'circulo' ? 'criar: círculo' : 'criar: pinça';
});
for (const button of document.querySelectorAll('[data-mode]')) {
  button.addEventListener('click', () => setMode(button.dataset.mode));
}
$('song-name').replaceChildren(...Object.entries(SONGS).map(([id, song]) => new Option(song.title, id)));
$('play').addEventListener('click', () => {
  if (player.playing) player.stop();
  else {
    keyboard.reset();
    player.start(SONGS[$('song-name').value], $('song-mode').value);
  }
});
for (const id of ['song-name', 'song-mode']) $(id).addEventListener('change', () => player.stop());

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('select')) return;
  if (key === 'c') clear('tecla C');
  if (key === 'v') switchStyle();
  if (key === '1') setMode('cordas');
  if (key === '2') setMode('teclado');
  if (key === 'f') fullscreen();
});

import './styles/main.css';
import './styles/animations.css';
import { Camera } from './components/Camera.js';
import { HandTracking } from './components/HandTracking.js';
import { FaceTracking } from './components/FaceTracking.js';
import { GestureRecognizer } from './components/GestureRecognition.js';
import { VisualEffects } from './components/VisualEffects.js';
import { Dashboard } from './components/Dashboard.js';
import { InstrumentControls } from './components/InstrumentControls.js';
import { handOrientation } from './utils/geometry.js';

const $ = (id) => document.getElementById(id);
const video = $('video');
const settings = { hands: true, face: true, particles: true, mirror: true, scan: false, intensity: 1 };

const camera = new Camera(video, () => stop('A câmera foi desconectada.'));
const handTracker = new HandTracking();
const faceTracker = new FaceTracking();
const gestures = new GestureRecognizer();
const effects = new VisualEffects($('canvas'), video);
const dashboard = new Dashboard();

const instrument = new InstrumentControls({ settings, onStart: () => start() });
effects.layer = instrument;

const emptyGestures = () => ({ hands: [], pair: null });
let running = false;
let busy = false;
let generation = 0;
let renderId = 0;
let detectId = 0;
let state;

function resetState() {
  state = {
    hands: [],
    face: null,
    gestures: emptyGestures(),
    lastVideoTime: -1,
    frame: 0,
    latency: null,
    renders: 0,
    detections: 0,
    fps: null,
    detectionFps: null,
    fpsSince: performance.now(),
    slowSince: 0,
    errors: 0,
    seen: new Map(),
  };
}

function step(name, status) {
  $(`boot-${name}`).dataset.status = status;
}

async function start() {
  if (running || busy) return;
  busy = true;
  const mine = ++generation;
  $('error').hidden = true;
  $('intro').hidden = false;
  $('boot').hidden = false;
  $('start-intro').hidden = true;
  $('toggle-camera').disabled = true;
  ['camera', 'hands', 'face'].forEach((n) => step(n, 'wait'));
  dashboard.system('Inicializando', 'loading');
  let current = 'camera';
  try {
    step(current, 'run');
    dashboard.camera('Aguardando permissão');
    await camera.start();
    step(current, 'ok');
    dashboard.camera('Ativa');
    current = 'hands';
    step(current, 'run');
    await handTracker.init();
    step(current, 'ok');
    current = 'face';
    step(current, 'run');
    await faceTracker.init();
    step(current, 'ok');
    if (mine !== generation) return;

    resetState();
    running = true;
    $('intro').hidden = true;
    $('toggle-camera').textContent = 'Parar câmera';
    dashboard.system('Online', 'live');
    dashboard.event('Rastreamento iniciado');
    renderId = requestAnimationFrame(render);
    detectId = requestAnimationFrame(detect);
  } catch (err) {
    console.error(err);
    step(current, 'fail');
    const message =
      current === 'camera'
        ? err.message
        : 'Não consegui carregar os modelos de visão. Na primeira execução é preciso internet (storage.googleapis.com).';
    stop(message);
  } finally {
    busy = false;
    $('toggle-camera').disabled = false;
  }
}

function stop(errorMessage) {
  generation++;
  running = false;
  cancelAnimationFrame(renderId);
  cancelAnimationFrame(detectId);
  camera.stop();
  handTracker.reset();
  faceTracker.reset();
  gestures.reset();
  effects.reset();
  instrument.reset();
  const canvas = $('canvas');
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  dashboard.clear(settings);
  dashboard.camera('Desligada');
  dashboard.system(errorMessage ? 'Erro' : 'Em espera', errorMessage ? 'error' : 'idle');
  $('toggle-camera').textContent = 'Iniciar câmera';
  $('intro').hidden = false;
  $('start-intro').hidden = false;
  $('start-intro').textContent = errorMessage ? 'Tentar novamente' : 'Ativar câmera';
  $('boot').hidden = !errorMessage;
  $('error').hidden = !errorMessage;
  $('error').textContent = errorMessage || '';
}

/** Laço de processamento: só roda a IA quando chega um quadro novo da câmera. */
function detect() {
  if (!running) return;
  detectId = requestAnimationFrame(detect);
  if (video.readyState < 2 || video.currentTime === state.lastVideoTime) return;
  state.lastVideoTime = video.currentTime;
  if (!settings.hands && !settings.face) return;

  const now = performance.now();
  state.frame++;
  try {
    // Em máquinas lentas o rosto é analisado em quadros alternados.
    const slow = instrument.active || state.latency > 30;
    if (settings.hands) {
      state.hands = handTracker.detect(video, now);
      instrument.update(state.hands, now); // toca antes do rosto, para o som sair mais cedo
    }
    if (settings.face && (!slow || state.frame % 2 === 0)) state.face = faceTracker.detect(video, now);
    state.errors = 0;
  } catch (err) {
    console.error(err);
    if (++state.errors > 10) stop('O motor de visão falhou repetidas vezes. Recarregue a página.');
    return;
  }
  const ms = performance.now() - now;
  state.latency = state.latency == null ? ms : state.latency * 0.9 + ms * 0.1;
  state.detections++;
  recognize(now);
  adapt(now);
}

function recognize(now) {
  const aspect = video.videoWidth / video.videoHeight || 1;
  const input = state.hands.map((h) => ({
    ...h,
    image: h.points.map((p) => ({ x: p.x * aspect, y: p.y, z: p.z * aspect })),
  }));
  const result = gestures.update(input, now);
  result.hands.forEach((g, i) => {
    g.orientation = handOrientation(input[i].image, input[i].side, settings.mirror);
    const label = g.fast ? 'Movimento rápido' : g.gesture;
    if (label !== 'Indefinido' && state.seen.get(g.id) !== label) {
      dashboard.event(`Mão ${g.id.toLowerCase()}: ${label}`);
      if (label === 'Pinça') {
        const a = input[i].points[4];
        const b = input[i].points[8];
        effects.addWave({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, now);
      }
    }
    state.seen.set(g.id, label);
  });
  for (const id of state.seen.keys()) if (!result.hands.some((g) => g.id === id)) state.seen.delete(id);
  if (result.pair && result.pair !== state.gestures.pair) dashboard.event(`Mãos: ${result.pair.toLowerCase()}`);
  state.gestures = result;
}

/** Se o processamento ficar lento por 3 s seguidos, reduz a resolução da câmera. */
function adapt(now) {
  if (state.latency < 45) {
    state.slowSince = 0;
  } else if (!state.slowSince) {
    state.slowSince = now;
  } else if (now - state.slowSince > 3000) {
    state.slowSince = 0;
    camera.downgrade().then((ok) => ok && dashboard.event('Resolução reduzida para manter a fluidez'));
  }
}

/** Laço de renderização: desenha o último resultado disponível. */
function render(time) {
  if (!running) return;
  renderId = requestAnimationFrame(render);
  state.renders++;
  const elapsed = time - state.fpsSince;
  if (elapsed >= 1000) {
    state.fps = Math.round((state.renders * 1000) / elapsed);
    state.detectionFps = Math.round((state.detections * 1000) / elapsed);
    state.renders = state.detections = 0;
    state.fpsSince = time;
  }
  effects.draw(
    { hands: state.hands, face: state.face, faceTask: faceTracker, handConnections: handTracker.connections },
    settings,
    time,
  );
  instrument.setHandCount(state.hands.length);
  dashboard.update(
    {
      ...state,
      settings,
      resolution: video.videoWidth ? `${video.videoWidth}×${video.videoHeight}` : '–',
      delegate: handTracker.delegate || '–',
    },
    time,
  );
}

$('start-intro').addEventListener('click', start);
$('toggle-camera').addEventListener('click', () => (running ? stop() : start()));

for (const key of ['hands', 'face', 'particles', 'mirror', 'scan']) {
  const input = $(`c-${key}`);
  settings[key] = input.checked;
  input.addEventListener('change', () => {
    settings[key] = input.checked;
    if (!state) return;
    if (key === 'hands' && !input.checked) {
      state.hands = [];
      state.gestures = emptyGestures();
      state.seen.clear();
      handTracker.reset();
      gestures.reset();
    }
    if (key === 'face' && !input.checked) {
      state.face = null;
      faceTracker.reset();
    }
  });
}

const bindRange = (id, apply, format) => {
  const input = $(id);
  const update = () => {
    apply(Number(input.value));
    $(`${id}-out`).textContent = format(Number(input.value));
  };
  input.addEventListener('input', update);
  update();
};
bindRange('c-intensity', (v) => (settings.intensity = v / 100), (v) => `${v}%`);
bindRange('c-pinch', (v) => {
  gestures.t.pinchOn = v / 100;
  gestures.t.pinchOff = v / 100 + 0.15;
}, (v) => (v / 100).toFixed(2));
bindRange('c-hold', (v) => (gestures.t.holdMs = v), (v) => `${v} ms`);
bindRange('c-speed', (v) => (gestures.t.fastSpeed = v), (v) => `${v}`);

$('c-colors').addEventListener('click', () => effects.nextPalette());
$('c-fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    dashboard.event('Tela cheia não disponível neste navegador');
  }
});

window.addEventListener('pagehide', () => {
  stop();
  handTracker.close();
  faceTracker.close();
});

const $ = (id) => document.getElementById(id);
const FINGERS = ['Pol', 'Ind', 'Méd', 'Anel', 'Mín'];

export class Dashboard {
  constructor() {
    this.lastRender = 0;
    this.log = [];
  }

  text(id, value) {
    const el = $(id);
    if (el.textContent !== String(value)) el.textContent = value;
  }

  camera(status) {
    this.text('t-camera', status);
  }

  system(label, state) {
    this.text('system-state', label);
    document.body.dataset.state = state;
  }

  event(label) {
    this.log.unshift(`${new Date().toLocaleTimeString('pt-BR')}  ${label}`);
    this.log.length = Math.min(this.log.length, 6);
    $('t-log').replaceChildren(
      ...this.log.map((line) => Object.assign(document.createElement('li'), { textContent: line })),
    );
  }

  /** Atualiza a telemetria no máximo 8 vezes por segundo. */
  update(data, now) {
    if (now - this.lastRender < 125) return;
    this.lastRender = now;
    const { hands, face, gestures, settings } = data;
    this.text('t-hands', hands.length);
    this.text('t-points', hands.length * 21 + (face ? face.length : 0));
    this.text('t-face', !settings.face ? 'Desativado' : face ? 'Rastreando' : 'Procurando');
    this.text('t-fps', data.fps ?? '–');
    this.text('t-dfps', data.detectionFps ?? '–');
    this.text('t-latency', data.latency == null ? '–' : `${data.latency.toFixed(1)} ms`);
    this.text('t-res', data.resolution);
    this.text('t-delegate', data.delegate);

    const labels = gestures.hands.map((g) => g.gesture).filter((g) => g !== 'Indefinido');
    if (gestures.hands.some((g) => g.fast)) labels.push('Movimento rápido');
    if (gestures.pair) labels.push(gestures.pair === 'Aproximando' ? 'Mãos se aproximando' : 'Mãos se afastando');
    this.text('t-gesture', labels.join(' + ') || '—');

    const cards = gestures.hands.map((g) => {
      const card = document.createElement('div');
      card.className = 'hand-card';
      const title = document.createElement('strong');
      title.textContent = `Mão ${g.id.toLowerCase()} · ${g.gesture}`;
      const info = document.createElement('small');
      info.textContent = `${g.orientation} · pinça ${g.pinch.toFixed(2)} · vel. ${g.speed.toFixed(1)}`;
      const bars = document.createElement('div');
      bars.className = 'bars';
      g.openness.forEach((value, i) => {
        const bar = document.createElement('span');
        bar.dataset.name = FINGERS[i];
        bar.style.setProperty('--v', value.toFixed(2));
        bar.title = `${FINGERS[i]}: ${Math.round(value * 100)}% aberto`;
        bars.append(bar);
      });
      card.append(title, info, bars);
      return card;
    });
    $('t-handcards').replaceChildren(...cards);
  }

  clear(settings) {
    this.lastRender = 0;
    this.update(
      {
        hands: [],
        face: null,
        gestures: { hands: [], pair: null },
        settings,
        fps: null,
        detectionFps: null,
        latency: null,
        resolution: '–',
        delegate: '–',
      },
      performance.now(),
    );
  }
}

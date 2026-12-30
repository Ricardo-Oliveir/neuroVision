import { AudioEngine } from '../audio/AudioEngine.js';
import { InstrumentManager, INSTRUMENTS, SCALES } from '../audio/InstrumentManager.js';
import { FingerTracker } from '../interaction/FingerTracker.js';
import { StringCrossingDetector } from '../interaction/StringCrossingDetector.js';
import { VirtualStrings } from '../visual/VirtualStrings.js';

const $ = (id) => document.getElementById(id);

/** Liga o painel do instrumento ao rastreamento de mãos já existente. */
export class InstrumentControls {
  /** @param onStart chamado para ligar a câmera (se ainda estiver desligada) */
  constructor({ settings, onStart }) {
    this.settings = settings;
    this.audio = new AudioEngine();
    this.manager = new InstrumentManager();
    this.tracker = new FingerTracker();
    this.detector = new StringCrossingDetector();
    this.strings = new VirtualStrings();
    this.active = false;
    this.count = 0;

    const fill = (id, entries) =>
      $(id).replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
    fill('i-instrument', Object.entries(INSTRUMENTS));
    fill('i-scale', Object.entries(SCALES).map(([k, s]) => [k, s.label]));
    this.manager.instrument = $('i-instrument').value;
    this.manager.scale = $('i-scale').value;
    this.strings.setNotes(this.manager.notes);

    $('i-start').addEventListener('click', async () => {
      try {
        await this.audio.start(); // precisa vir primeiro, ainda dentro do clique
      } catch (err) {
        console.error(err);
        $('i-status').textContent = 'Não foi possível ativar o áudio neste navegador.';
        return;
      }
      this.audio.prepare(this.manager.instrument, this.manager.notes);
      this.active = true;
      this.tracker.reset();
      this.detector.reset();
      $('i-start').textContent = 'INSTRUMENTO ATIVO';
      $('i-status').textContent = 'Passe os dedos pelas cordas. Teclas 1 a 9 trocam o acorde.';
      $('c-hands').checked || $('c-hands').click();
      onStart();
    });
    $('i-mute').addEventListener('click', () => {
      this.audio.setMuted(!this.audio.muted);
      $('i-mute').textContent = this.audio.muted ? 'ATIVAR SOM' : 'SILENCIAR';
      $('i-mute').setAttribute('aria-pressed', this.audio.muted);
    });

    const bind = (id, event, apply) => {
      const el = $(id);
      el.addEventListener(event, () => apply(el));
      apply(el);
    };
    bind('i-volume', 'input', (el) => this.audio.setVolume(el.value / 100));
    bind('i-sensitivity', 'input', (el) => this.detector.setSensitivity(Number(el.value)));
    bind('i-guitar', 'change', (el) => (this.strings.guitar = el.checked));
    bind('i-fingers', 'change', (el) => {
      this.onlyIndex = el.value === 'index';
      this.tracker.reset();
    });
    bind('i-instrument', 'change', (el) => this.change({ instrument: el.value }));
    bind('i-scale', 'change', (el) => this.change({ scale: el.value }));

    window.addEventListener('keydown', (e) => {
      const key = Object.keys(SCALES)[Number(e.key) - 1];
      if (!key || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('select, input')) return;
      $('i-scale').value = key;
      this.change({ scale: key });
    });
  }

  change({ instrument, scale }) {
    if (instrument) this.manager.instrument = instrument;
    if (scale && scale !== this.manager.scale) {
      this.manager.scale = scale;
      this.strings.setNotes(this.manager.notes);
      this.detector.reset();
    }
    this.audio.stopAll();
    this.audio.prepare(this.manager.instrument, this.manager.notes);
  }

  /** Chamado a cada quadro novo analisado. */
  update(hands, time) {
    if (!this.active) return;
    const motions = this.tracker.update(hands, this.settings.mirror, time, this.onlyIndex);
    for (const hit of this.detector.detect(motions, this.strings.strings, time)) {
      const { note } = this.strings.strings[hit.string];
      this.audio.play(note, hit.intensity, hit.delay);
      this.strings.hit(hit, time, this.settings.particles);
      $('i-count').textContent = ++this.count;
      $('i-last').textContent = `${note} · ${hit.hand.toLowerCase()} · ${hit.direction}`;
    }
  }

  setHandCount(n) {
    if ($('i-hands').textContent !== String(n)) $('i-hands').textContent = n;
  }

  /** Câmera parada: silencia e esquece posições. */
  reset() {
    this.audio.stopAll();
    this.tracker.reset();
    this.detector.reset();
    this.strings.particles.clear();
    this.setHandCount(0);
  }

  draw(ctx, rect, time, dt) {
    if (this.active) this.strings.draw(ctx, rect, time, dt);
  }
}

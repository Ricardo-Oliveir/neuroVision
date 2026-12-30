import * as Tone from 'tone';
import { renderNote } from './synthesis.js';

const MAX_VOICES = 24;

/** Toca as notas pré-geradas pelo Tone.js: fontes independentes = polifonia e disparo imediato. */
export class AudioEngine {
  constructor() {
    this.buffers = new Map();
    this.voices = new Set();
    this.volume = 0.8;
    this.muted = false;
    this.ready = false;
  }

  /** Precisa ser chamado dentro de um clique (política de áudio do navegador). */
  async start() {
    if (!this.ready) {
      Tone.setContext(new Tone.Context({ latencyHint: 'interactive', lookAhead: 0 }));
    }
    await Tone.start();
    if (this.ready) return;
    this.master = new Tone.Volume().toDestination();
    const limiter = new Tone.Limiter(-2).connect(this.master);
    this.reverb = new Tone.Reverb({ decay: 1.8, preDelay: 0.01, wet: 0.2 }).connect(limiter);
    this.delay = new Tone.FeedbackDelay({ delayTime: 0.23, feedback: 0.18, wet: 0.08 }).connect(this.reverb);
    this.bus = new Tone.Gain(0.5).connect(this.delay);
    await this.reverb.ready;
    this.ready = true;
    this.applyVolume();
  }

  /** Gera de antemão todas as notas, para não haver atraso na hora de tocar. */
  prepare(instrument, notes) {
    if (!this.ready) return;
    this.instrument = instrument;
    const rate = Tone.getContext().sampleRate;
    for (const note of notes) {
      const key = `${instrument}:${note}`;
      if (this.buffers.has(key)) continue;
      const data = renderNote(instrument, note, rate);
      this.buffers.set(key, Tone.ToneAudioBuffer.fromArray(data));
    }
  }

  play(note, intensity = 0.7, delay = 0) {
    const buffer = this.buffers.get(`${this.instrument}:${note}`);
    if (!this.ready || this.muted || !buffer) return;
    if (this.voices.size >= MAX_VOICES) this.release(this.voices.values().next().value);
    const gain = new Tone.Gain(0.25 + 0.75 * intensity).connect(this.bus);
    const source = new Tone.ToneBufferSource({ url: buffer, fadeOut: 0.03 }).connect(gain);
    const voice = { source, gain };
    source.onended = () => {
      this.voices.delete(voice);
      source.dispose();
      gain.dispose();
    };
    this.voices.add(voice);
    source.start(Tone.now() + delay);
  }

  release(voice) {
    this.voices.delete(voice);
    voice.source.stop();
  }

  stopAll() {
    for (const voice of [...this.voices]) this.release(voice);
  }

  setVolume(value) {
    this.volume = value;
    this.applyVolume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) this.stopAll();
    this.applyVolume();
  }

  applyVolume() {
    if (!this.master) return;
    const db = this.muted || this.volume <= 0 ? -Infinity : Tone.gainToDb(this.volume) + 2;
    this.master.volume.value = db;
  }
}

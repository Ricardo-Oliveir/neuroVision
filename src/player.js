// Controla a música com notas caindo (sem DOM). Tempos em segundos.
export const LEAD = 2.6; // quanto tempo a nota leva caindo até o teclado
const WINDOW = 0.4; // tolerância para acertar, antes e depois

export class SongPlayer {
  constructor() {
    this.stop();
  }

  stop() {
    this.notes = [];
    this.playing = false;
    this.finished = false;
    this.time = 0;
    this.hits = 0;
    this.streak = 0;
    this.mistakes = 0;
  }

  /** mode: 'aprender' (espera você), 'ritmo' (não espera) ou 'ouvir' (toca sozinho). */
  start(song, mode) {
    this.stop();
    this.mode = mode;
    this.title = song.title;
    const beat = 60 / song.bpm;
    let at = LEAD + 0.5;
    this.notes = song.notes.map(([note, beats]) => {
      const item = { note, time: at, length: beats * beat, state: 'waiting' };
      at += item.length;
      return item;
    });
    this.end = at + 0.6;
    this.playing = true;
  }

  get next() {
    return this.notes.find((n) => n.state === 'waiting');
  }

  /** Avança o relógio. Devolve as notas que o modo "ouvir" deve tocar agora. */
  tick(dt) {
    if (!this.playing) return [];
    this.time += Math.min(dt, 0.1);
    const auto = [];
    let next = this.next;
    if (this.mode === 'aprender' && next && this.time > next.time) this.time = next.time;
    if (this.mode === 'ouvir') {
      while (next && this.time >= next.time) {
        next.state = 'hit';
        auto.push(next);
        next = this.next;
      }
    }
    if (this.mode === 'ritmo') {
      while (next && this.time > next.time + WINDOW) {
        next.state = 'missed';
        this.mistakes++;
        this.streak = 0;
        next = this.next;
      }
    }
    if (!next && this.time >= this.end) {
      this.playing = false;
      this.finished = true;
    }
    return auto;
  }

  /** Tecla apertada pelo jogador: 'hit', 'wrong' ou null (fora de hora). */
  press(note) {
    const next = this.playing && this.mode !== 'ouvir' ? this.next : null;
    if (!next || next.time - this.time > WINDOW) return null;
    if (next.note !== note) {
      this.mistakes++;
      this.streak = 0;
      return 'wrong';
    }
    next.state = 'hit';
    this.hits++;
    this.streak++;
    return 'hit';
  }
}

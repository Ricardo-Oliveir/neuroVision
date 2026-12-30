// Geração das notas como ondas prontas (funções puras, testáveis sem navegador).
// Cordas: modelo Karplus-Strong estendido, afinado com atraso fracionário.

const NOTE_INDEX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

export function noteFrequency(note) {
  const [, name, octave] = note.match(/^([A-G]#?)(\d)$/);
  return 440 * 2 ** ((NOTE_INDEX[name] + (Number(octave) + 1) * 12 - 69) / 12);
}

// decay = segundos até cair 60 dB; bright = brilho do ataque; pick = ponto da palhetada na corda
const PLUCKED = {
  nylon: { decay: 3.2, bright: 0.38, damp: 0.5, pick: 0.18, body: 0.55 },
  steel: { decay: 4.2, bright: 0.8, damp: 0.25, pick: 0.11, body: 0.4 },
  harp: { decay: 3.6, bright: 0.55, damp: 0.4, pick: 0.45, body: 0.15 },
};

function random(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967296) * 2 - 1;
  };
}

/** Ressonador passa-banda somado ao sinal: imita a caixa de madeira do violão. */
function resonate(data, sampleRate, freq, q, gain) {
  const w = (2 * Math.PI * freq) / sampleRate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  const b0 = alpha / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = b0 * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    data[i] = x + y * gain;
  }
}

function pluck(freq, sampleRate, p) {
  const length = Math.floor(sampleRate * 3);
  const out = new Float32Array(length);
  // O filtro de amortecimento atrasa `damp` amostras; o passa-tudo completa a fração.
  const period = sampleRate / freq - p.damp;
  let size = Math.floor(period);
  let frac = period - size;
  if (frac < 0.1) {
    size -= 1;
    frac += 1;
  }
  const coef = (1 - frac) / (1 + frac);
  const line = new Float32Array(size);
  const noise = random(Math.round(freq * 1000));
  let low = 0;
  for (let i = 0; i < size; i++) {
    low += p.bright * (noise() - low);
    line[i] = low;
  }
  const offset = Math.max(1, Math.floor(size * p.pick));
  const burst = Float32Array.from(line, (v, i) => v - line[(i + offset) % size]);
  const mean = burst.reduce((s, v) => s + v, 0) / size;
  line.set(burst.map((v) => v - mean));

  const loss = 0.001 ** (1 / (p.decay * freq));
  let pos = 0, prev = 0, apIn = 0, apOut = 0;
  for (let i = 0; i < length; i++) {
    const sample = line[pos];
    out[i] = sample;
    const damped = loss * ((1 - p.damp) * sample + p.damp * prev);
    prev = sample;
    apOut = coef * (damped - apOut) + apIn;
    apIn = damped;
    line[pos] = apOut;
    pos = (pos + 1) % size;
  }
  resonate(out, sampleRate, 105, 4, p.body * 1.6);
  resonate(out, sampleRate, 215, 3, p.body);
  resonate(out, sampleRate, 420, 3, p.body * 0.6);
  return out;
}

function piano(freq, sampleRate) {
  const out = new Float32Array(Math.floor(sampleRate * 3));
  for (let n = 1; n <= 8; n++) {
    const f = freq * n * Math.sqrt(1 + 0.0004 * n * n); // inarmonicidade das cordas do piano
    if (f > sampleRate / 2.2) break;
    const amp = 1 / n ** 1.5;
    for (const detune of [0.9992, 1.0008]) {
      const w = (2 * Math.PI * f * detune) / sampleRate;
      for (let i = 0; i < out.length; i++) {
        out[i] += amp * Math.sin(w * i) * Math.exp((-i / sampleRate) * (1.3 + n * 0.55));
      }
    }
  }
  return out;
}

function synth(freq, sampleRate) {
  const out = new Float32Array(Math.floor(sampleRate * 2.2));
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    let saw = 0;
    for (const d of [0.996, 1, 1.004]) saw += ((freq * d * t) % 1) * 2 - 1;
    const cutoff = 300 + 5000 * Math.exp(-t * 4);
    low += (1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate)) * (saw / 3 - low);
    out[i] = (low + 0.25 * Math.sin(Math.PI * freq * t)) * Math.exp(-t * 1.8);
  }
  return out;
}

export function renderNote(instrument, note, sampleRate) {
  const freq = noteFrequency(note);
  const data =
    instrument === 'piano' ? piano(freq, sampleRate)
    : instrument === 'synth' ? synth(freq, sampleRate)
    : pluck(freq, sampleRate, PLUCKED[instrument]);
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const attack = Math.floor(sampleRate * 0.002);
  const release = Math.floor(sampleRate * 0.08);
  for (let i = 0; i < data.length; i++) {
    const env = Math.min(1, i / attack, (data.length - 1 - i) / release);
    data[i] *= (0.8 / (peak || 1)) * env;
  }
  return data;
}

/** Instrumentos e afinações. As cordas vão de cima (grave) para baixo (aguda), como no violão. */
export const INSTRUMENTS = {
  nylon: 'Violão nylon',
  steel: 'Violão aço',
  harp: 'Harpa',
  piano: 'Piano',
  synth: 'Synth',
};

export const SCALES = {
  standard: { label: 'Violão: afinação padrão', notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  C: { label: 'Acorde de C (Dó)', notes: ['C3', 'E3', 'G3', 'C4', 'E4', 'G4'] },
  G: { label: 'Acorde de G (Sol)', notes: ['G2', 'B2', 'D3', 'G3', 'B3', 'G4'] },
  D: { label: 'Acorde de D (Ré)', notes: ['D3', 'A3', 'D4', 'F#4', 'A4', 'D5'] },
  Am: { label: 'Acorde de Am (Lá menor)', notes: ['A2', 'E3', 'A3', 'C4', 'E4', 'A4'] },
  Em: { label: 'Acorde de Em (Mi menor)', notes: ['E2', 'B2', 'E3', 'G3', 'B3', 'E4'] },
  F: { label: 'Acorde de F (Fá)', notes: ['F2', 'C3', 'F3', 'A3', 'C4', 'F4'] },
  major: { label: 'Escala de Dó maior (8 cordas)', notes: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'] },
  penta: { label: 'Pentatônica de Dó (8 cordas)', notes: ['C3', 'D3', 'E3', 'G3', 'A3', 'C4', 'D4', 'E4'] },
};

export class InstrumentManager {
  constructor() {
    this.instrument = 'nylon';
    this.scale = 'standard';
  }

  get notes() {
    return SCALES[this.scale].notes;
  }
}

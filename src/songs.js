// Músicas de domínio público que cabem em uma oitava de teclas brancas. Cada item: [nota, duração em tempos].
const parse = (text) =>
  text.trim().split(/\s+/).map((item) => {
    const [note, beats = '1'] = item.split(':');
    return [note, Number(beats)];
  });

export const SONGS = {
  estrelinha: {
    title: 'Brilha, brilha, estrelinha',
    bpm: 80,
    notes: parse(`C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2
      G4 G4 F4 F4 E4 E4 D4:2 G4 G4 F4 F4 E4 E4 D4:2
      C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2`),
  },
  sino: {
    title: 'Bate o sino (Jingle Bells)',
    bpm: 96,
    notes: parse(`E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:0.5 E4:4
      F4 F4 F4:1.5 F4:0.5 F4 E4 E4 E4:0.5 E4:0.5 E4 D4 D4 E4 D4:2 G4:2`),
  },
  alegria: {
    title: 'Ode à Alegria (Beethoven)',
    bpm: 88,
    notes: parse(`E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2
      E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:0.5 C4:2`),
  },
  carneirinho: {
    title: 'O carneirinho da Maria',
    bpm: 92,
    notes: parse('E4 D4 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 G4 G4:2 E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4:4'),
  },
};

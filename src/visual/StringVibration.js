const DURATION = 1.6; // constante de amortecimento visual, em segundos

/** Estado físico de uma corda: onda que sai do ponto do toque e volta ao repouso. */
export class StringVibration {
  constructor() {
    this.amp = 0;
    this.start = 0;
    this.at = 0.5;
  }

  hit(position, intensity, time) {
    this.at = Math.min(0.95, Math.max(0.05, position));
    this.amp = 0.012 + 0.03 * intensity;
    this.start = time;
  }

  energy(time) {
    const t = (time - this.start) / 1000;
    const e = this.amp * Math.exp((-t * 3.2) / DURATION);
    return e > 0.0006 ? e : 0;
  }

  /** Deslocamento (fração da altura) na posição u (0..1) da corda. */
  offset(u, time) {
    const e = this.energy(time);
    if (!e) return 0;
    const t = (time - this.start) / 1000;
    const shape = u < this.at ? u / this.at : (1 - u) / (1 - this.at); // triângulo da palhetada
    const ripple = Math.sin(Math.PI * u * 7) * 0.25 * Math.exp(-t * 4);
    return e * (shape * Math.cos(t * 55) + ripple * Math.sin(t * 90));
  }
}

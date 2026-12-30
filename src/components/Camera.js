const RESOLUTIONS = [
  { width: 1280, height: 720 },
  { width: 960, height: 540 },
  { width: 640, height: 480 },
];

const MESSAGES = {
  NotAllowedError: 'Permissão da câmera negada. Libere o acesso no ícone ao lado do endereço e tente de novo.',
  NotFoundError: 'Nenhuma câmera foi encontrada neste dispositivo.',
  NotReadableError: 'A câmera está em uso por outro programa. Feche-o e tente de novo.',
  OverconstrainedError: 'A câmera não suporta a configuração solicitada.',
};

export class Camera {
  constructor(video, onEnded) {
    this.video = video;
    this.onEnded = onEnded;
    this.stream = null;
    this.level = 0;
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Este navegador não dá acesso à câmera. Use Chrome ou Edge em localhost ou HTTPS.');
    }
    this.stop();
    this.level = 0;
    const { width, height } = RESOLUTIONS[0];
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: width }, height: { ideal: height } },
      });
    } catch (err) {
      throw new Error(MESSAGES[err.name] || `Não foi possível abrir a câmera (${err.name}).`);
    }
    this.stream.getVideoTracks()[0].addEventListener('ended', () => this.onEnded?.());
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  /** Reduz a resolução um nível. Retorna false se já está no mínimo. */
  async downgrade() {
    const track = this.stream?.getVideoTracks()[0];
    if (!track || this.level >= RESOLUTIONS.length - 1) return false;
    const { width, height } = RESOLUTIONS[++this.level];
    try {
      await track.applyConstraints({ width: { ideal: width }, height: { ideal: height } });
      return true;
    } catch {
      return false;
    }
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}

import { HandLandmarker } from '@mediapipe/tasks-vision';
import { createLandmarker } from './vision.js';
import { LandmarkSmoother } from '../utils/smoothing.js';

const MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class HandTracking {
  constructor() {
    this.smoothers = new Map();
  }

  async init() {
    if (this.task) return;
    Object.assign(
      this,
      await createLandmarker(HandLandmarker, MODEL, {
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
      }),
    );
    this.connections = HandLandmarker.HAND_CONNECTIONS;
  }

  detect(video, time) {
    const r = this.task.detectForVideo(video, time);
    const used = new Set();
    const hands = r.landmarks.map((points, i) => {
      // O modelo presume imagem espelhada; como enviamos o quadro original, os lados são invertidos.
      const side = r.handedness[i][0].categoryName === 'Left' ? 'Direita' : 'Esquerda';
      const id = used.has(side) ? `${side} 2` : side;
      used.add(id);
      if (!this.smoothers.has(id)) this.smoothers.set(id, new LandmarkSmoother());
      return {
        id,
        side,
        score: r.handedness[i][0].score,
        points: this.smoothers.get(id).filter(points, time),
        world: r.worldLandmarks[i],
      };
    });
    for (const [id, s] of this.smoothers) if (!used.has(id)) s.reset();
    return hands;
  }

  reset() {
    this.smoothers.clear();
  }

  close() {
    this.task?.close();
    this.task = null;
  }
}

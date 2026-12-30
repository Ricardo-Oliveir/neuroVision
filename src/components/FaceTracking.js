import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { createLandmarker } from './vision.js';
import { LandmarkSmoother } from '../utils/smoothing.js';

const MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export class FaceTracking {
  constructor() {
    this.smoother = new LandmarkSmoother({ minCutoff: 1.2, beta: 20 });
  }

  async init() {
    if (this.task) return;
    Object.assign(this, await createLandmarker(FaceLandmarker, MODEL, { numFaces: 1 }));
    const F = FaceLandmarker;
    const chain = (ids) => ids.slice(1).map((end, i) => ({ start: ids[i], end }));
    this.contours = [
      F.FACE_LANDMARKS_FACE_OVAL,
      F.FACE_LANDMARKS_LEFT_EYE,
      F.FACE_LANDMARKS_RIGHT_EYE,
      F.FACE_LANDMARKS_LEFT_EYEBROW,
      F.FACE_LANDMARKS_RIGHT_EYEBROW,
      F.FACE_LANDMARKS_LIPS,
      chain([168, 6, 197, 195, 5, 4, 1, 2]), // dorso do nariz
      chain([129, 98, 97, 2, 326, 327, 358]), // base do nariz
    ];
    this.mesh = F.FACE_LANDMARKS_TESSELATION;
  }

  detect(video, time) {
    const points = this.task.detectForVideo(video, time).faceLandmarks[0];
    if (!points) {
      this.smoother.reset();
      return null;
    }
    return this.smoother.filter(points, time);
  }

  reset() {
    this.smoother.reset();
  }

  close() {
    this.task?.close();
    this.task = null;
  }
}

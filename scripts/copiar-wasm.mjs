// Copia o runtime WASM do MediaPipe para public/, para ser servido pela própria aplicação.
import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('public/wasm', { recursive: true });
cpSync('node_modules/@mediapipe/tasks-vision/wasm', 'public/wasm', {
  recursive: true,
  filter: (src) => !src.includes('mask_tracker'),
});

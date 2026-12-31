import { FilesetResolver } from '@mediapipe/tasks-vision';

let fileset;

/** Carrega o runtime WASM uma única vez (servido localmente de /wasm). */
export function getFileset() {
  fileset ??= FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}wasm`).catch((e) => {
    fileset = undefined;
    throw e;
  });
  return fileset;
}

/** Cria um detector na GPU e, se falhar, na CPU. */
export async function createLandmarker(Task, modelAssetPath, options) {
  const files = await getFileset();
  const make = (delegate) =>
    Task.createFromOptions(files, {
      ...options,
      runningMode: 'VIDEO',
      baseOptions: { modelAssetPath, delegate },
    });
  try {
    return { task: await make('GPU'), delegate: 'GPU' };
  } catch (err) {
    console.warn('GPU indisponível, usando CPU.', err);
    return { task: await make('CPU'), delegate: 'CPU' };
  }
}

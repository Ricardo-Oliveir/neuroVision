export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/** Ângulo, em graus, entre os segmentos a→b e b→c. 0 = dedo reto. */
export function bendAngle(a, b, c) {
  const u = { x: b.x - a.x, y: b.y - a.y, z: (b.z || 0) - (a.z || 0) };
  const v = { x: c.x - b.x, y: c.y - b.y, z: (c.z || 0) - (b.z || 0) };
  const m = Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z);
  if (!m) return 0;
  return (Math.acos(clamp((u.x * v.x + u.y * v.y + u.z * v.z) / m, -1, 1)) * 180) / Math.PI;
}

/** Tamanho de referência da palma, para que os limiares não dependam da distância à câmera. */
export const palmSize = (lm) => (dist(lm[0], lm[9]) + dist(lm[5], lm[17])) / 2 || 1e-6;

/** Curvatura (graus somados) de cada dedo: indicador, médio, anelar, mínimo. */
export function fingerBends(lm) {
  return [5, 9, 13, 17].map(
    (i) => bendAngle(lm[i], lm[i + 1], lm[i + 2]) + bendAngle(lm[i + 1], lm[i + 2], lm[i + 3]),
  );
}

/**
 * Orientação da mão. `image` em coordenadas da imagem NÃO espelhada (x corrigido pelo aspecto),
 * `side` é a mão física do usuário: 'Direita' ou 'Esquerda'.
 */
export function handOrientation(image, side, mirrored) {
  const w = image[0];
  const a = image[5];
  const b = image[17];
  const cross = (a.x - w.x) * (b.y - w.y) - (a.y - w.y) * (b.x - w.x);
  const palm = side === 'Direita' ? cross > 0 : cross < 0;

  const dx = (image[9].x - w.x) * (mirrored ? -1 : 1);
  const dy = image[9].y - w.y;
  let direction;
  if (Math.abs(dy) >= Math.abs(dx)) direction = dy < 0 ? 'para cima' : 'para baixo';
  else direction = dx < 0 ? 'para a esquerda' : 'para a direita';
  return `${palm ? 'Palma' : 'Dorso'} · ${direction}`;
}

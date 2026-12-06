// Pixel-art helpers. Games draw on a small canvas that CSS scales up with
// `image-rendering: pixelated`, so every drawn pixel becomes a crisp square.

/** Shared palette for text-grid sprites. '.' is transparent. */
export const PALETTE = {
  k: '#1a1423', // outline
  w: '#fff6e0', // highlight
  s: '#a8b5c4', // light grey
  S: '#5f6b7a', // dark grey
  r: '#e8434f',
  R: '#a02336',
  o: '#f59e42',
  y: '#ffd23f',
  Y: '#d08a1f',
  g: '#5ad36a',
  G: '#2f8a45',
  c: '#5fd8f0',
  b: '#4a7bf0',
  B: '#2b45a8',
  p: '#b065e8',
  P: '#6c33a8',
  n: '#9a5b34', // brown
};

/**
 * Renders a text-grid sprite to an offscreen canvas (one character per pixel).
 * @param {string[]} rows equal-length strings of palette keys
 */
export function makeSprite(rows, palette = PALETTE) {
  const canvas = document.createElement('canvas');
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  const ctx = canvas.getContext('2d');
  rows.forEach((row, y) => {
    [...row].forEach((key, x) => {
      if (key === '.') return;
      const color = palette[key];
      if (!color) throw new Error(`Unknown palette key "${key}"`);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    });
  });
  return canvas;
}

/** Sets up a low-resolution canvas and returns its 2D context. */
export function setupPixelCanvas(canvas, width, height) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

/** Converts a pointer event to canvas pixel coordinates. */
export function toCanvasPoint(canvas, event) {
  // clientLeft/clientWidth exclude the CSS border, so clicks map to the drawn pixels
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.floor(((event.clientX - rect.left - canvas.clientLeft) / canvas.clientWidth) * canvas.width),
    y: Math.floor(((event.clientY - rect.top - canvas.clientTop) / canvas.clientHeight) * canvas.height),
  };
}

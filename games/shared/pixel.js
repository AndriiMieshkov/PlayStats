// Pixel-art helpers. Games draw on a small canvas that CSS scales up with
// `image-rendering: pixelated`, so every drawn pixel becomes a crisp square.
// Sprites come from Aseprite sheets (see assets.js and games/art).

/** An offscreen canvas for pre-rendering sprites/layers, with smoothing off so pixels stay crisp. */
export function createOffscreen(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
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

export const clamp01 = (t) => Math.max(0, Math.min(1, t));

/** Pseudo-random number 0..1 for item i: scatters stars and the like, the same way after every reload. */
export const spot = (i, salt) => ((Math.sin(i * 127.1 + salt * 311.7) * 43758.5453) % 1 + 1) % 1;

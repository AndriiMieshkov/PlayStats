// Sprite-sheet loader for the PNG + JSON pairs exported from Aseprite (games/art/export.sh).
// Frames are named "<file>/<tag>-<frame>", e.g. "memory-icons/heart-0".
//
//   const atlas = await loadAtlas('memory-flip');
//   atlas.draw(ctx, 'memory-cards/back-0', x, y);

const ASSETS = new URL('../assets/', import.meta.url);

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${url}`));
    image.src = url;
  });
}

/** Builds a name → frame rectangle map from Aseprite's json-array export. */
export function indexFrames(data) {
  const frames = new Map();
  for (const entry of data.frames) {
    const { x, y, w, h } = entry.frame;
    frames.set(entry.filename, { x, y, w, h });
  }
  return frames;
}

export async function loadAtlas(name) {
  const [data, image] = await Promise.all([
    fetch(new URL(`${name}.json`, ASSETS)).then((response) => {
      if (!response.ok) throw new Error(`Could not load ${name}.json`);
      return response.json();
    }),
    loadImage(new URL(`${name}.png`, ASSETS).href),
  ]);
  const frames = indexFrames(data);

  function frame(frameName) {
    const rect = frames.get(frameName);
    if (!rect) throw new Error(`No frame "${frameName}" in ${name}`);
    return rect;
  }

  return {
    frame,
    /** Draws a frame at (x, y), optionally stretched to (width, height). */
    draw(ctx, frameName, x, y, width, height) {
      const f = frame(frameName);
      ctx.drawImage(image, f.x, f.y, f.w, f.h, x, y, width ?? f.w, height ?? f.h);
    },
    /** Repeats a frame across the whole canvas at height y, scrolled `offset` px to the left. */
    tile(ctx, frameName, y, offset = 0) {
      const { w } = frame(frameName);
      for (let x = -Math.floor(offset % w); x < ctx.canvas.width; x += w) this.draw(ctx, frameName, x, y);
    },
  };
}

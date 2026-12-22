// The garden at dusk behind the hub title: layers from the "garden" sheet drift at different speeds,
// follow the pointer a little, and bees and fireflies fly between them.
import { loadAtlas } from '../shared/assets.js';
import { setupPixelCanvas } from '../shared/pixel.js';
import { animate } from './animate.js';
import { BEE_WIDTH, crossing, visit, wrap } from './paths.js';

const H = 180;        // internal height; the width follows the page so pixels stay square
const LAYER_W = 256;
const LAYERS = [
  { frame: 'garden-layers/hills-0', y: 92, speed: 1.5, depth: 2 },
  { frame: 'garden-layers/trees-0', y: 98, speed: 4, depth: 5 },
  { frame: 'garden-layers/bed-0', y: H - 72, speed: 9, depth: 10 },
];
const CLOUDS = [
  { frame: 'garden-props/cloud1-0', x: 40, y: 34, speed: 2.2 },
  { frame: 'garden-props/cloud2-0', x: 190, y: 14, speed: 1.4 },
  { frame: 'garden-props/cloud1-0', x: 330, y: 52, speed: 3 },
];
// Bees cross the picture below the title. Wide screens have room beside it for the moon and one more bee
const BEES = [
  { x: 60, y: 122, speed: 24, sway: 6, phase: 0 },
  { x: 250, y: 112, speed: 31, sway: 7, phase: 4 },
];
const VISITOR = { speed: 20, reach: 0.68 };
const WIDE = 260;
// Fixed pseudo-random spots, so a reload shows the same sky
export const spot = (i, salt) => ((Math.sin(i * 127.1 + salt * 311.7) * 43758.5453) % 1 + 1) % 1;
const STARS = Array.from({ length: 70 }, (_, i) => ({ x: spot(i, 1), y: spot(i, 2) ** 1.5 * 84, phase: spot(i, 3) * 7, big: i % 9 === 0 }));
const FIREFLIES = Array.from({ length: 16 }, (_, i) => ({ x: spot(i, 4), y: 118 + spot(i, 5) * 40, phase: spot(i, 6) * 7 }));

export async function mountGarden(canvas) {
  const atlas = await loadAtlas('garden');
  let ctx;
  let W = 0;
  let look = 0;       // where the view points, eased towards the pointer (-1 left … 1 right)
  let lookTarget = 0;

  function resize() {
    const width = Math.max(120, Math.ceil((canvas.clientWidth / canvas.clientHeight) * H));
    if (width === W) return false;
    W = width;
    ctx = setupPixelCanvas(canvas, W, H);
    return true;
  }

  function drawBee({ x, left }, y, beat) {
    const frame = `garden-bee/bee-${Math.floor(beat) % 4}`;
    if (!left) {
      atlas.draw(ctx, frame, Math.round(x), Math.round(y));
      return;
    }
    ctx.save(); // the sprite faces right: mirror it
    ctx.translate(Math.round(x) + BEE_WIDTH, Math.round(y));
    ctx.scale(-1, 1);
    atlas.draw(ctx, frame, 0, 0);
    ctx.restore();
  }

  function draw(t) {
    look += (lookTarget - look) * 0.05;
    for (let x = 0; x < W; x += 16) atlas.draw(ctx, 'garden-sky/sky-0', x, 0);

    for (const star of STARS) {
      // Keep the sky behind the menu and the title calm so the text stays easy to read
      if (star.y < 18 || (star.y > 30 && star.x < 0.62)) continue;
      const glow = Math.sin(t * 1.3 + star.phase);
      if (glow < -0.75) continue;
      ctx.fillStyle = glow > 0.6 ? '#ffffff' : '#a99bc2';
      const x = Math.floor(star.x * W);
      const y = Math.floor(star.y);
      ctx.fillRect(x, y, 1, 1);
      if (star.big && glow > 0.6) {
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillRect(x, y - 1, 1, 3);
      }
    }
    const wide = W >= WIDE;
    if (wide) atlas.draw(ctx, 'garden-props/moon-0', Math.round(W * 0.78 - 24 - look), 14);
    for (const cloud of CLOUDS) {
      atlas.draw(ctx, cloud.frame, Math.round(wrap(cloud.x - t * cloud.speed - look * 2, W + 48) - 48), cloud.y);
    }

    LAYERS.forEach((layer, i) => {
      const offset = Math.round(wrap(t * layer.speed + look * layer.depth, LAYER_W));
      for (let x = -offset; x < W; x += LAYER_W) atlas.draw(ctx, layer.frame, x, layer.y);
      if (i === 1) {
        // The hive stands in the bed: same speed, drawn first so grass covers its foot
        const bed = LAYERS[2];
        const lap = Math.max(W + 120, 520);
        const x = wrap(W * 0.68 - t * bed.speed - look * bed.depth + 48, lap) - 48;
        atlas.draw(ctx, 'garden-props/hive-0', Math.round(x), 106);
      }
    });

    BEES.forEach((bee) => {
      drawBee(crossing(t, W, bee), bee.y + Math.sin(t * 1.7 + bee.phase) * bee.sway, t * 20 + bee.phase);
    });
    if (wide) drawBee(visit(t, W, VISITOR), 70 + Math.sin(t * 0.9) * 12, t * 20 + 1);
    for (const fly of FIREFLIES) {
      const glow = Math.sin(t * 1.8 + fly.phase);
      if (glow < 0) continue;
      const x = Math.floor(wrap(fly.x * W + Math.sin(t * 0.5 + fly.phase) * 14, W));
      const y = Math.floor(fly.y + Math.cos(t * 0.7 + fly.phase) * 8);
      ctx.fillStyle = 'rgba(255, 210, 63, 0.25)';
      ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = glow > 0.6 ? '#fff07a' : '#ffd23f';
      ctx.fillRect(x, y, 1, 1);
    }
  }

  resize();
  const animation = animate(canvas, draw, { startAt: 4 });
  new ResizeObserver(() => { if (resize()) animation.redraw(); }).observe(canvas);
  window.addEventListener('pointermove', (event) => {
    lookTarget = (event.clientX / window.innerWidth) * 2 - 1;
  }, { passive: true });
}

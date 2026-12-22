// Runs a drawing only while it can be seen: on screen, in a visible tab, and not when the visitor
// prefers reduced motion (they get one still frame).
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const FRAME_MS = 1000 / 30; // pixel art doesn't need more, and laptops stay quiet

/**
 * @param {Element} element watched for visibility
 * @param {(seconds: number) => void} draw
 * @param {{ startAt?: number, playing?: boolean }} options startAt: time of the still frame
 */
export function animate(element, draw, { startAt = 0, playing = true } = {}) {
  let time = startAt;
  let onScreen = false;
  let request = 0;
  let last = 0;

  function frame(now) {
    request = requestAnimationFrame(frame);
    const elapsed = now - last;
    if (elapsed < FRAME_MS - 1) return;
    last = now;
    time += Math.min(elapsed, 100) / 1000; // no jump after a pause
    draw(time);
  }

  function update() {
    const run = playing && onScreen && !document.hidden && !reducedMotion.matches;
    if (run && !request) {
      last = performance.now();
      request = requestAnimationFrame(frame);
    } else if (!run && request) {
      cancelAnimationFrame(request);
      request = 0;
    }
  }

  draw(time);
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; update(); }).observe(element);
  document.addEventListener('visibilitychange', update);
  reducedMotion.addEventListener('change', update);

  return {
    setPlaying(value) { playing = value; update(); },
    redraw() { draw(time); },
  };
}

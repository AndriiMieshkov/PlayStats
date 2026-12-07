// Memory Flip rules, kept free of DOM/canvas code so they can be unit-tested.

export const MIN_SCORE = 200;

/** Card icons; each is a frame "memory-icons/<name>-0" in assets/memory-flip.png (games/art). */
export const ICONS = ['heart', 'star', 'gem', 'key', 'potion', 'coin', 'mushroom', 'shield'];

/** Interaction sounds (synthesised, see shared/sound.js). */
export const SOUNDS = ['button', 'flip', 'match', 'mismatch'];

/**
 * Score for a finished board. Must stay within the server limits for memory-flip
 * (max 5000, ≥ 8 s, ≤ 600 points/s; see the V5 migration).
 */
export function scoreFor(seconds, misses) {
  return Math.max(MIN_SCORE, Math.round(5000 - 50 * seconds - 50 * misses));
}

/** Fisher–Yates shuffle (in place). */
export function shuffle(items, random = Math.random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** A shuffled deck with every icon twice. */
export function createDeck(iconNames, random = Math.random) {
  return shuffle([...iconNames, ...iconNames], random);
}

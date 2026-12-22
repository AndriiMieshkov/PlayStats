import { useState } from 'react'

/** Pixel art of a game (public/art/<slug>.png, 160×90). Shows nothing for a game without a picture. */
export function GameArt({ slug }: { slug: string }) {
  const [missing, setMissing] = useState(false)
  if (missing) return null
  return <img className="game-art" src={`/art/${slug}.png`} alt="" width="160" height="90" onError={() => setMissing(true)} />
}

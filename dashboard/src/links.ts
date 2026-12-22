/** Where the games live. VITE_GAMES_URL overrides it. */
const GAMES_URL: string =
  import.meta.env.VITE_GAMES_URL ?? (import.meta.env.PROD ? 'https://playstats-games-one.vercel.app' : 'http://localhost:5500')

export const ARCADE_URL = `${GAMES_URL}/`
export const gameUrl = (slug: string) => `${GAMES_URL}/${encodeURIComponent(slug)}/`
export const REPO_URL = 'https://github.com/AndriiMieshkov/PlayStats'

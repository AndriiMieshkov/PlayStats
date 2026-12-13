// Human-readable names for the metric tags the API reports.

export const REJECTION_REASONS: Record<string, string> = {
  no_session: 'No recorded game start',
  expired: 'Session older than a day',
  over_max: 'Above the max score',
  too_short: 'Shorter than the minimum game',
  too_fast: 'Points faster than possible',
  unsolved: 'Queen Bees boards not all solved',
  mismatch: 'Not the score the server computed',
  duplicate: 'Session already scored',
}

export const RATE_LIMITERS: Record<string, string> = {
  requests: 'All API requests (per IP)',
  login: 'Logins',
  registration: 'New accounts',
  scores: 'Score submissions',
  events: 'Analytics events',
  live: 'Live streams',
}

/** Pace at or above this share of the game's limit is highlighted for review. */
export const SUSPICIOUS_PACE = 0.8

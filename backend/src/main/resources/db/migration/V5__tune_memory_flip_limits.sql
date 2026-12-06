-- Memory Flip scoring (games/memory-flip): max(200, 5000 - 50 * seconds - 50 * mistakes).
-- A perfect 8 s run scores 4600 (575 points/s), so the original limits rejected honest fast games.
UPDATE games
SET max_score = 5000,
    min_duration_ms = 8000,
    max_score_per_second = 600
WHERE slug = 'memory-flip';

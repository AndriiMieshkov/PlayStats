-- Hive Mind (games/hive-mind): out-forage a rival hive run by the Bees Algorithm over 7 days.
-- A meadow holds 900 nectar in total (TOTAL_NECTAR in logic.js), so scores stay below 1000.
-- 7 days of flights can't be played in under ~15 s; 900 nectar in 12 s would be 75 points/s.
INSERT INTO games (slug, name, description, max_score, min_duration_ms, max_score_per_second)
VALUES ('hive-mind', 'Hive Mind', 'Out-forage a rival hive that thinks with the Bees Algorithm.', 1000, 12000, 100);

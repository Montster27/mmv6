-- 2026-12-05 — Day 1 evening: the student-union arcade cabinet now runs
-- Neon Serpent Grid (embedded Pillowfort game) instead of the built-in snake.
--
-- Only the `go_to_union` option's mini_game.type changes ("snake" →
-- "neon_serpent"). Its config stays `{}`, so the target score, time limit
-- and tries come from the adaptive difficulty ranges in
-- src/domain/minigames/embeddedGames.ts. Everything else on the option
-- (precludes, outcome, reaction_text, routing) is untouched.
--
-- Requires the embedded mini-game support from feature/embedded-minigames
-- (MiniGameShell must know "neon_serpent"). Apply only once that code is
-- deployed; older builds render nothing for an unknown mini-game type.

UPDATE storylets
SET choices = (
  SELECT jsonb_agg(
    CASE
      WHEN choice->>'id' = 'go_to_union' AND choice->'mini_game'->>'type' = 'snake'
        THEN jsonb_set(choice, '{mini_game,type}', '"neon_serpent"'::jsonb)
      ELSE choice
    END
    ORDER BY ord
  )
  FROM jsonb_array_elements(choices) WITH ORDINALITY AS arr(choice, ord)
)
WHERE storylet_key = 'evening_choice';

-- Verify: the union option now launches neon_serpent, and the other two
-- options still launch caps and memory.
DO $$
DECLARE
  union_type TEXT;
  others_ok INT;
BEGIN
  SELECT c->'mini_game'->>'type' INTO union_type
  FROM storylets s, jsonb_array_elements(s.choices) c
  WHERE s.storylet_key = 'evening_choice' AND c->>'id' = 'go_to_union';

  IF union_type IS DISTINCT FROM 'neon_serpent' THEN
    RAISE EXCEPTION 'evening_choice.go_to_union mini_game.type is %, expected neon_serpent', union_type;
  END IF;

  SELECT count(*) INTO others_ok
  FROM storylets s, jsonb_array_elements(s.choices) c
  WHERE s.storylet_key = 'evening_choice'
    AND ((c->>'id' = 'go_to_party' AND c->'mini_game'->>'type' = 'caps')
      OR (c->>'id' = 'go_to_cards' AND c->'mini_game'->>'type' = 'memory'));

  IF others_ok <> 2 THEN
    RAISE EXCEPTION 'evening_choice party/cards mini-games changed unexpectedly (% of 2 intact)', others_ok;
  END IF;
END $$;

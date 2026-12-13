#!/usr/bin/env bash
# Sends fake and abusive requests to a PlayStats API and checks each one is rejected.
#
#   scripts/security-smoke-test.sh                                   # local API on :8080
#   scripts/security-smoke-test.sh https://<api>.onrender.com https://<games>.vercel.app
#   FLOOD=1 scripts/security-smoke-test.sh ...                       # also send 320 requests to test throttling
#
# Creates one throwaway account (atk_<random>). Exit code = number of failed checks.
set -uo pipefail

API=${1:-http://localhost:8080}
ALLOWED_ORIGIN=${2:-http://localhost:5500}
J='Content-Type: application/json'
FAILED=0

check() { # name expected actual
  if [[ "$3" == "$2" ]]; then printf "  PASS  %-52s %s\n" "$1" "$3"
  else printf "  FAIL  %-52s expected %s, got %s\n" "$1" "$2" "$3"; FAILED=$((FAILED + 1)); fi
}
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
b64url() { printf '%s' "$1" | base64 | tr '+/' '-_' | tr -d '=\n'; }
json() { python3 -c "import sys, json; print(json.load(sys.stdin)$1)"; }

echo "API: $API"
U="atk_$RANDOM$RANDOM"
TOKEN=$(curl -s -X POST "$API/api/auth/register" -H "$J" \
  -d "{\"username\":\"$U\",\"email\":\"$U@example.com\",\"password\":\"password123\"}" | json "['token']")
[[ -z "$TOKEN" ]] && { echo "Could not register a test account"; exit 1; }

echo "== Forged tokens"
HEADER=$(cut -d. -f1 <<<"$TOKEN"); SIGNATURE=$(cut -d. -f3 <<<"$TOKEN")
check "payload edited to claim player 1" 401 "$(code "$API/api/players/me" -H "Authorization: Bearer $HEADER.$(b64url '{"iss":"playstats","sub":"1","exp":9999999999}').$SIGNATURE")"
check "unsigned alg:none token" 401 "$(code "$API/api/players/me" -H "Authorization: Bearer $(b64url '{"alg":"none","typ":"JWT"}').$(b64url '{"iss":"playstats","sub":"1","exp":9999999999}').")"
check "garbage token" 401 "$(code "$API/api/players/me" -H 'Authorization: Bearer abc.def.ghi')"
check "payload edited to claim the admin role" 401 "$(code "$API/api/admin/overview" -H "Authorization: Bearer $HEADER.$(b64url '{"iss":"playstats","sub":"1","roles":["ADMIN"],"exp":9999999999}').$SIGNATURE")"
check "player token on an admin endpoint" 403 "$(code "$API/api/admin/overview" -H "Authorization: Bearer $TOKEN")"
check "metrics without a token" 401 "$(code "$API/actuator/prometheus")"
check "real token (control)" 200 "$(code "$API/api/players/me" -H "Authorization: Bearer $TOKEN")"

echo "== Faked scores"
# Bodies go into variables first: bash 3.2 (macOS) mangles quoted JSON nested inside "$( )"
score() { # body [noauth] -> status code of a score submission
  if [[ "${2:-}" == noauth ]]; then
    code -X POST "$API/api/games/stack-tower/scores" -H "$J" -d "$1"
  else
    code -X POST "$API/api/games/stack-tower/scores" -H "$J" -H "Authorization: Bearer $TOKEN" -d "$1"
  fi
}
FAKE_SESSION=$(uuidgen | tr 'A-Z' 'a-z')
SESSION=$(uuidgen | tr 'A-Z' 'a-z')
START_EVENT='{"sessionId":"'$SESSION'","type":"start"}'
curl -s -o /dev/null -X POST "$API/api/games/stack-tower/events" -H "$J" -H "Authorization: Bearer $TOKEN" -d "$START_EVENT"
FAKE_SESSION_SCORE='{"score":900,"sessionId":"'$FAKE_SESSION'"}'
CLAIMED_DURATION='{"score":900,"sessionId":"'$SESSION'","durationMs":600000}'
OVER_MAX='{"score":99999,"sessionId":"'$SESSION'"}'
NO_TOKEN='{"score":1,"sessionId":"'$SESSION'"}'
check "score for a made-up session" 422 "$(score "$FAKE_SESSION_SCORE")"
check "instant score claiming a 10-minute game" 422 "$(score "$CLAIMED_DURATION")"
check "score above the game's maximum" 422 "$(score "$OVER_MAX")"
check "score without a token" 401 "$(score "$NO_TOKEN" noauth)"

echo "== Faked puzzle results (Queen Bees: the server owns the boards)"
QB_SESSION=$(uuidgen | tr 'A-Z' 'a-z')
QB_START='{"sessionId":"'$QB_SESSION'","type":"start"}'
curl -s -o /dev/null -X POST "$API/api/games/queen-bees/events" -H "$J" -H "Authorization: Bearer $TOKEN" -d "$QB_START"
QB_BOARDS="$API/api/games/queen-bees/sessions/$QB_SESSION/boards"
QB_SCORE='{"score":3000,"sessionId":"'$QB_SESSION'"}'
QB_GUESS='{"queens":[0,2,4,1,3,5]}'
check "typed-in Queen Bees score" 422 "$(code -X POST "$API/api/games/queen-bees/scores" -H "$J" -H "Authorization: Bearer $TOKEN" -d "$QB_SCORE")"
check "board 2 before board 1 is solved" 409 "$(code -X POST "$QB_BOARDS/2" -H "Authorization: Bearer $TOKEN")"
curl -s -o /dev/null -X POST "$QB_BOARDS/1" -H "Authorization: Bearer $TOKEN"
check "guessed solution, instantly" 422 "$(code -X POST "$QB_BOARDS/1/solution" -H "$J" -H "Authorization: Bearer $TOKEN" -d "$QB_GUESS")"

echo "== Malformed requests"
check "malformed JSON" 400 "$(code -X POST "$API/api/auth/login" -H "$J" -d '{"username":')"
check "text/plain body" 415 "$(code -X POST "$API/api/auth/login" -H 'Content-Type: text/plain' -d 'username=a')"
check "20 KB body" 413 "$(code -X POST "$API/api/auth/login" -H "$J" --data-binary "{\"username\":\"$(head -c 20000 /dev/zero | tr '\0' a)\"}")"
# 404 from the app, or 403 if an edge firewall (e.g. Cloudflare in front of Render) blocks it first
SQL_SLUG=$(code "$API/api/games/x'%20OR%20'1'='1/leaderboard")
[[ "$SQL_SLUG" == 403 ]] && SQL_SLUG=404
check "SQL-like game slug (404, or 403 from edge firewall)" 404 "$SQL_SLUG"
BODY=$(curl -s -X POST "$API/api/auth/login" -H "$J" -d '{"username":')
if [[ "$BODY" == *Exception* || "$BODY" == *jackson* ]]; then check "error bodies hide internals" clean leaky; else check "error bodies hide internals" clean clean; fi

echo "== CORS"
check "preflight from an unknown site" 403 "$(code -X OPTIONS "$API/api/games" -H 'Origin: https://evil.example' -H 'Access-Control-Request-Method: GET')"
check "preflight from $ALLOWED_ORIGIN" 200 "$(code -X OPTIONS "$API/api/games" -H "Origin: $ALLOWED_ORIGIN" -H 'Access-Control-Request-Method: GET')"

echo "== Brute force"
# Limits count per calendar minute: don't let the 11 attempts straddle a minute boundary
SECONDS_LEFT=$((60 - $(date +%S | sed 's/^0//')))
(( SECONDS_LEFT < 15 )) && sleep $((SECONDS_LEFT + 1))
for _ in $(seq 1 10); do code -X POST "$API/api/auth/login" -H "$J" -d '{"username":"x","password":"wrong-password"}' >/dev/null; done
check "11th login attempt in a minute" 429 "$(code -X POST "$API/api/auth/login" -H "$J" -d '{"username":"x","password":"wrong-password"}')"

if [[ "${FLOOD:-0}" == "1" ]]; then
  echo "== Flood (320 requests)"
  RESULTS=$(for _ in $(seq 1 320); do code "$API/api/games"; echo; done | sort | uniq -c | tr -s ' ' | tr '\n' ' ')
  echo "  responses: $RESULTS"
  [[ "$RESULTS" == *429* ]] && check "flood is throttled" yes yes || check "flood is throttled" yes no
fi

echo
[[ $FAILED -eq 0 ]] && echo "All checks passed." || echo "$FAILED check(s) failed."
exit $FAILED

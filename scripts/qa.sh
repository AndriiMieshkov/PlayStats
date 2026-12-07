#!/usr/bin/env bash
# Pre-push QA: runs every automated check in the repo and prints a summary.
#
#   scripts/qa.sh            # everything (backend tests need Docker running)
#   scripts/qa.sh --quick    # skip the slow backend test suite
#
# Exit code = number of failed checks. The manual half of QA (code review, security pass, browser check)
# is a local checklist kept outside the repository.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"

QUICK=0
[[ "${1:-}" == "--quick" ]] && QUICK=1
LOG=$(mktemp)
trap 'rm -f "$LOG"' EXIT
FAILED=()

check() { # name command...
  local name=$1
  shift
  printf '▶ %-46s' "$name"
  if "$@" >"$LOG" 2>&1; then
    echo "✓"
  else
    echo "✗"
    sed 's/^/    /' "$LOG" | tail -25
    FAILED+=("$name")
  fi
}

# ---------- repository hygiene ----------

no_sensitive_files_tracked() {
  local tracked
  tracked=$(git ls-files | grep -E '(^|/)\.env$|^\.neon$|^\.claude/|^CLAUDE(\.local)?\.md$|^docs/private/|\.(mp3|wav|ogg)$' || true)
  [[ -z "$tracked" ]] || { echo "Tracked but must not be: $tracked"; return 1; }
}

no_real_secrets_in_repo() {
  [[ -f .env ]] || return 0
  python3 - <<'PY'
import re, subprocess, sys
secrets = []
for line in open('.env'):
    m = re.match(r'^(JWT_SECRET|POSTGRES_PASSWORD|DATABASE_URL\w*)=(.*)$', line.strip())
    if not m: continue
    value = m.group(2).strip('"')
    pw = re.match(r'.*://[^:]+:([^@]+)@', value)   # password inside a connection string
    for v in ([pw.group(1)] if pw else []) + ([value] if not pw else []):
        if len(v) >= 8 and 'change-me' not in v: secrets.append((m.group(1), v))
files = subprocess.run(['git', 'ls-files'], capture_output=True, text=True).stdout.split()
leaks = [(k, f) for f in files for k, v in secrets if v in open(f, errors='ignore').read()]
for k, f in leaks: print(f"value of {k} found in {f}")
sys.exit(1 if leaks else 0)
PY
}

env_example_covers_config() {
  python3 - <<'PY'
import re, sys
used = set(re.findall(r'\$\{([A-Z_]+)', open('backend/src/main/resources/application.yml').read()))
documented = set(re.findall(r'^#?\s*([A-Z_]+)=', open('.env.example').read(), flags=re.M))
missing = sorted(used - documented)
if missing: print("in application.yml but not in .env.example:", missing)
sys.exit(1 if missing else 0)
PY
}

applied_migrations_unchanged() {
  # Flyway migrations must never be edited once pushed; only new files are allowed
  git rev-parse --verify -q origin/main >/dev/null || return 0
  local changed
  changed=$(git diff --name-status origin/main -- backend/src/main/resources/db/migration | grep -v '^A' || true)
  [[ -z "$changed" ]] || { echo "Edited/removed migrations (add a new V<n> instead): $changed"; return 1; }
}

no_leftovers_in_sources() {
  python3 - <<'PY'
import glob, re, sys
issues = []
for f in glob.glob('backend/src/**/*.java', recursive=True):
    src = open(f).read()
    body = re.sub(r'^import .*;$', '', src, flags=re.M)
    for m in re.finditer(r'^import (?:static )?[\w.]+\.(\w+);$', src, flags=re.M):
        if not re.search(r'\b' + m.group(1) + r'\b', body): issues.append(f"{f}: unused import {m.group(1)}")
    if re.search(r'System\.out|printStackTrace', src): issues.append(f"{f}: System.out/printStackTrace")
# Games have no linter: catch unused named imports in their ES modules
for f in glob.glob('games/**/*.js', recursive=True):
    if '/dist/' in f or '/scripts/' in f: continue
    src = open(f).read()
    names = [n.strip().split(' as ')[-1] for m in re.finditer(r'^import \{([^}]*)\} from', src, flags=re.M) for n in m.group(1).split(',')]
    body = re.sub(r'^import .*?;\n', '', src, flags=re.M | re.S)
    issues += [f"{f}: unused import {n}" for n in names if n and not re.search(r'\b' + re.escape(n) + r'\b', body)]
sources = glob.glob('dashboard/src/**/*.ts*', recursive=True) + [
    f for f in glob.glob('games/**/*.js', recursive=True) if '/dist/' not in f and '/scripts/' not in f]
for f in sources:
    for i, line in enumerate(open(f), 1):
        if re.search(r'console\.log|debugger', line): issues.append(f"{f}:{i}: {line.strip()[:70]}")
for f in sources + glob.glob('backend/src/**/*.java', recursive=True):
    for i, line in enumerate(open(f), 1):
        if re.search(r'\b(TODO|FIXME|XXX)\b', line): issues.append(f"{f}:{i}: {line.strip()[:70]}")
print("\n".join(issues))
sys.exit(1 if issues else 0)
PY
}

configs_valid() {
  for f in .github/workflows/*.yml .github/dependabot.yml render.yaml docker-compose.yml; do
    ruby -ryaml -e "YAML.load_file('$f')" || { echo "invalid YAML: $f"; return 1; }
  done
  for f in scripts/*.sh games/art/*.sh; do bash -n "$f" || return 1; done
  for f in games/vercel.json dashboard/vercel.json games/assets/*.json; do
    python3 -m json.tool "$f" >/dev/null || { echo "invalid JSON: $f"; return 1; }
  done
}

# ---------- apps ----------

backend_check() { (cd backend && ./gradlew check --console=plain -q); }

dashboard_checks() {
  (cd dashboard && { [[ -d node_modules ]] || npm ci --no-audit --no-fund; } \
    && npm run lint && npm test && npm run build)
}

games_checks() {
  (cd games && npm test \
    && PLAYSTATS_API_URL=https://qa.example npm run build && rm -rf dist)
}

check "No sensitive files tracked" no_sensitive_files_tracked
check "No real secrets in tracked files" no_real_secrets_in_repo
check ".env.example lists every setting" env_example_covers_config
check "Applied migrations unchanged" applied_migrations_unchanged
check "No unused imports / debug output / TODOs" no_leftovers_in_sources
check "YAML, JSON and shell scripts valid" configs_valid
check "Games: tests + production build" games_checks
check "Dashboard: lint + tests + build" dashboard_checks
if [[ $QUICK == 1 ]]; then
  echo "▶ Backend: tests + coverage gate                skipped (--quick)"
else
  check "Backend: tests + coverage gate (Docker)" backend_check
fi

echo
if [[ ${#FAILED[@]} -eq 0 ]]; then
  echo "QA passed."
else
  echo "QA failed: ${FAILED[*]}"
fi
exit ${#FAILED[@]}

#!/bin/sh
# Exercise the published command in a disposable downstream clone.
set -eu
cd "$(dirname "$0")/.."
[ -f src/lab.blood ] || { echo "The demo has already been removed."; exit 0; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git clone --quiet --no-local --depth 1 . "$tmp/my server"
cd "$tmp/my server"

scripts/strip-demo > "$tmp/preview"
grep -q 'draw_sample' "$tmp/preview"
test -z "$(git status --porcelain)"
printf '\n// user change\n' >> src/lab.blood
if scripts/strip-demo --apply; then exit 1; fi
git add src/lab.blood
if scripts/strip-demo --apply; then exit 1; fi
grep -q 'user change' src/lab.blood
test -f skills/draw-blood/SKILL.md
git restore --staged --worktree src/lab.blood

scripts/strip-demo --apply > "$tmp/result"
grep -q 'create-mcp-tool' "$tmp/result"
grep -q 'add-widget' "$tmp/result"
test -f .agents/skills/create-mcp-tool/SKILL.md
test -f .agents/skills/add-widget/SKILL.md
test ! -f src/lab.blood
test ! -f skills/draw-blood/SKILL.md
test ! -f docs/images/blood-lab.jpg
test -f skills/monitor-pulse/SKILL.md
grep -q 'server.pulse' skills/monitor-pulse/SKILL.md
grep -q 'check_pulse' README.md
grep -q 'monitor-pulse' README.md
grep -q 'server.pulse' docs/REFERENCE.md
grep -q '"my-server":' docs/REFERENCE.md
grep -q 'src/tools.blood' docs/DEVELOPMENT.md
grep -q 'opencode mcp add my-server ' README.md
grep -q '"my-server": { "url":' README.md
if git grep -nE 'draw_sample|inspect_sample|draw-blood|lab\.sample_ready|Blood Lab|blood-lab|lab\.pulse' -- src tests skills widgets README.md AGENTS.md docs .agents; then exit 1; fi
git diff --check
git diff --binary > "$tmp/once"
scripts/strip-demo --apply
git diff --binary > "$tmp/twice"
cmp "$tmp/once" "$tmp/twice"
blood pkg fetch
blood check
blood lint
blood test
blood build -o server
(cd tests && blood check && blood lint && BLOOD_NO_VERDICT_CACHE=1 blood test)
npm --prefix widgets ci --ignore-scripts
npm --prefix widgets run check
npm --prefix widgets test

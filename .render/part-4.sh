git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD && cp -r node_modules /tmp/main/
node designs/_shared/dev/samepixels.mjs /tmp/main --designs ledger --out .render/out/diff; s=$?; rm -f .render/out/diff/*ref2*; exit $s

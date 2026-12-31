git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD && cp -r node_modules /tmp/main/ ; time node designs/_shared/dev/samepixels.mjs /tmp/main --designs glass,bento --out /tmp/diff
s=$?; mkdir -p .render/out/diff; ls -la /tmp/diff | head -40; for f in $(ls /tmp/diff | grep -v ref2 | head -6); do cp /tmp/diff/$f .render/out/diff/; done; exit $s

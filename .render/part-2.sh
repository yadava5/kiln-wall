git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD && cp -r node_modules /tmp/main/
git -C /tmp/main log --oneline -1; node designs/_shared/dev/samepixels.mjs /tmp/main --designs ledger,glass | grep -v "^same"; exit 0

git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD && cp -r node_modules /tmp/main/
node designs/_shared/dev/samepixels.mjs /tmp/main --designs glass --cases "weather snow,line 40,weather rain" --out /tmp/diff
node designs/_shared/dev/samepixels.mjs /tmp/main --designs bento --cases "line 1,line 40,weather clear,weather rain,no weather" --out /tmp/diff
s=$?; mkdir -p .render/out/diff; for f in $(ls /tmp/diff | grep -v here | head -4); do cp /tmp/diff/$f .render/out/diff/; done; exit 0

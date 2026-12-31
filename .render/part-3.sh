git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD && cp -r node_modules /tmp/main/
node designs/_shared/dev/samepixels.mjs /tmp/main --designs bento | grep -v "^same"
sed -i 's/repeat(12, minmax(0, 1fr)); grid-template-rows/repeat(12, minmax(0, 1fr)); padding-left: 1px; grid-template-rows/' designs/bento/index.html; git diff --stat -- designs/bento
echo "control: a page moved by a pixel"; node designs/_shared/dev/samepixels.mjs /tmp/main --designs bento --cases "line 1" | tail -3; exit 0

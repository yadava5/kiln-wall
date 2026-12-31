git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD && cp -r node_modules /tmp/main/
cp .render/files/px.mjs demo/_px.mjs; node demo/_px.mjs /tmp/main main; node demo/_px.mjs $PWD branch
cd /tmp/main; timeout 200 node designs/_shared/dev-audit.mjs designs/glass /tmp/au --seconds 20 --period 100 2>&1 | grep -A3 ERRORS

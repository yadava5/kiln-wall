git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD && cp -r node_modules /tmp/main/
for d in ledger glass bento; do (cd /tmp/main; echo "MAIN $d"; node designs/_shared/dev/geomcheck.mjs designs/$d | cut -c1-300 | head -5; node designs/_shared/dev-audit.mjs designs/$d /tmp/a --seconds 10 --no-home | sed -n 2,30p); done

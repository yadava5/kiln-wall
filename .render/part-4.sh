for d in bento; do for s in 1512x982@2 2560x1440 1920x1080; do echo "== $d $s"; timeout 200 node designs/_shared/dev-audit.mjs designs/$d /tmp/au --seconds 20 --period 100 --size $s 2>&1 | cut -c1-200 | tail -24; done; done
for s in 1512x982@2 2560x1440 1920x1080; do npm run -s errcount -- --size $s | tail -12; done

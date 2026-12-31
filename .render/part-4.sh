for d in ledger glass bento; do for s in 1512x982@2 2560x1440 1920x1080; do echo "== $d $s"; node designs/_shared/dev/geomcheck.mjs designs/$d --size $s | tail -3; done; done
for d in ledger glass bento; do echo "== $d"; timeout 200 node designs/_shared/dev-audit.mjs designs/$d /tmp/au --seconds 20 --period 100 --size 1920x1080 2>&1 | grep -A3 "MOVED\|RESIZED\|frames"; done
echo "control: a sessions table that forgets to start again"; sed -i 's/    ran.clear();//' designs/bento/bento.js; node tests/resize_test.mjs --only bento | grep -c FAIL; exit 0

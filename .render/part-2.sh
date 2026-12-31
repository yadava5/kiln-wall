node tests/resize_test.mjs --only glass --out /tmp/rs; mkdir -p .render/out/rs; ls /tmp/rs | head -4 | while read f; do cp /tmp/rs/$f .render/out/rs/; done
for s in 1512x982@2 2560x1440 1920x1080; do echo "== $s"; node designs/_shared/dev/geomcheck.mjs designs/glass --size $s 2>&1 | tail -12; done
for s in 2560x1440 1920x1080; do echo "== $s"; timeout 200 node designs/_shared/dev-audit.mjs designs/glass /tmp/au --seconds 20 --period 100 --size $s 2>&1 | cut -c1-240 | tail -20; done

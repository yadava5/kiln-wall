node tests/week_curve_test.mjs --only glass --size 2560x1440 | grep -v "^ok"; node tests/week_curve_test.mjs --only glass | grep -v "^ok"
node tests/resize_test.mjs --only glass --out /tmp/rs; mkdir -p .render/out/rs; ls /tmp/rs | head -4 | while read f; do cp /tmp/rs/$f .render/out/rs/; done
for s in 1512x982@2 2560x1440 1920x1080; do echo "== $s"; node designs/_shared/dev/geomcheck.mjs glass --size $s 2>&1 | tail -12; done

node tests/resize_test.mjs --only glass,ledger --out /tmp/rs; mkdir -p .render/out/rs; ls /tmp/rs | head -4 | while read f; do cp /tmp/rs/$f .render/out/rs/; done
for s in 1512x982@2 2560x1440 1920x1080; do echo "== $s"; node designs/_shared/dev/geomcheck.mjs designs/glass --size $s 2>&1 | tail -12; done

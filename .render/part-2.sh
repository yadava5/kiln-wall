node tests/resize_test.mjs --only glass,bento --out /tmp/rs; mkdir -p .render/out/rs; ls /tmp/rs | head -4 | while read f; do cp /tmp/rs/$f .render/out/rs/; done
for s in 2560x1440 1512x982@2; do node tests/week_curve_test.mjs --size $s | grep -v "^ok"; done

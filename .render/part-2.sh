node tests/resize_test.mjs --out /tmp/rs; mkdir -p .render/out/rs; ls /tmp/rs | head -4 | while read f; do cp /tmp/rs/$f .render/out/rs/; done

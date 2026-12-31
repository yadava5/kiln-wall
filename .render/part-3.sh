time node tests/week_curve_test.mjs --size 2560x1440 | tail -1; node tests/week_curve_test.mjs | tail -1
for s in 1512x982@2 2560x1440 1920x1080 3440x1440 3840x2160; do npm run -s errcount -- --size $s | grep -v "page errors 0" ; echo "$s done"; done
for s in 1512x982@2 2560x1440 1920x1080; do node designs/_shared/dev/geomcheck.mjs designs/glass --size $s | tail -2; done

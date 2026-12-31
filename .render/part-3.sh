D=designs/_shared/dev; s=0
for z in 1512x982 2560x1440 1920x1080; do node $D/geomcheck.mjs designs/ledger --size $z || s=1; done
for z in 2560x1440 1920x1080; do timeout 100 node designs/_shared/dev-audit.mjs designs/ledger /tmp/a --seconds 20 --size $z --no-home || s=1; done
node tests/week_curve_test.mjs --only ledger || s=1; node tests/week_curve_test.mjs --only ledger --size 2560x1440 || s=1
exit $s

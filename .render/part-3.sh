D=designs/_shared/dev; s=0
for z in 1512x982 2560x1440 1920x1080; do node $D/geomcheck.mjs designs/ledger --size $z || s=1; done
for z in 2560x1440 1920x1080; do timeout 100 node designs/_shared/dev-audit.mjs designs/ledger /tmp/a --seconds 20 --size $z --no-home | sed -n 2,40p; done
node demo/errcount-all.mjs --size 2560x1440 || s=1; node demo/errcount-all.mjs || s=1
# negative control: a tile that moves must fail
sed 's/#secMix{grid-area/#secNews:has(.alert){height:3rem} #secMix{grid-area/' designs/ledger/monitor.css > /tmp/m.css; cp /tmp/m.css designs/ledger/monitor.css; sed -i 's/height:calc(var(--slotsM) \* var(--rhM))/height:auto;padding-top:calc(attr(x) * 1px)/' designs/ledger/monitor.css
exit $s

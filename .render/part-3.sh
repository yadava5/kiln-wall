D=designs/_shared/dev; s=0
for z in 1512x982 2560x1440 1920x1080; do node $D/geomcheck.mjs designs/ledger --size $z || s=1; done
echo "CONTROL: must fail"; sed -i 's/height:calc(var(--slotsM) \* var(--rhM))/height:auto/; s/.tbl .row{height:var(--rhM);border:0}/.tbl .row{height:var(--rhM);border:0;position:relative}/' designs/ledger/monitor.css
node $D/geomcheck.mjs designs/ledger --size 2560x1440 | cut -c1-200 | head -4
exit $s

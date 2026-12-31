git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD && cp -r node_modules /tmp/main/
S="node designs/_shared/dev/samepixels.mjs /tmp/main --designs ledger --cases"
$S "line 1,no weather" | head -3
cp designs/ledger/ledger.js /tmp/l.js
echo "A: no extra cells"; sed -i 's/el.append(name, md, sp, st, fo, ctx.el, out.el, o15.el, ag.el, nt);/el.append(name, st, ctx.el, out.el, o15.el, ag.el);/; s/ctx.el.insertBefore(cb, ctx.el.firstChild);//' designs/ledger/ledger.js; $S "line 1" | head -1
cp /tmp/l.js designs/ledger/ledger.js
echo "B: main ledger.js"; cp /tmp/main/designs/ledger/ledger.js designs/ledger/ledger.js; $S "line 1" | head -1; cp /tmp/l.js designs/ledger/ledger.js
echo "C: extra cells after"; sed -i 's/el.append(name, md, sp, st, fo, ctx.el, out.el, o15.el, ag.el, nt);/el.append(name, st, ctx.el, out.el, o15.el, ag.el, md, sp, fo, nt);/' designs/ledger/ledger.js; $S "line 1" | head -1; cp /tmp/l.js designs/ledger/ledger.js
echo "D: no monitor link"; sed -i '/monitor.css/d' designs/ledger/index.html;  $S "line 1" | head -1
echo "E: desk before weather"; python3 - <<'P'
p='designs/ledger/index.html'; s=open(p).read()
a=s.index('  <aside'); b=s.index('</aside>\n')+9; w=s[a:b]; s=s[:a]+s[b:]; i=s.index('  <section class="sec" style="grid-column:6/13'); s=s[:i]+w+s[i:]; open(p,'w').write(s)
P
$S "line 1" | head -1

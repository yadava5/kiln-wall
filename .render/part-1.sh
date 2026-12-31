git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD && cp -r node_modules /tmp/main/
cp /tmp/main/designs/ledger/ledger.js designs/ledger/ledger.js; cp designs/ledger/index.html /tmp/h.html
cat > /tmp/v.py <<'P'
import sys,re
p='designs/ledger/index.html'; s=open('/tmp/h.html').read(); m=open('/tmp/main/designs/ledger/index.html').read(); v=sys.argv[1]
def body(x): return x[x.index('<body>'):]
def head(x): return x[:x.index('<body>')]
if v=='headmain': s=head(m)+body(s)
if v=='bodymain': s=head(s)+body(m)
if v=='nomoth': s=re.sub(r'<span class="mo[^>]*>[^<]*</span>(?=<span)','',s)
if v=='nonews': s=re.sub(r'  <section class="sec mo" id="secNews">.*?</section>\n','',s,flags=re.S)
if v=='notop': s=re.sub(r'    <div class="mo top5".*?</div></div>\n','',s); s=s.replace('<div class="mo" id="figures"><div class="h3">The fortnight in figures</div></div>','')
if v=='noclose': s=re.sub(r'    <span class="mo"><b>.*?\n','',s)
if v=='nowrap': s=s.replace('<div class="fa">','').replace('<div class="tb"></div></div></div>\n      <div class="fb">','<div class="tb"></div></div>\n      ').replace('<div class="ma">','').replace('<svg id="cores"></svg></div></div>','<svg id="cores"></svg></div>').replace('figures</div></div></div></div>','figures</div></div></div>')
if v=='nolink': s=re.sub(r'<link rel="stylesheet"[^>]*>\n','',s)
if v=='noorder': s=re.sub(r'#lead\{order:1\}.*\n','',s)
if v=='nocols': s=re.sub(r';--(slots|rh|cols)M:[^;"]*','',s)
open(p,'w').write(s)
P
for v in none headmain bodymain nomoth nonews notop noclose nowrap nolink noorder nocols; do python3 /tmp/v.py $v; echo "$v: $(node designs/_shared/dev/samepixels.mjs /tmp/main --designs ledger --cases 'line 1' | head -1)"; done

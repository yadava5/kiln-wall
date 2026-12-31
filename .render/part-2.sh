cat > /tmp/p.mjs <<'P'
P
cat > demo/_p.mjs <<'P'
import { chromium } from "playwright-core"; import { fixture } from "../designs/_shared/dev/fixture-lines.mjs"; import { freeze, open } from "../designs/_shared/dev/frozen.mjs"; import { execSync } from "node:child_process";
const exe=execSync("ls -d $HOME/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux*/chrome-headless-shell | tail -1").toString().trim();
const b=await chromium.launch({executablePath:exe,args:["--allow-file-access-from-files"]});
const get=async(root)=>{const c=await b.newContext({viewport:{width:1512,height:982},deviceScaleFactor:2});await freeze(c);const p=await open(c,root,"ledger","appearance=light",fixture().slice(0,1));
 return p.evaluate(()=>{const o={};const add=(k,e)=>{if(!e)return;const r=e.getBoundingClientRect();o[k]=[r.x,r.y,r.width,r.height].join(" ")};
 document.querySelectorAll("[id]").forEach(e=>add("#"+e.id,e));document.querySelectorAll("#sessT .row").forEach((e,i)=>{add("row"+i,e);add("dot"+i,e.querySelector(".dot"));add("nm"+i,e.firstChild);o["tf"+i]=e.style.transform});return o})};
const a=await get("/tmp/main"),h=await get(".");for(const k of new Set([...Object.keys(a),...Object.keys(h)]))if(a[k]!==h[k]&&k in a)console.log(k,"|",a[k],"|",h[k]);
for(const k of ["dot0","dot1","dot2","row2","tf2"])console.log(k,a[k],h[k]);await b.close();
P
git fetch -q --depth 1 origin main && git worktree add -q /tmp/main FETCH_HEAD; node demo/_p.mjs

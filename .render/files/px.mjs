// what a page's pictures weigh: canvas backing pixels, <img> pixels, elements promoted by CSS
import { chromium } from "playwright-core"; import { readFileSync } from "node:fs"; import { execSync } from "node:child_process";
const [root,label]=process.argv.slice(2);
const text = readFileSync(root+"/designs/_shared/fixture.js", "utf8");
const raw = JSON.parse(text.slice(text.indexOf("{", text.indexOf("KILN_FIXTURE")), text.lastIndexOf("}") + 1)).lines;
const exe = execSync("ls -d $HOME/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux*/chrome-headless-shell | tail -1").toString().trim();
const b = await chromium.launch({ executablePath: exe, args: ["--allow-file-access-from-files"] });
for (const design of ["ledger","glass","bento"]) for (const wx of ["partly","rain","snow","storm"]) for (const [w,h,d] of [[1512,982,2],[2560,1440,1]]) {
  if (design==="ledger"&&wx!=="partly") continue;
  const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:d}); const p=await ctx.newPage();
  await p.goto(`file://${root}/designs/${design}/index.html?weather=${wx}&day=0`); await p.waitForFunction(()=>window.kiln&&window.kiln.update);
  await p.evaluate((ls)=>{for(const l of ls)window.kiln.update(l)},raw.slice(0,12).map(l=>JSON.stringify(l))); await p.waitForTimeout(1200);
  const cdp=await ctx.newCDPSession(p); let layers=[]; await cdp.send("DOM.enable"); cdp.on("LayerTree.layerTreeDidChange",(e)=>{if(e.layers)layers=e.layers}); await cdp.send("LayerTree.enable"); await p.waitForTimeout(700);
  const r=await p.evaluate(()=>{const c=[...document.querySelectorAll("canvas")];return {canvases:c.length,canvasMP:+(c.reduce((a,e)=>a+e.width*e.height,0)/1e6).toFixed(2),imgMP:+([...document.querySelectorAll("img")].reduce((a,e)=>a+e.naturalWidth*e.naturalHeight,0)/1e6).toFixed(2)}});
  const A=w*h, draws=layers.filter(l=>l.drawsContent); 
  console.log(label.padEnd(7),design.padEnd(6),wx.padEnd(7),`${w}x${h}@${d}`,JSON.stringify(r),`layers drawing ${draws.length}, of the page's size or more ${draws.filter(l=>l.width*l.height>=A*0.8).length}, summed ${(draws.reduce((a,l)=>a+l.width*l.height,0)/A).toFixed(2)} pages = ${(draws.reduce((a,l)=>a+l.width*l.height,0)*d*d/1e6).toFixed(1)} MP`);
  await ctx.close();
}
await b.close();

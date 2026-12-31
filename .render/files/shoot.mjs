// shoot.mjs <spec.json>: pictures of the wall from the synthetic fixture, many at once and quickly.
// spec: { base?: "main tree dir", shots: [{ id, design, query?, w, h, dpr?, lines?, mutate?, before?, after?, wait?, png? }] }
//   lines   how many fixture lines to feed (default 130); they go in at once, as errcount does, not in real time
//   mutate  a JS expression over `l` (the filled-forward line, an object) and `i`; its value is ignored
//   before  JS run in the page before the first line;  after: JS (async allowed) run after the last line, its value is logged
//   root    another checkout of the repository to render from (default: this one)
// Writes .render/out/<id>.jpg (quality 90; .png too with png: true), and prints id, errors, sha256 of the PNG's pixels file.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, join, dirname } from "node:path";
import { execSync } from "node:child_process";
import { chromium } from "playwright-core";
const spec = JSON.parse(readFileSync(process.argv[2], "utf8")); const ROOT = process.cwd(), OUT = join(ROOT, ".render/out");
const text = readFileSync(join(ROOT, "designs/_shared/fixture.js"), "utf8");
const raw = JSON.parse(text.slice(text.indexOf("{", text.indexOf("KILN_FIXTURE")), text.lastIndexOf("}") + 1)).lines;
const last = {}, lastC = {};
const lines = raw.map((l) => { const x = structuredClone(l);
  for (const k of ["analytics", "github", "hist", "weather"]) { if (k in x) last[k] = x[k]; else if (k in last) x[k] = last[k]; }
  for (const k of ["events", "limits", "tokens"]) { if (k in x.claude) lastC[k] = x.claude[k]; else if (k in lastC) x.claude[k] = lastC[k]; }
  return x; });
const exe = execSync("ls -d $HOME/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux*/chrome-headless-shell | tail -1").toString().trim();
const b = await chromium.launch({ executablePath: exe, args: ["--allow-file-access-from-files", "--hide-scrollbars"] });
const queue = [...spec.shots]; let bad = 0;
async function worker() {
  for (let s; (s = queue.shift());) {
    const ctx = await b.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.dpr || 1 }); const p = await ctx.newPage(); const errs = [];
    p.on("pageerror", (e) => errs.push(String(e).slice(0, 300))); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 300)); });
    try {
      await p.goto(`file://${join(resolve(s.root || ROOT), "designs", s.design, "index.html")}${s.query ? "?" + s.query : ""}`);
      await p.waitForFunction(() => window.kiln && window.kiln.update, null, { timeout: 15000 });
      if (s.before) await p.evaluate(s.before);
      const mut = s.mutate ? new Function("l", "i", s.mutate) : null;
      const part = structuredClone(lines.slice(0, s.lines || 130)); if (mut) part.forEach((l, i) => mut(l, i));
      await p.evaluate((ls) => { for (const l of ls) window.kiln.update(l); }, part.map((l) => JSON.stringify(l)));
      await p.waitForTimeout(s.wait || 1500);
      let said = ""; if (s.after) said = JSON.stringify(await p.evaluate(s.after));
      const png = await p.screenshot({ type: "png" }); mkdirSync(dirname(join(OUT, s.id)), { recursive: true });
      if (s.png) writeFileSync(join(OUT, s.id + ".png"), png);
      if (!s.quiet) writeFileSync(join(OUT, s.id + ".jpg"), await p.screenshot({ type: "jpeg", quality: 90 }));
      console.log(`${s.id}  errors ${errs.length}${errs[0] ? " " + errs[0] : ""}  ${createHash("sha256").update(png).digest("hex").slice(0, 16)} ${said || ""}`);
    } catch (e) { errs.push(String(e)); console.log(`${s.id}  FAILED ${String(e).slice(0, 400)}`); }
    bad += errs.length ? 1 : 0; await ctx.close();
  }
}
await Promise.all(Array.from({ length: spec.workers || 4 }, worker)); await b.close(); process.exitCode = bad ? 1 : 0;

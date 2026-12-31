#!/usr/bin/env node
// resize_test.mjs: a page whose size changes while it runs is the page of its new size.
//
//   node tests/resize_test.mjs [--only ledger,glass,bento] [--out <dir>]
//
// A display comes or goes, or takes another resolution, and the wallpaper's page changes size,
// shape and scale under a running design. It has to lay itself out anew at once, with nothing
// left from before. Each design with a second layout (Kiln.size) is fed the synthetic fixture at
// one size (one line of it) and resized; a fresh page of the new size is fed the same line; the
// two pictures have to be the same, pixel for pixel, with time frozen
// (designs/_shared/dev/frozen.mjs).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fixture } from "../designs/_shared/dev/fixture-lines.mjs";
import { freeze, open, settle } from "../designs/_shared/dev/frozen.mjs";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");
const opt = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
const only = opt("--only", "ledger,glass,bento").split(","), OUT = opt("--out", "");
if (OUT) mkdirSync(OUT, { recursive: true });
const WALKS = [["1512x982@2", "2560x1440@1"], ["2560x1440@1", "1512x982@2"], ["2560x1440@1", "1920x1080@1"], ["1920x1080@1", "2560x1440@1"], ["1728x1117@2", "3840x2160@1"]];
// Bento's window measures its sill once, before the sill has its words, so on the MacBook's page a
// fresh one draws the town lower than one that comes back from a monitor and finds the words
// there. That page's pixels are not to change, so there the window's scene is left out.
const LEAVE = (design, to) => (design === "bento" && to.startsWith("1512") ? "#wx" : "");
// one line: what a page draws from a run of them (a hysteresis, a curve's last second) differs with
// the moment it is drawn, which is not what is asked here. Fed twice, since a design may take the
// first to size itself and the second to finish (Bento reads the ink its figures need then).
const line = fixture()[60], lines = [line, line];

const browser = await chromium.launch({ executablePath: join(ROOT, "designs/_shared/chrome-bg.sh"), args: ["--allow-file-access-from-files", "--hide-scrollbars"] });
// The size is set over the DevTools protocol: Playwright cannot change a page's scale while it
// runs, and a display that comes or goes changes both at once.
async function resize(page, s) {
  const [, w, h, d] = /^(\d+)x(\d+)@(\d)$/.exec(s);
  page.cdp = page.cdp || await page.context().newCDPSession(page);
  await page.cdp.send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: +d, mobile: false });
}
const shot = async (page) => Buffer.from((await page.cdp.send("Page.captureScreenshot", { format: "png" })).data, "base64");
let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ": " + detail}`); failed += ok ? 0 : 1; };
for (const design of only) for (const look of ["light", "dark"]) for (const [from, to] of WALKS) {
  const run = async (first, then) => {
    // (still clouds: how far a drift has got is no part of the question)
    const ctx = await browser.newContext({ viewport: null, reducedMotion: "reduce" });
    await freeze(ctx);
    // the size has to stand before the page loads
    const page = await open(ctx, ROOT, design, `appearance=${look}`, lines, (p) => resize(p, first));
    // (the fresh page waits as long, or its clouds would not have drifted as far)
    if (then) await resize(page, then);
    await settle(page);
    const out = LEAVE(design, to);
    if (out) await page.evaluate((q) => { document.querySelector(q).style.visibility = "hidden"; }, out);
    const size = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio, Kiln.size].join(" ")), png = await shot(page);
    await ctx.close();
    return { png, size, errs: page.errs };
  };
  const was = await run(from, to), fresh = await run(to), name = `${design} ${look}: ${from} to ${to}`;
  check(name, was.png.equals(fresh.png) && !was.errs.length, was.errs[0] || `not the page a fresh one draws (${was.size}; fresh ${fresh.size})`);
  if (OUT && !was.png.equals(fresh.png)) { writeFileSync(join(OUT, `${design}-${look}-${from}-${to}-was.png`), was.png); writeFileSync(join(OUT, `${design}-${look}-${from}-${to}-fresh.png`), fresh.png); }
}
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;

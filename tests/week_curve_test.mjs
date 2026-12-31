#!/usr/bin/env node
// week_curve_test.mjs: the weekly limit's curve as each design really draws it, in headless Chromium.
//
//   node tests/week_curve_test.mjs [--designs <dir>] [--shots <dir>] [--only bento,glass]
//                                   [--size 1512x982@2]
//
// Feeds each design one line of the synthetic fixture with its claude.limits replaced by a made-up
// week, five days in, and reads the drawn path back:
//   week    readings from the reset to now, with idle nights and one eight-hour stretch where
//           usage rose 16 points with no reading. The whole week must be there (not only the last
//           24 h), as steps with no invented slope, and the unread rise must be drawn apart.
//   reset   the same week with a usage reset 20 h ago (resets_at does not change). The curve must
//           hold to it and start again from 0, with no line down.
// --size runs it on another page, 2560x1440 for the monitor layouts (there the ledger and glass draw the
// whole week too, not the last 24 h).
// --shots writes a picture of every design in both cases. --designs tests another designs folder
// (an older checkout, to see it fail). playwright-core: $PLAYWRIGHT_CORE or the repo's.
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sizeArg } from "../designs/_shared/dev/size.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");
const opt = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
const DESIGNS = resolve(opt("--designs", join(ROOT, "designs"))), SHOTS = opt("--shots", ""), only = opt("--only", "");
const size = sizeArg(process.argv, "1512x982@2"), MONITOR = size.width >= 1800 && size.width / size.height >= 1.6;   // Kiln.size
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

// ---------- the made-up week ----------
const H = 3600, DAY = 86400, DROP = 5;
const text = readFileSync(join(ROOT, "designs/_shared/fixture.js"), "utf8");
const line = JSON.parse(text.slice(text.indexOf("{", text.indexOf("KILN_FIXTURE")), text.lastIndexOf("}") + 1)).lines[0];
const NOW = line.t, START = NOW - 5 * DAY, RESET = START + 7 * DAY;
const GAP = [START + 48 * H, START + 56 * H], USED_RESET = NOW - 20 * H;

function limits(reset) {
  const pts = [[Math.round(START - 1800), 88, "prev"], [START + 300, 0]];
  let pct = 0, tag = null;
  for (let t = START + 600; t < NOW - 300; t += 1200) {
    const hour = ((t - START) / H) % 24;
    if (hour > 16 || (t > GAP[0] && t < GAP[1])) continue;             // asleep; nobody read it
    if (reset && t >= USED_RESET && !tag) { tag = "reset"; pct = 1; pts.push([t, pct, tag]); continue; }
    if (!reset && t >= GAP[1] && !tag) { tag = "gap"; pct += 16; }
    else if (Math.floor(t / 1200) % 3 === 0) pct += 1;
    pts.push([t, pct]);
  }
  const at = (t) => { let p = null; for (const q of pts) if (q[0] <= t) p = q[1]; return p; };
  const history = [];
  for (let t = NOW - DAY + 900; t <= NOW + 1; t += 900) history.push([Math.round(t), null, t < START ? 88 : at(t)]);
  return {
    five_hour: { pct: 0, resets_at: null, stale: true }, read_at: Math.round(NOW - 5), history, week_points: pts,
    seven_day: { pct, resets_at: RESET, stale: false, pace: 100, burn_per_h: 1, projected: Math.min(99, pct + 20), runout_at: null },
  };
}

// ---------- what each design draws ----------
const WEEK = {
  bento: '#wk-svg path[stroke="url(#g-burn)"]',
  flightdeck: 'path[data-r="tr"]',
  missionmap: '#WKc path[stroke-width="1.5"][stroke-linejoin="round"]',
  patchbay: '#wkChart path[stroke-width="1.5"][stroke-linejoin="round"]',
};
const DAY24 = { glass: 'svg[data-r="hist"] path.s-claude', ledger: '#limitChart path[stroke="var(--claret)"]' };
if (MONITOR) {
  delete DAY24.ledger; WEEK.ledger = "#limitChart path.used";
  delete DAY24.glass; WEEK.glass = 'svg[data-r="hist"] path.used';
}

// an SVG path (M L H V C, absolute) as subpaths of [x, y]; a curve counts as its end point
function subpaths(d) {
  const out = [];
  let x = 0, y = 0;
  for (const [, c, a] of d.matchAll(/([MLHVC])([^MLHVC]*)/g)) {
    const n = (a.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
    if (c === "H" || c === "V") { for (const v of n) { if (c === "H") x = v; else y = v; out.at(-1).push([x, y]); } continue; }
    const k = c === "C" ? 6 : 2;
    for (let i = 0; i < n.length; i += k) {
      [x, y] = [n[i + k - 2], n[i + k - 1]];
      if (c === "M" && !i) out.push([]);
      out.at(-1).push([x, y]);
    }
  }
  return out;
}
const segments = (subs) => subs.flatMap((s) => s.slice(1).map((p, i) => [s[i], p]));

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ": " + detail}`); failed += ok ? 0 : 1; };
const browser = await chromium.launch({ executablePath: join(ROOT, "designs/_shared/chrome-bg.sh"), args: ["--allow-file-access-from-files"] });
try {
  for (const design of [...Object.keys(WEEK), ...Object.keys(DAY24)]) {
    if (only && !only.split(",").includes(design)) continue;
    for (const kind of ["week", "reset"]) {
      const page = await (await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.dpr })).newPage();
      const errs = [];
      page.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
      page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 160)); });
      await page.goto(`file://${join(DESIGNS, design, "index.html")}?appearance=dark`);
      await page.waitForFunction(() => window.kiln && window.kiln.update, null, { timeout: 20000 });
      const L = limits(kind === "reset"), s = structuredClone(line);
      s.claude.limits = L;
      await page.evaluate((x) => window.kiln.update(x), JSON.stringify(s));
      await page.waitForTimeout(700);
      s.t += 0.5;                                    // a second line: the ledger sizes itself first
      await page.evaluate((x) => window.kiln.update(x), JSON.stringify(s));
      await page.waitForTimeout(1500);
      const sel = WEEK[design] || DAY24[design];
      if (SHOTS) {
        await page.screenshot({ path: join(SHOTS, `${design}-${kind}.png`) });
        const b = await page.locator(sel).first().boundingBox();     // and the chart alone
        if (b) await page.screenshot({ path: join(SHOTS, `${design}-${kind}-chart.png`), clip: { x: b.x - 50, y: b.y - 40, width: b.width * 1.45 + 100, height: b.height + 80 } });
      }
      const ds = await page.evaluate((q) => [...document.querySelectorAll(q)].map((e) => e.getAttribute("d")), sel);
      const subs = ds.flatMap((d) => subpaths(d || "")), xs = subs.flat().map((p) => p[0]), ys = subs.flat().map((p) => p[1]);
      const name = `${design} ${kind}`;
      check(`${name}: drawn, no page errors`, subs.length && !errs.length, errs[0] || "no path");
      if (!subs.length) continue;
      const x0 = Math.min(...xs), w = Math.max(...xs) - x0, floor = Math.max(...ys);
      const segs = segments(subs), pctOf = (dy, all) => (dy / (floor - Math.min(...ys))) * Math.max(...all);
      const falls = segs.filter(([a, b]) => pctOf(b[1] - a[1], L.week_points.filter((p) => p[2] !== "prev").map((p) => p[1])) >= DROP);
      check(`${name}: nothing drawn downwards`, !falls.length, `${falls.length} falling segment(s), first ${JSON.stringify(falls[0])}`);
      if (WEEK[design]) {
        // the longest quiet stretch is a night and the unread 8 h after it: 16 h of 120
        const flat = Math.max(...segs.filter(([a, b]) => a[1] === b[1]).map(([a, b]) => b[0] - a[0])) / w;
        check(`${name}: the whole week is drawn`, flat < 0.2, `one straight line covers ${Math.round(flat * 100)}% of the week so far`);
        const slopes = segs.filter(([a, b]) => Math.abs(a[0] - b[0]) > 0.11 && Math.abs(a[1] - b[1]) > 0.11);
        check(`${name}: steps, no invented slope`, !slopes.length, `${slopes.length} sloped segments`);
        if (kind === "week") {
          const gx = [x0 + (w * (GAP[0] + 0.5 * H - START)) / (NOW - START), x0 + (w * (GAP[1] - 0.5 * H - START)) / (NOW - START)];
          const over = segs.some(([a, b]) => a[0] < gx[0] && b[0] > gx[1]);
          check(`${name}: the unread rise is not in the solid line`, !over, "the solid line crosses it");
        }
      }
      if (design === "glass") {
        const cap = await page.evaluate(() => document.querySelector('[data-r="cap"]').textContent);
        check(`${name}: days and hours only in the ring's caption`, /^used, \d+\sd(\s\d+\sh)?\sin$/.test(cap), `"${cap}"`);
      }
      if (design === "bento") {
        // the pace label sits on the reset label's row when the week is heading for 100% or more
        for (const [projected, runout_at] of [[118, RESET - 20 * H], [260, NOW + 10 * H], [99, null], [90, null], [40, null], [null, null]]) {
          Object.assign(s.claude.limits.seven_day, { projected, runout_at });
          s.t += 1;
          await page.evaluate((x) => window.kiln.update(x), JSON.stringify(s));
          await page.waitForTimeout(150);
          const hit = await page.evaluate(() => {
            const shown = [...document.querySelectorAll("#wk-svg text")].filter((e) => e.textContent && getComputedStyle(e).display !== "none" && e.getAttribute("opacity") !== "0");
            const b = shown.map((e) => [e.textContent, e.getBoundingClientRect()]);
            for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
              const [m, p] = b[i], [n, q] = b[j];
              if (p.left < q.right && q.left < p.right && p.top + 3 < q.bottom - 3 && q.top + 3 < p.bottom - 3) return `"${m}" on "${n}"`;
            }
            return "";
          });
          check(`${name}: no label on another at ${projected}%`, !hit, hit);
          const note = await page.evaluate(() => { const e = document.getElementById("wk-fc-k"), r = document.createRange(); r.selectNodeContents(e); return [e.textContent, new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size]; });
          check(`${name}: the forecast's note is one line at ${projected}%`, note[1] === 1, `"${note[0]}" takes ${note[1]}`);
        }
      }
      if (kind === "reset") {
        const from = await page.evaluate((x) => Kiln.forecastFrom && Kiln.forecastFrom(x), L);
        const at = L.week_points.find((p) => p[2] === "reset")[0];
        check(`${name}: forecasting starts 12 h after the usage reset`, from === at + 12 * H, `${from}, not ${at + 12 * H}`);
        const rx = WEEK[design] ? x0 + (w * (USED_RESET - START)) / (NOW - START) : x0 + (w * 4) / 24;
        const starts = subs.filter((p) => Math.abs(p[0][0] - rx) < w * 0.02 && Math.abs(p[0][1] - floor) < 0.5);
        check(`${name}: a new run starts from 0 at the reset`, starts.length === 1, `${starts.length} such runs; subpaths start at ${JSON.stringify(subs.map((p) => p[0]))}`);
      }
      await page.context().close();
    }
  }
} finally {
  await browser.close();
}
console.log(`${size.label}: ${failed ? `${failed} failed` : "all passed"}`);
process.exitCode = failed ? 1 : 0;

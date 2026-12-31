#!/usr/bin/env node
// samepixels.mjs <other checkout> [--size 1512x982@2] [--designs bento,glass,ledger] [--cases "line 1,night"] [--out <dir>]
// Do two checkouts draw the same page? Renders every case in both, in one browser on one machine,
// and compares the pictures byte for byte. The other checkout is the reference (main):
//   git worktree add ../wall-main main && node designs/_shared/dev/samepixels.mjs ../wall-main
//
// A live page never draws the same picture twice (a drifting cloud, a beating dot, a tween), so
// time is frozen first (frozen.mjs). The reference is drawn twice, and unless it equals itself the
// comparison counts for nothing: that is the control, and it fails the run.
//
// Cases: each design light and dark, over several feed lines, with no, one and many sessions, no
// weather, no GitHub, no limits, each weather kind, and at night.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sizeArg, positional } from "./size.mjs";
import { fixture } from "./fixture-lines.mjs";
import { freeze, open } from "./frozen.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");
const HERE = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf(n); return i < 0 ? d : argv[i + 1]; };
const other = positional(argv, ["--size", "--designs", "--cases", "--out"])[0];
if (!other) { console.error("usage: samepixels.mjs <other checkout> [--size 1512x982@2] [--designs bento,glass,ledger] [--out <dir>]"); process.exit(2); }
const size = sizeArg(argv, "1512x982@2"), designs = opt("--designs", "bento,glass,ledger").split(","), OUT = opt("--out", "");
if (OUT) mkdirSync(OUT, { recursive: true });

const lines = fixture();
const many = (l) => { const s = l.claude.sessions; for (let i = 0; i < 5; i++) s.push(Object.assign(structuredClone(s[i % 3]), { sid: "x" + i, name: ["design-system", "data-pipeline", "mobile-release", "web-client", "search-index"][i], state: ["idle", "working", "failed", "background", "idle"][i], kind: i === 4 ? "bg" : "interactive", ask: null })); };
const CASES = [
  ["line 1", 1], ["line 40", 40], ["line 130", 130], ["line 180", 180],
  ["no sessions", 40, (l) => { l.claude.sessions = []; l.claude.agents_running = []; }],
  ["one session", 40, (l) => { l.claude.sessions = l.claude.sessions.slice(1, 2); }],
  ["many sessions", 40, many],
  ["no weather", 40, (l) => { l.weather = null; }],
  ["no github", 40, (l) => { l.github = null; }],
  ["no limits", 40, (l) => { l.claude.limits = {}; }],
  ["night", 40, (l) => { l.t += 9000; }],
  ...["clear", "cloudy", "fog", "drizzle", "rain", "snow", "storm"].map((k) => ["weather " + k, 20, null, "weather=" + k]),
].filter((c) => !opt("--cases", "") || opt("--cases", "").split(",").includes(c[0]));

const browser = await chromium.launch({ executablePath: join(HERE, "designs/_shared/chrome-bg.sh"), args: ["--allow-file-access-from-files", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.dpr });
await freeze(ctx);
async function draw(root, design, look, [, n, mutate, query]) {
  const fed = lines.slice(0, n).map((l) => { const x = structuredClone(l); if (mutate) mutate(x); return x; });
  const page = await open(ctx, root, design, `appearance=${look}${query ? "&" + query : ""}`, fed);
  const png = await page.screenshot({ type: "png" });
  await page.close();
  return { png, errs: page.errs };
}
let bad = 0, control = 0;
for (const design of designs) for (const look of ["light", "dark"]) for (const c of CASES) {
  const a = await draw(other, design, look, c), a2 = await draw(other, design, look, c), b = await draw(HERE, design, look, c);
  const same = a.png.equals(b.png), own = a.png.equals(a2.png);
  if (!own) control++; else if (!same) bad++;
  if (OUT && (!own || !same)) for (const [k, v] of [["ref", a], ["ref2", a2], ["here", b]]) writeFileSync(join(OUT, `${design}-${look}-${c[0].replace(/ /g, "-")}-${k}.png`), v.png);
  console.log(`${own ? (same ? "same     " : "DIFFERENT") : "UNSTEADY "} ${design} ${look} ${c[0]}${b.errs[0] ? "  error " + b.errs[0] : ""}`);
}
await browser.close();
console.log(`${size.label}: ${designs.length * 2 * CASES.length} pictures; ${bad} different, ${control} where the reference does not equal itself`);
process.exit(bad || control ? 1 : 0);

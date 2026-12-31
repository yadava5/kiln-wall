// frozen.mjs: a design's page with time stopped, so two pictures of the same state are the same
// picture. Playwright's clock stands in for Date, performance.now, timers and animation frames
// and moves only when told to; Math.random is seeded; CSS motion lands at once; no Web Animation
// runs. Used by samepixels.mjs and tests/resize_test.mjs.
import { join, resolve } from "node:path";
export const freeze = (ctx) => ctx.addInitScript(() => {
  let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  Element.prototype.animate = () => ({ currentTime: 0, playState: "finished", cancel() {}, pause() {}, play() {}, finish() {}, finished: Promise.resolve() });
  const still = () => { const e = document.createElement("style"); e.textContent = "*,*::before,*::after{transition:none!important;animation:none!important}"; document.documentElement.appendChild(e); };
  if (document.documentElement) still(); else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); still(); } }).observe(document, { childList: true });
});
// open root's design and feed it these lines; page.errs collects its errors. before(page) runs
// ahead of the load (a size to set)
export async function open(ctx, root, design, query, lines, before) {
  const page = await ctx.newPage();
  page.errs = [];
  page.on("pageerror", (e) => page.errs.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") page.errs.push(m.text().slice(0, 200)); });
  if (before) await before(page);
  // paused before the page loads, so not even its own first timers see real time pass
  await page.clock.install({ time: lines[0].t * 1000 });
  await page.clock.pauseAt(lines[0].t * 1000 + 1000);
  // The stopped clock's performance.now still begins a few real milliseconds off from run to run
  // (the snow's sway reads it); count it from the page's load instead.
  await page.addInitScript(() => {
    const t0 = Date.now() - 1000, raf = window.requestAnimationFrame.bind(window), now = () => Date.now() - t0;
    performance.now = now;
    window.requestAnimationFrame = (fn) => raf(() => fn(now()));
  });
  await page.goto(`file://${join(resolve(root), "designs", design, "index.html")}?${query}`);
  await page.waitForFunction(() => window.kiln && window.kiln.update);
  const last = lines[lines.length - 1].t;
  for (const l of lines) {
    await page.evaluate((x) => window.kiln.update(x), JSON.stringify(l));
    if (l.t > last - 1) await page.clock.runFor(500);
  }
  await settle(page);
  return page;
}
// (a picture that a page draws for itself, encodes and decodes comes in real time, however still
// the page's own clock stands: the skies swap such stills in, and may ask for the next one then)
export async function settle(page) {
  await page.evaluate(() => document.fonts.ready.then(() => 0));
  for (let i = 0; i < 4; i++) {
    await page.clock.runFor(500);
    await new Promise((r) => setTimeout(r, 150));
  }
}

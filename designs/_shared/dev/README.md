# Design verification tools

Every design change passes these before it ships. They run headless through
`../chrome-bg.sh` (chrome-headless-shell; never the Chrome app, never Playwright WebKit).
playwright-core comes from the repo's devDependency (`npm install` at the repo root), or from
`$PLAYWRIGHT_CORE`, a path to its `index.mjs`.

- `geomcheck.mjs <design dir> [feed] [--verbose]` — **tiles never move or resize.**
  Replays a feed, then 90 synthetic transitions (1–6 sessions, 0–11 agents, quiet hour,
  waiting, failed, null context, long names). After every update it records each tile and each
  chart frame. Any move, resize, appearance or disappearance fails. Tiles are the children of
  `#cards`, or of the first element with several; an element marked `data-tiles` holds tiles too.
  Charts inside rows of a keyed list (`.row`, `.li`, `.ln`) are left out: lists may reorder.
- `errcount.mjs <design dir> [feed] [query]` — 0 page or console errors over the replay.
  `query` is appended to `index.html`, e.g. `"?appearance=light"` for a design's light look.
- `samepixels.mjs <other checkout> [--designs …] [--cases "line 1,night"] [--out dir]` — **the
  page is the page it was.** Draws 18 states of each design, light and dark, from this checkout
  and another (`git worktree add ../wall-main main`), and compares the pictures byte for byte.
  Time stands still (`frozen.mjs`). The other checkout is drawn twice as the control.
- `../../../tests/resize_test.mjs` — a page that changes size while it runs is the page a fresh
  one of that size draws.
- `size.mjs`, `fixture-lines.mjs`, `frozen.mjs` — what these share: the `--size` option, the
  fixture as whole lines, and a page with its clock stopped.
- `batch.sh <spec>` / `m.sh` — KilnWall `--measure` under `measure.lock`, with footprints.
  Spec lines: `tag dir design period`. Measure against glass in the same batch. Logs and the lock
  go to `~/.cache/kiln-wall/` (override with `KILN_RUNS`); the app is `$KILNWALL_APP`, default
  `~/Applications/KilnWall.app`. Never write scratch output anywhere under the live designs
  folder: KilnWall reloads the wallpaper on every file change there.

`geomcheck`, `errcount`, `samepixels`, `../dev-audit.mjs` and `npm run stills` take
`--size WIDTHxHEIGHT[@SCALE]`. A design with a second layout (`Kiln.size`, docs/designing.md)
passes at 1512x982@2, 2560x1440 and 1920x1080.

`feed` is either a `.jsonl` recording (one `kiln-feed.py --stream` line per line) or a
`fixture.js`; it defaults to `../fixture.js`, the synthetic demo feed made by
`demo/make-fixture.mjs`. A recording of your own live feed holds your session names and paths:
keep it out of the repository. A feed that never varies cannot test layout; that is why
geomcheck adds its own transitions.

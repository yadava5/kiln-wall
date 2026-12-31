#!/usr/bin/env node
// errcount-all.mjs: designs/_shared/dev/errcount.mjs over every look, one render at a time.
//   node demo/errcount-all.mjs [feed] [--size 2560x1440]
//       (default: the synthetic designs/_shared/fixture.js, at 1512x982)
//   npm run errcount
// Exits 1 if any look logged a page or console error.
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LOOKS } from "./looks.mjs";
import { sizeArg, positional } from "../designs/_shared/dev/size.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const size = sizeArg(process.argv, "1512x982");
const feed = resolve(positional(process.argv.slice(2), ["--size"])[0] || join(ROOT, "designs/_shared/fixture.js"));
let bad = 0;
for (const look of LOOKS) {
  const r = spawnSync(process.execPath, [join(ROOT, "designs/_shared/dev/errcount.mjs"), join(ROOT, "designs", look.design), feed, look.query ? "?" + look.query : "", "--size", size.label], { encoding: "utf8" });
  const line = (r.stdout || "").split("\n")[0] || (r.stderr || "").trim().split("\n").pop();
  console.log(`${look.id.padEnd(13)} ${line}`);
  if (r.status !== 0) bad++;
}
process.exitCode = bad ? 1 : 0;

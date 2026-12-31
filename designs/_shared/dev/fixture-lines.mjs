// fixture-lines.mjs: the synthetic fixture as whole feed lines. A fixture (as the feed itself) carries
// the sticky blocks only on the lines where they changed; here every line is complete.
import { readFileSync } from "node:fs";
export function fixture(file = new URL("../fixture.js", import.meta.url).pathname) {
  const text = readFileSync(file, "utf8"), last = {}, lastC = {};
  return JSON.parse(text.slice(text.indexOf("{", text.indexOf("KILN_FIXTURE")), text.lastIndexOf("}") + 1)).lines.map((l) => {
    const x = structuredClone(l);
    for (const k of ["analytics", "github", "hist", "weather"]) { if (k in x) last[k] = x[k]; else if (k in last) x[k] = last[k]; }
    for (const k of ["events", "limits", "tokens"]) { if (k in x.claude) lastC[k] = x.claude[k]; else if (k in lastC) x.claude[k] = lastC[k]; }
    return x;
  });
}

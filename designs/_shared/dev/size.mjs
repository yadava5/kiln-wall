// size.mjs: the --size option of the dev tools.
//   --size 2560x1440      a page of 2560x1440 at scale 1
//   --size 1512x982@2     ... at scale 2
// Without it each tool keeps its own default. sizeArg(argv, "1512x982@2") -> {width, height, dpr, label}
export function sizeArg(argv, def) {
  const i = argv.indexOf("--size"), s = i < 0 ? def : argv[i + 1];
  const m = /^(\d{3,5})x(\d{3,5})(?:@([\d.]+))?$/.exec(s || "");
  if (!m) { console.error(`--size: expected WIDTHxHEIGHT[@SCALE], e.g. 2560x1440 or 1512x982@2, not "${s}"`); process.exit(2); }
  return { width: +m[1], height: +m[2], dpr: +(m[3] || 1), label: s };
}
// the arguments that are neither options nor an option's value
export function positional(argv, withValue) {
  return argv.filter((a, i) => !a.startsWith("--") && !withValue.includes(argv[i - 1]));
}

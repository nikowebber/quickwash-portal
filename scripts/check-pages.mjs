// Fails the build when a page exists under src/app but isn't listed on /redirects (src/app/redirects/page.tsx).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const APP = "src/app";
const LIST = readFileSync(join(APP, "redirects/page.tsx"), "utf8");
// Pages that are intentionally left off the list.
const SKIP = new Set(["/", "/setup", "/admin/settings", "/redirects"]);

const pages = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (f === "page.tsx") pages.push("/" + relative(APP, dir).split(sep).filter((s) => s && !s.startsWith("(")).join("/"));
  }
})(APP);

const missing = pages.filter((route) => {
  if (SKIP.has(route)) return false;
  const i = route.indexOf("/[");
  if (i === -1) return !LIST.includes(`href: "${route}"`);
  const base = route.slice(0, i);
  // Dynamic pages: listed as a "base/…" note, or generated with a template string.
  return !LIST.includes(`${base}/…`) && !LIST.includes(`\`${base}/\${`);
});

if (missing.length) {
  console.error(`\nThese pages are missing from the All pages list (src/app/redirects/page.tsx):\n  ${missing.join("\n  ")}\nAdd them there, or to SKIP in scripts/check-pages.mjs.\n`);
  process.exit(1);
}
console.log(`All ${pages.length} pages are listed on /redirects.`);

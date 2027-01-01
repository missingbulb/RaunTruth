// The headers the site's _headers file adds to an address, as Cloudflare adds them: those of every rule the address matches, a
// rule ending in * matching each address under it. siteHeaders(site) gives (address) => {name: value}, for a test's server
// serving the built site.
import fs from "node:fs";
import path from "node:path";

export function siteHeaders(site) {
  const file = path.join(site, "_headers");
  const rules = [...(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "").matchAll(/^(\/\S*)\n((?:[ \t]+.*\n?)*)/gm)]
    .map(([, at, lines]) => [at, Object.fromEntries(lines.split("\n").filter((l) => l.trim()).map((l) => l.trim().split(/:\s*/, 2)))]);
  return (address) => Object.assign({}, ...rules.filter(([at]) => at === address || (at.endsWith("*") && address.startsWith(at.slice(0, -1)))).map(([, h]) => h));
}

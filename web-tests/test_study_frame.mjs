// The frame a study's code runs in, as the page's HTML holds it (web/index.html, #study-frame): what each of its two
// documents says it may do, and that nothing stands before that.
//   node web-tests/test_study_frame.mjs
import crypto from "node:crypto";
import fs from "node:fs";
import { check } from "./checks.mjs";

const page = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
const holds = page.match(/<template id="study-frame">([^]*?)<\/template>/)?.[1] ?? "";
const read = (s) => s.replaceAll("&quot;", '"').replaceAll("&amp;", "&");
// a frame's tag, whole and alone: what it is allowed, and its document
const within = (markup) => { const [, sandbox, document] = markup.match(/^<iframe sandbox=["']([^"']*)["'] srcdoc="([^"]*)"><\/iframe>$/) ?? []; return { sandbox, document: read(document ?? "") }; };
const outer = within(holds), inner = within(outer.document.slice(outer.document.indexOf("<iframe")));
check(outer.sandbox === "allow-scripts" && inner.sandbox === "allow-scripts", "each frame is allowed scripts and nothing more", [outer.sandbox, inner.sandbox]);
check(outer.document.split("<iframe").length === 2 && !/<script/i.test(outer.document.slice(0, outer.document.indexOf("<iframe"))), "the outer document holds that one frame and no script");

const script = inner.document.match(/<body><script>([^]*)<\/script>$/)?.[1] ?? "", hash = crypto.createHash("sha256").update(script).digest("base64");
check(script.includes("createPolicy") && inner.document.split("<script").length === 2, "the inner one runs the boot script and no other");
for (const [name, { document }] of Object.entries({ outer, inner })) {
  const [, policy = ""] = document.match(/^<!doctype html>\s*<meta http-equiv='Content-Security-Policy' content="([^"]*)">/) ?? [];
  check(policy, `${name}: its policy is its first element`, document.slice(0, 200));
  const rules = Object.fromEntries(policy.split(";").map((rule) => { const [kind, ...to] = rule.trim().split(/\s+/); return [kind, to]; }));
  // the whole of it: an address, 'self' or another source added to any rule is a way out
  const all = { "default-src": ["'none'"], "script-src": [`'sha256-${hash}'`, "blob:", "'wasm-unsafe-eval'"], "worker-src": ["blob:"], "style-src": ["'unsafe-inline'"], "img-src": ["blob:", "data:"],
    "base-uri": ["'none'"], "form-action": ["'none'"], ...(name === "outer" ? { "frame-src": ["'none'"] } : { "require-trusted-types-for": ["'script'"], "trusted-types": ["default"] }) };
  check(JSON.stringify(rules) === JSON.stringify(all), `${name}: it allows a blob's scripts and pictures, and no network`, rules);
}

// The documents a study's frame is made of (web/sandbox/wrapper.html, frame.html), filled as the page fills them
// (boot_document.js): what each says its frame may do, and that nothing stands before it.
//   node web-tests/test_boot_document.mjs
import crypto from "node:crypto";
import fs from "node:fs";
import { check } from "./checks.mjs";
import { bootDocument } from "../web/sandbox/boot_document.js";

const text = (name) => fs.readFileSync(new URL(`../web/sandbox/${name}`, import.meta.url), "utf8");
const boot = text("inside/boot.js"), written = await bootDocument({ wrapper: text("wrapper.html"), frame: text("frame.html"), boot });
const unquoted = (s) => s.replaceAll("&quot;", '"').replaceAll("&amp;", "&");
const srcdoc = written.match(/ srcdoc="([^"]*)"/)?.[1] ?? "", wrapper = written.replace(srcdoc, ""), frame = unquoted(srcdoc);

for (const [name, document] of Object.entries({ wrapper, frame })) {
  const first = document.replace(/<!--[^]*?-->/g, "").match(/^\s*<!doctype html>\s*(<[^>]*>)/)?.[1] ?? "";
  const policy = first.match(/^<meta http-equiv="Content-Security-Policy" content="([^"]*)">$/)?.[1] ?? "";
  check(policy, `${name}: its policy is its first element`, first);
  const rules = Object.fromEntries(policy.split("; ").map((rule) => { const [kind, ...to] = rule.split(" "); return [kind, to]; }));
  const hash = crypto.createHash("sha256").update(boot).digest("base64");
  // the whole of it: an address, 'self' or another source added to any rule is a way out
  const all = { "default-src": ["'none'"], "script-src": [`'sha256-${hash}'`, "blob:", "'wasm-unsafe-eval'"], "worker-src": ["blob:"], "style-src": ["'unsafe-inline'"], "img-src": ["blob:", "data:"],
    "base-uri": ["'none'"], "form-action": ["'none'"], ...(name === "wrapper" ? { "frame-src": ["'none'"] } : { "require-trusted-types-for": ["'script'"], "trusted-types": ["default"] }) };
  check(JSON.stringify(rules) === JSON.stringify(all), `${name}: it allows a blob's scripts and pictures, and no network`, rules);
}
const frames = [...wrapper.replace(/<!--[^]*?-->/g, "").matchAll(/<iframe\b[^>]*>/g)].map(([tag]) => tag.replace(/ srcdoc="[^"]*"/, ""));
check(JSON.stringify(frames) === '["<iframe sandbox=\\"allow-scripts\\">"]', "the wrapper holds one frame, allowed scripts and nothing more", frames);
check(frame.includes(`<script>${boot}</script>`) && frame.split("<script").length === 2, "the frame runs the boot script, whole, and no other");
check(!/<\/script/i.test(boot) && !/\{(hash|boot|frame)\}/.test(written.replaceAll(srcdoc, "").concat(frame.replace(boot, ""))), "no hole is left, and nothing ends the boot script early");

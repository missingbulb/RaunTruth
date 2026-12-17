// The page's one element helper and one esc (web/base/dom.js, web/base/text.js), in headless Chromium on a blank page of
// the site's: el(tag, props, ...kids) assigns each prop as a property, in order, but sets a hyphenated name as an
// attribute and help as data-help; it appends kids, leaving out null, undefined, false and the empty string; esc makes
// each of & < > " ' safe, so text put back through markup reads as it was. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/dom_helper_driver.mjs
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";

const { origin, server } = await serveSite({ "/web/blank.html": "<!doctype html><meta charset=utf-8><title>blank</title>" });
const browser = await launch(pw), w = world(browser, origin);
const page = await w.device().visits("/web/blank.html", { until: "none" });

try {
  const got = await page.evaluate(async () => {
    const loaded = (m) => import(`${location.origin}/web/base/${m}.js`).then((x) => x, (e) => ({ failed: e.message }));
    const dom = await loaded("dom"), text = await loaded("text");
    if (!dom.el || !text.esc) return { failed: dom.failed || text.failed || "no el or no esc" };
    const { el } = dom, { esc } = text;
    const attrs = (e) => [...e.attributes].map((a) => [a.name, a.value]);
    const box = el("input", { type: "checkbox", id: "x", className: "a b", checked: true, help: "Shows it" });
    const fix = el("button", { className: "fix", "data-needs-network": "", "aria-label": "Fix: it", textContent: "Fix" });
    const th = el("th", { scope: "row", className: "who" });
    const quiet = el("span", { className: "k", help: "" });
    const kids = el("p", {}, "a", null, undefined, false, "", 0, el("b", {}, "c"), " ");
    const bare = el("hr");
    const nasty = `<a href="x">Tom & 'Jerry'</a>`;
    const holder = document.createElement("div");
    holder.innerHTML = `<i title="${esc(nasty)}">${esc(nasty)}</i>`;
    return {
      box: { attrs: attrs(box), checked: box.checked }, fix: { attrs: attrs(fix), text: fix.textContent }, th: attrs(th),
      quiet: attrs(quiet), kids: [...kids.childNodes].map((n) => n.nodeName + ":" + n.textContent), bare: bare.outerHTML,
      escaped: esc(`&<>"'`), back: [holder.firstChild.title, holder.firstChild.textContent].every((t) => t === nasty),
    };
  });
  if (got.failed) { check(false, "the page's el and esc load", got); process.exit(1); }
  check(JSON.stringify(got.box) === JSON.stringify({ attrs: [["type", "checkbox"], ["id", "x"], ["class", "a b"], ["data-help", "Shows it"]], checked: true }),
    "each prop is assigned as a property in its order (checked as the property, no attribute), and help is the data-help", got.box);
  check(JSON.stringify(got.fix) === JSON.stringify({ attrs: [["class", "fix"], ["data-needs-network", ""], ["aria-label", "Fix: it"]], text: "Fix" }),
    "a hyphenated name is set as an attribute, beside the properties, in its order", got.fix);
  check(JSON.stringify(got.th) === JSON.stringify([["scope", "row"], ["class", "who"]]), "the attributes follow the props' order", got.th);
  check(JSON.stringify(got.quiet) === JSON.stringify([["class", "k"]]), "an empty help writes no data-help", got.quiet);
  check(JSON.stringify(got.kids) === JSON.stringify(["#text:a", "#text:0", "B:c", "#text: "]),
    "kids are appended in order, null, undefined, false and the empty string left out, 0 kept", got.kids);
  check(got.bare === "<hr>", "an element with no props and no kids is bare", got.bare);
  check(got.escaped === "&#38;&#60;&#62;&#34;&#39;", "esc makes & < > \" ' safe", got.escaped);
  check(got.back, "text escaped into an attribute and into an element reads back as it was", got);
} finally {
  await browser.close();
  server.close();
}

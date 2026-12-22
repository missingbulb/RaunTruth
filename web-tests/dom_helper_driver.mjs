// The page's one element helper and one esc (web/base/dom.js, web/base/text.js), in headless Chromium on a blank page of
// the site's: el(tag, props, ...kids) assigns each prop as a property, in order, but sets a hyphenated name as an
// attribute and help as data-help; it appends kids, leaving out null, undefined, false and the empty string; esc makes
// each of & < > " ' safe, so text put back through markup reads as it was; html's markup, parsed, keeps the shape its
// template gives whatever its values hold. Exits 1 on a failed check, 2 when it cannot run.
// How it works: the page's own modules are imported into a blank page of the site's and called there with values
// the test chooses, hostile markup among them; what they build is read back from the elements, attribute by attribute.
// The helpers are the subject, so no page of the site's runs and no world is set up; they need a browser's DOM.
//   node web-tests/dom_helper_driver.mjs
import { testWorld, check, expecting } from "./world.mjs";

const w = await testWorld({ serves: { "/web/blank.html": "<!doctype html><meta charset=utf-8><title>blank</title>" } });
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

  // req/shell/rendering/outside-text: html's markup, parsed, has the shape its template gives whatever the values hold, each
  // value reading back as it was; its sinks take Markup alone, and parse SVG and table pieces in their own context
  const parsed = await expecting(/URL that is neither/, () => page.evaluate(async () => {
    const { html, attrs, setHTML, fragment, nodeOf } = await import(`${location.origin}/web/base/dom.js`);
    const shape = (n) => [n.nodeName, ...[...n.attributes ?? []].map((a) => a.name), ...[...n.childNodes].filter((k) => k.nodeType === 1).map(shape)].join(" ");
    const values = (n) => {
      const texts = [], walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) texts.push(walk.currentNode.data);
      return [n, ...n.querySelectorAll("*")].flatMap((e) => [...e.attributes].map((a) => a.value)).concat(texts);
    };
    const draw = (v) => html`<p data-t="${v}" data-x='${v}'><span ${attrs({ "data-y": v, hidden: true })}>${v}</span><a href="#${v}">${[v, html`<b>${v}</b>`]}</a></p>`;
    const hostile = [`"><img src=x onerror="window.__pwned=1">`, `' onmouseover='window.__pwned=1`, "</span><script>window.__pwned=1</script>", "--><b>",
      "&quot;&amp;", "<svg onload=window.__pwned=1>"];
    const box = document.body.appendChild(document.createElement("div"));
    setHTML(box, draw("plain"));
    const plain = shape(box.firstChild);
    const each = hostile.map((v) => { setHTML(box, draw(v)); return { same: shape(box.firstChild) === plain, back: values(box.firstChild).filter((x) => x === v).length }; });
    const link = (u) => { setHTML(box, html`<a href="${u}">x</a>`); return box.firstChild.getAttribute("href"); };
    const refused = (f) => { try { f(); return false; } catch (e) { return e instanceof TypeError; } };
    const svg = fragment(html`<path d="M0 0"/><g></g>`, "svg"), row = nodeOf(html`<tr><td>${"a"}</td></tr>`, "tbody");
    return { each, pwned: "__pwned" in window, js: link("javascript:window.__pwned=1"), https: link("https://example.org/a"),
      strings: [() => setHTML(box, "<b>x</b>"), () => fragment({ text: "<b>" }), () => nodeOf("x")].map(refused),
      svg: [...svg.childNodes].map((n) => n.namespaceURI), row: [row.nodeName, row.firstChild.textContent] };
  }));
  check(parsed.each.every((e) => e.same && e.back === 6) && !parsed.pwned, "a value holding markup changes no element or attribute the template made, reads back as it was in each place, and runs nothing", parsed.each);
  check(parsed.js === "about:invalid#blocked" && parsed.https === "https://example.org/a", "a link's address takes a web address, never a script", parsed);
  check(parsed.strings.every(Boolean), "the sinks refuse a string, and a look-alike of Markup", parsed.strings);
  check(parsed.svg.every((ns) => ns === "http://www.w3.org/2000/svg") && parsed.row.join() === "TR,a", "SVG pieces parse as SVG, a row as a table row", parsed);
} finally {
  await w.end();
}

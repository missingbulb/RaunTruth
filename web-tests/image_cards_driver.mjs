// The image cards Open Image and Study Setup share (web/shell/image_cards.js, req/shell/image-cards), in headless Chromium on a
// blank page of the site's: a card's parts and its host's slots, the same node kept across listings (the no-rebuild guard
// silent, the focus kept), the filter hiding cards and emptied groups in place, the model's icon and the Wanted strip, heads
// that fold or stand, and the list one tab stop. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_cards_driver.mjs
// How it works: the page's image cards module is imported into a blank page of the site's, with its stylesheets, and
// driven there as its two hosts drive it (listings set, filtered, marked, clicked, focused); the test reads back the
// nodes, their order and computed colours. The cards are the subject, so no page of the site's runs and no world is set up.
import { testWorld, check } from "./world.mjs";

const w = await testWorld({ serves: { "/web/blank.html": '<!doctype html><meta charset=utf-8><title>blank</title><link rel="stylesheet" href="base/tokens.css"><link rel="stylesheet" href="base/base.css"><link rel="stylesheet" href="shell/image_cards.css">' } });
const page = await w.device().visits("/web/blank.html", { until: "none" });

try {
  const got = await page.evaluate(async () => {
    const m = await import(`${location.origin}/web/shell/image_cards.js`).then((x) => x, (e) => ({ failed: e.message }));
    if (!m.imageCards) return { failed: m.failed || "no imageCards" };
    const { imageCards } = m;
    const out = {}, chosen = [], entered = [], folded = [];
    const files = (n, more = {}) => Array.from({ length: n }, (_, i) => ({ id: "f" + i, name: `img${i}.tif`, size: 2048 * (i + 1), tags: i % 2 ? ["group:sick"] : ["group:wild-type", "dim"], ...more }));
    // the dialog's shape: no slots, heads that fold
    const plain = document.body.appendChild(document.createElement("div"));
    const a = imageCards(plain, { onChoose: (f) => chosen.push(f.id), onEnter: (f) => entered.push(f.id), onFold: (g, open) => folded.push([g.key, open]) });
    a.set([{ key: "all", label: "All images", flat: true, items: files(2, { description: "a slide" }) }]);
    const first = plain.querySelector(".item");
    out.plain = { cls: plain.className, root: first.tagName, type: first.type, parts: [...first.children].map((c) => c.className), heads: plain.querySelectorAll(".group").length,
      id: first.dataset.id, tags: [...first.querySelectorAll(".tags .tag-chip")].map((c) => c.textContent), desc: first.querySelector(".desc")?.textContent,
      meta: first.querySelector(".meta").textContent, selected: first.getAttribute("aria-selected"), tab: first.tabIndex };
    first.click(); first.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    out.events = { chosen: [...chosen], entered: [...entered] };
    // the same ids listed again: the same nodes, the focused one keeping the focus, a changed name drawn in place
    first.focus();
    const before = [...plain.children];
    a.set([{ key: "all", label: "All images", flat: true, items: files(2).map((f, i) => (i ? { ...f, name: "renamed.tif" } : f)) }]);
    out.kept = { same: [...plain.children].every((n, i) => n === before[i]), focused: document.activeElement === first,
      renamed: plain.children[1].querySelector(".name").textContent };
    // groups: the filter hides what fails and a group with nothing passing, counts what passes, folds all but a lone group
    a.set([{ key: "sick", label: "group: sick", flat: false, items: files(4).filter((f, i) => i % 2) },
      { key: "wild", label: "group: wild-type", flat: false, items: files(4).filter((f, i) => !(i % 2)) }]);
    const shown = () => [...plain.children].filter((n) => !n.hidden).map((n) => (n.classList.contains("group") ? "# " + n.querySelector(".group-name").textContent + " " + n.querySelector(".group-count").textContent : n.dataset.id));
    out.folded = { listed: a.filter().map((f) => f.id), shown: shown(), expanded: [...plain.querySelectorAll(".group")].map((h) => h.getAttribute("aria-expanded")) };
    out.unfolded = (a.filter(() => true, { unfolded: new Set(["wild"]) }), shown());
    out.lone = { listed: a.filter((f) => f.tags.includes("dim")).map((f) => f.id), shown: shown() };
    out.none = { listed: a.filter(() => false).length, shown: shown() };
    a.filter();
    plain.querySelector(".group").click();
    out.fold = folded;
    // the model's icon and the Wanted strip
    a.mark("f1", { model: "locked", help: "Its model is locked" }); a.mark("f2", { wanted: true }); a.mark("f3", { model: "model" }); a.mark("f3", { model: null });
    const icon = (id) => { const i = a.card(id).querySelector(".model"); return { state: i.dataset.state ?? null, help: i.dataset.help ?? null, svg: !!i.querySelector("svg"), label: i.getAttribute("aria-label") }; };
    out.marks = { locked: icon("f1"), cleared: icon("f3"), wanted: [a.card("f2").classList.contains("wanted"), a.card("f2").querySelector(".strip").textContent] };
    // Wanted in the warning's colour, apart from the selection's: a card both wanted and selected keeps the selection's fill
    const color = (v) => { const s = document.body.appendChild(document.createElement("span")); s.style.color = `var(${v})`; const c = getComputedStyle(s).color; s.remove(); return c; };
    const fill = (id) => getComputedStyle(a.card(id)).backgroundColor;
    a.card("f0").setAttribute("aria-selected", "true");
    const selectedFill = fill("f0");
    a.card("f2").setAttribute("aria-selected", "true");
    out.wantedLook = { strip: getComputedStyle(a.card("f2").querySelector(".strip")).backgroundColor === color("--warn"),
      notAccent: color("--warn") !== color("--accent"), bothFill: fill("f2") === selectedFill,
      framed: ["on", "off"].map((m) => { document.documentElement.dataset.motion = m; const c = getComputedStyle(a.card("f2")); return c.outlineStyle === "solid" && c.outlineColor === color("--warn"); }) };
    delete document.documentElement.dataset.motion;
    a.clear();
    out.cleared = plain.children.length;
    // Study Setup's shape: slots, heads that stand, several selected
    const slotted = document.body.appendChild(document.createElement("div"));
    const b = imageCards(slotted, { select: "many", folds: false, onChoose: (f) => chosen.push("b:" + f.id),
      leading: (f) => Object.assign(document.createElement("input"), { type: "checkbox", className: "pick", value: f.id }),
      trailing: (f) => [Object.assign(document.createElement("a"), { className: "open-page", href: "#" + f.id, textContent: "open" })],
      head: (g, h) => { if (!h.querySelector(".mine")) h.append(Object.assign(document.createElement("span"), { className: "mine" })); } });
    b.set([{ key: "d1", label: "Day 1", flat: false, items: files(3) }]);
    const card = slotted.querySelector(".item");
    out.slotted = { root: card.tagName, role: card.getAttribute("role"), list: [slotted.getAttribute("role"), slotted.getAttribute("aria-multiselectable")],
      parts: [...card.children].map((c) => c.className), lead: !!card.querySelector(".lead > input.pick"), trail: !!card.querySelector(".trail > a.open-page"),
      tabs: [...slotted.querySelectorAll(".item")].map((c) => c.tabIndex), head: [slotted.querySelector(".group").tagName, !!slotted.querySelector(".group .mine"), slotted.querySelector(".group .chev") === null] };
    const n = chosen.length;
    card.querySelector(".pick").click(); card.querySelector(".open-page").click();
    out.slotClicks = chosen.length - n;
    card.click();
    out.cardClick = chosen.slice(n);
    b.focus("f2");
    out.roving = { tabs: [...slotted.querySelectorAll(".item")].map((c) => c.tabIndex), focused: document.activeElement === b.card("f2") };
    const pick = b.card("f0").querySelector(".pick");
    b.set([{ key: "d1", label: "Day 1", flat: false, items: files(3).map((f) => ({ ...f, tags: ["new"] })) }]);
    out.slotKept = { same: b.card("f0").querySelector(".pick") === pick, heads: slotted.querySelectorAll(".mine").length, tags: b.card("f0").querySelector(".tags").textContent,
      standing: b.filter((f) => f.id !== "f1").length, headOpen: [...slotted.children].filter((x) => !x.hidden).length };
    return out;
  });
  if (got.failed) { check(false, "the image cards load", got); process.exit(1); }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check(same(got.plain, { cls: "image-cards", root: "BUTTON", type: "button", parts: ["strip", "pic", "label", "side"], heads: 0, id: "f0", tags: ["group:wild-type", "dim"], desc: "a slide", meta: "2KB", selected: "false", tab: 0 }),
    "with no slots a card is a button: the strip, the thumbnail, the tags over the name and description, the side; a flat group has no head", got.plain);
  check(same(got.events, { chosen: ["f0"], entered: ["f0", "f0"] }), "a click chooses the card, a double-click and Enter open it", got.events);
  check(got.kept.same && got.kept.focused && got.kept.renamed === "renamed.tif", "listed again, each card is the same node, the focus stays, a new name is drawn in place", got.kept);
  check(same(got.folded, { listed: ["f1", "f3", "f0", "f2"], shown: ["# group: sick (2)", "# group: wild-type (2)"], expanded: ["false", "false"] }), "groups fold until unfolded, each head counting what passes", got.folded);
  check(same(got.unfolded, ["# group: sick (2)", "# group: wild-type (2)", "f0", "f2"]), "an unfolded group shows its cards", got.unfolded);
  check(same(got.lone, { listed: ["f0", "f2"], shown: ["# group: wild-type (2)", "f0", "f2"] }), "a group none of whose cards passes is hidden, and the lone group left is open", got.lone);
  check(same(got.none, { listed: 0, shown: [] }), "nothing passing, nothing shows", got.none);
  check(same(got.fold, [["sick", false]]), "a head clicked asks its host to fold or unfold it", got.fold);
  check(same(got.marks, { locked: { state: "locked", help: "Its model is locked", svg: true, label: "Locked model" }, cleared: { state: null, help: null, svg: false, label: null }, wanted: [true, "Wanted"] }),
    "mark draws the model's icon, locked or not, takes it off, and puts up the Wanted strip", got.marks);
  check(same(got.wantedLook, { strip: true, notAccent: true, bothFill: true, framed: [true, true] }),
    "the Wanted strip is drawn in the warning's colour, not the selection's, framed in it with motion on or off, and a card both wanted and selected keeps the selection's fill", got.wantedLook);
  check(got.cleared === 0, "clear empties the list", got.cleared);
  check(same(got.slotted, { root: "DIV", role: "row", list: ["grid", "true"], parts: ["strip", "lead", "pic", "label", "side", "trail"], lead: true, trail: true, tabs: [0, -1, -1], head: ["DIV", true, true] }),
    "with slots a card is a focusable row: the leading slot before the thumbnail, the trailing after the side; the list one tab stop; heads stand, with the host's own parts", got.slotted);
  check(got.slotClicks === 0 && same(got.cardClick, ["b:f0"]), "a click on a slot's control is not the card's; one on the card chooses it", got);
  check(same(got.roving, { tabs: [-1, -1, 0], focused: true }), "the card focused is the list's tab stop", got.roving);
  check(same(got.slotKept, { same: true, heads: 1, tags: "new", standing: 2, headOpen: 3 }), "listed again a slot's control is the same node and a head is not added to twice; standing heads never fold", got.slotKept);
} finally {
  await w.end();
}

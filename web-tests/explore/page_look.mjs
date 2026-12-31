// What the page shows now, read in one go (explore.mjs): every control a person could reach, its text and whether it
// is enabled, and the state around them that a step can change, the stock taken after each step.
//   const now = await look(page);
//   {url, title, html, classes, status, notice, help, seen, modal, dialogs, open, controls, helped, focus, overflow, storage, vars, facts}
// helped: what is no control but has hover help, {key, text}. controls: every element a person could press, and every edge they could drag, known by the resizing pointer it shows.
// A control's key is its own id, or a path from the nearest ancestor with one: the same control keyed the same in
// every state, as a replay finds it again; its error: the one on show in its own box, null for none. seen: the words in
// view, as a hash, the status bar's left out, whose figures change by themselves. facts: what the page knows that decides
// whether an element shows and no rule says (effects.json's shellStates.waitsOn). vars: the shell-states vars this page shows (web-tests/explore/shell_oracle.py).

// A study's panels, each in a frame of its own (page_panel.mjs), are read the same way, their controls and helped among the
// page's, each with `in`, the panel it is in, and the ids of what the panel stands in.
import { panels } from "../page_panel.mjs";

export async function look(page) {
  const now = await lookIn(page);
  for (const [which, own] of now.app ? await panels(page) : []) {
    const holds = await page.evaluate((k) => { const out = []; let e = document.querySelector(`#${k}-panel iframe`); if (!e?.checkVisibility()) return null; for (; e; e = e.parentElement) if (e.id) out.push(e.id); return out; }, which);
    if (!holds) continue;
    const { controls, helped, seen } = await lookIn(own);
    now.controls.push(...controls.map((c) => ({ ...c, in: which, ids: [...c.ids, ...holds], inScope: !now.modal })));
    if (!now.modal) now.helped.push(...helped.map((h) => ({ ...h, in: which })));
    now.seen += "." + seen;
  }
  return now;
}
const lookIn = (page) => page.evaluate(() => {
  const SEL = "button, [role=button], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=tab], [role=option], "
    + "[role=checkbox], [role=switch], [role=treeitem], summary, a[href], input, select, textarea, canvas, [tabindex]:not([tabindex='-1'])";
  const keyOf = (el) => {
    if (!el || el === document.body) return "body";
    if (el.id) return "#" + CSS.escape(el.id);
    const parts = [];
    let e = el;
    while (e && e !== document.body && !e.id) {
      const tag = e.tagName.toLowerCase(), same = [...(e.parentElement?.children || [])].filter((c) => c.tagName === e.tagName);
      parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(e) + 1})` : tag);
      e = e.parentElement;
    }
    return (e && e.id ? "#" + CSS.escape(e.id) : "body") + " > " + parts.join(" > ");
  };
  const textOf = (el) => (el.getAttribute("aria-label") || el.innerText || (el.tagName === "INPUT" && el.type !== "range" ? el.placeholder || el.value : "")
    || el.title || "").replace(/\s+/g, " ").trim().slice(0, 60);
  // whether a line of el, at r, is in view: inside the window, and nothing over it or scrolled past it
  const inSight = (el, r) => {
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
    const hit = document.elementFromPoint(x, y);
    return !!hit && (hit === el || el.contains(hit) || hit.contains(el) && !hit.matches("dialog, body, html"));
  };
  const ids = (el) => { const out = []; for (let e = el; e && e !== document; e = e.parentElement) if (e.id) out.push(e.id); return out; };
  const dialogs = [...document.querySelectorAll("dialog[open]")];
  // the modal dialog on top, the last one opened: a press at its middle lands in it, as one at a dialog under it does not
  const onTop = (d) => { const r = d.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && d.contains(hit); };
  const modals = dialogs.filter((d) => d.matches(":modal"));
  const modal = modals.filter(onTop).at(-1) || modals.at(-1) || null;
  // an edge a person drags (a bar's resizing gutter): nothing names it a control but the pointer it shows
  const edges = [...document.querySelectorAll("body *")].filter((el) => !el.matches(SEL) && /(col|row|ew|ns)-resize/.test(getComputedStyle(el).cursor));
  const W = innerWidth, H = innerHeight;
  const errors = [...document.querySelectorAll(".err")].filter((e) => e.textContent.trim() && e.checkVisibility() && inSight(e, e.getBoundingClientRect()));
  const errorBy = (el) => errors.find((e) => !e.contains(el) && e.parentElement.contains(el))?.textContent.trim() ?? null;
  const controls = [];
  for (const el of [...document.querySelectorAll(SEL), ...edges]) {
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const inView = r.right > 0 && r.bottom > 0 && r.left < W && r.top < H;
    let reachable = true;
    if (inView) {
      // a link wrapped over two lines is pressed on one of them, never between them where its box's middle falls
      const line = el.getClientRects().length > 1 ? el.getClientRects()[0] : r;
      const x = Math.min(Math.max(line.left + line.width / 2, 0), W - 1), y = Math.min(Math.max(line.top + line.height / 2, 0), H - 1);
      const hit = document.elementFromPoint(x, y);
      // a picture's own marks drawn over it (a 2D image's #overlay over #base), no control of their own, take a
      // person's press on the picture to the handlers the two share
      const over = el.tagName === "CANVAS" && !!hit && !!el.parentElement?.contains(hit) && !hit.closest(SEL);
      reachable = !!hit && (hit === el || el.contains(hit) || hit.closest("label")?.control === el || over);
    }
    const a = el.tagName === "A" ? el : null;
    controls.push({
      key: keyOf(el), tag: el.tagName.toLowerCase(), type: el.type || "", role: el.getAttribute("role") || "", text: textOf(el), edge: edges.includes(el),
      disabled: el.matches(":disabled") || el.getAttribute("aria-disabled") === "true", inScope: !modal || modal.contains(el), reachable,
      ids: ids(el), href: a ? a.href : "", external: !!a && new URL(a.href, location.href).origin !== location.origin, download: !!a?.hasAttribute("download"),
      selected: el.getAttribute("aria-selected"), error: errorBy(el),
      pressed: el.getAttribute("aria-pressed") ?? el.getAttribute("aria-expanded") ?? (el.type === "checkbox" || el.type === "radio" ? String(el.checked) : null),
      value: ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) && el.type !== "password" ? String(el.value).slice(0, 40) : null,
      options: el.tagName === "SELECT" ? [...el.options].filter((o) => !o.disabled).map((o) => o.value) : null,
      w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right),
    });
  }
  // what only says more while the pointer rests on it, no control of its own nor part of one
  const helped = [...document.querySelectorAll("[data-help]")].filter((el) => !edges.includes(el) && !el.closest(SEL) && el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
    && (!modal || modal.contains(el)) && inSight(el, el.getBoundingClientRect())).map((el) => ({ key: keyOf(el), text: textOf(el) || el.dataset.help.slice(0, 60) }));
  const html = document.documentElement;
  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const words = [], texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = texts.nextNode());) {
    const p = n.parentElement;
    if (!n.data.trim() || p.closest("#statusbar, #tip, script, style") || !p.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const line = range.getClientRects()[0];
    if (line && inSight(p, line)) words.push(n.data.trim());
  }
  const storage = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); storage[k] = hash(localStorage.getItem(k) || ""); } } catch { /* storage refused: none to read */ }
  const vars = {};
  // the app itself, not a page the browser shows in its place (one of its own errors, a page of the site's)
  const app = !!window.shellForTests;
  vars.stage = html.dataset.stage ?? null;
  vars.annotating = html.hasAttribute("data-annotating");
  vars.managing = html.dataset.mode === "data";
  try { vars.signedIn = Object.keys(localStorage).some((k) => /^rauntruth-\w+-sign-in$/.test(k) && !!JSON.parse(localStorage.getItem(k) || "null")?.user); } catch { /* unreadable record: the var unread */ }
  vars.online = !html.classList.contains("offline");
  const view = document.querySelector("#view");
  if (view?.dataset.view) vars.view = view.dataset.view;
  const image = window.shellForTests?.page?.get("image");
  if (view) { vars.stack = (image?.Z || 1) > 1; vars.shows3d = view.hasAttribute("data-v3"); }
  const kind = image ? { local: "local", preview: "preview", drive: "original" }[image.source?.kind] : "none";
  if (kind) vars.image = kind;
  const facts = { tagged: !!window.shellForTests?.page?.get("tags")?.tags?.length, gesture: !!document.querySelector("#image-hint-text")?.textContent,
    memoryUnread: !!window.st && window.st.heap == null, damaged: /[1-9]/.test(document.querySelector("#areas-damaged-count")?.textContent ?? ""),
    tiled: window.shellForTests?.tasks?.areas.count() != null,
    // who may manage the study, on an image with a common model
    lockable: document.querySelector("#open-setup")?.hidden === false && document.querySelector("#annotate-load-common")?.disabled === false };
  const notice = document.querySelector("#notice");
  if (notice) vars.notice = !notice.hidden;
  const focused = document.activeElement;
  // what lies past the window's right edge, the page scrolling sideways
  const wide = html.scrollWidth > html.clientWidth + 1;
  return {
    url: location.pathname + location.search + location.hash, title: document.title, html: { ...html.dataset }, classes: [...html.classList].sort(),
    status: document.querySelector("#status")?.textContent.trim().slice(0, 120) ?? null,
    notice: notice && !notice.hidden ? notice.textContent.replace(/\s+/g, " ").trim().slice(0, 160) : null,
    help: document.querySelector("#tip")?.checkVisibility() ? document.querySelector("#tip").textContent.replace(/\s+/g, " ").trim().slice(0, 200) : null,
    seen: hash(words.join("\n")), modal: modal ? keyOf(modal) : null, dialogs: dialogs.map(keyOf).sort(),
    open: [...document.querySelectorAll("details[open]")].filter((d) => d.checkVisibility()).map(keyOf).sort(),
    controls, helped, focus: { key: keyOf(focused), body: !focused || focused === document.body },
    overflow: wide ? { by: html.scrollWidth - html.clientWidth, past: [...document.querySelectorAll("body *")]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.right > html.clientWidth + 1 && r.width > 0 && e.checkVisibility(); }).slice(0, 5).map(keyOf) } : null,
    width: html.clientWidth, storage, vars, facts, app, study: (location.pathname.match(/^\/web\/([\w-]*)/) || [])[1] ?? null,
  };
});

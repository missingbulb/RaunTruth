// What a study's panel starts from in its frame (req/shell/study/sandbox/panels): its markup, drawn with the page's own
// sheets and in its theme, and as tall as its content; its hover help and its menus, which the page draws, as words; the
// parts of the image it asks for; its keys (panel_keys.js) and its tasks (panel_tasks.js). The study is given these
// beside what its logic is (library.js).
import { blockNeeds, holdNeeds } from "../../base/connection.js";
import { attrs, el, html, nodeOf, setHTML, trusted } from "../../base/dom.js";
import { focusReturn } from "../../base/focus_return.js";
import { cancellable, drag, whenCancellable } from "../../base/drag.js";
import { keptChildren } from "../../base/kept_children.js";
import { put, redraw, redrawHTML, replaceChanged, replaceChangedHTML } from "../../base/redrawn.js";
import { svgEl } from "../../base/svg.js";
import { isCounted } from "../../models/masked.js";
import { start as begin } from "./library.js";
import { panelKeys } from "./panel_keys.js";
import { panelTasks } from "./panel_tasks.js";
/** @import { Begun, StudyModule } from "./library.js" */
/** @import { Follows } from "./panel_keys.js" */

/** @typedef {{ root: Record<string, string>, css: string, algorithm: { key: string, title: string } | null, offline: boolean }} PageLook what of the page's look a panel follows: what its root says of it, the study's colours, the algorithm chosen, whether the network is gone */
/** @typedef {{ label: string, run(): void } | { label: string, why: string } | { note: string }} MenuLine */

/**
 * @param {MessagePort} port
 * @param {{ role: string, markup: string, sheets: readonly string[] }} part
 * @param {() => Promise<StudyModule> | null} study
 */
export function start(port, { role, markup, sheets }, study) {
  const theirs = el("style"), root = document.documentElement;
  document.head.append(...sheets.map((text) => el("style", { textContent: text })), theirs);
  setHTML(document.body, trusted(markup));
  const templates = new Map([...document.querySelectorAll("template")].map((t) => { t.remove(); return [t.dataset.template, t]; }));
  begin(port, { role }, study, (/** @type {Begun} */ { manifest, said, tell, ask, during, settled, failed }) => {
    // ---- its look
    let algorithm = /** @type {PageLook["algorithm"]} */ (null);
    /** @param {PageLook} look */
    const looks = (look) => {
      for (const [k, v] of Object.entries(look.root)) if (root.dataset[k] !== v) root.dataset[k] = v;
      for (const k of Object.keys(root.dataset)) if (!(k in look.root)) delete root.dataset[k];
      if (theirs.textContent !== look.css) theirs.textContent = look.css;
      algorithm = look.algorithm;
      root.classList.toggle("offline", look.offline);
      holdNeeds(document, look.offline);
    };
    blockNeeds(() => root.classList.contains("offline"));
    looks(/** @type {PageLook} */ (said.look));

    // ---- its height, none while the page does not show it
    let height = -1;
    const measure = () => {
      if (!root.clientWidth) return;
      const h = Math.ceil(document.body.getBoundingClientRect().height);
      if (h !== height) { height = h; tell("size", { h }); }
    };

    // ---- its help and its menus
    const boxOf = (/** @type {Element} */ e) => { const { x, y, width: w, height: h } = e.getBoundingClientRect(); return { x, y, w, h }; };
    let helped = /** @type {HTMLElement | null} */ (null);
    /** @param {EventTarget | null} at @param {boolean} [now] */
    const help = (at, now) => {
      const of = at instanceof Element ? /** @type {HTMLElement | null} */ (at.closest("[data-help]")) : null, to = of?.dataset.help ? of : null;
      if (to === helped) return;
      const by = boxOf(/** @type {Element} */ (to ?? helped));
      helped = to;
      tell("help", { by, text: (to?.dataset.help ?? "").slice(0, 2000), now: !!now });
    };
    document.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") help(e.target); });
    root.addEventListener("pointerleave", () => help(null));
    document.addEventListener("focusin", (e) => { if (/** @type {Element} */ (e.target).matches(":focus-visible")) help(e.target, true); });
    document.addEventListener("focusout", () => help(null));
    document.addEventListener("pointerup", (e) => { if (e.pointerType === "touch") help(e.target, true); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") help(null); }, true);
    // read by a screen reader as the element's description
    const described = () => { for (const e of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("[data-help]"))) if (e.ariaDescription !== e.dataset.help) e.ariaDescription = e.dataset.help ?? null; };

    /** @type {Map<string, () => void>} */
    const chosen = new Map();
    let tokens = 0, open = false;
    /** @param {Element | { x: number, y: number }} at @param {readonly MenuLine[]} items */
    const menu = (at, items) => {
      chosen.clear();
      const { x, y } = at instanceof Element ? { x: at.getBoundingClientRect().left, y: at.getBoundingClientRect().bottom } : at;
      open = items.length > 0;
      tell("menu", { at: { x, y }, items: items.map((item) => {
        if ("note" in item) return { note: item.note };
        if ("why" in item) return { label: item.label, why: item.why };
        const token = `m${++tokens}`;
        chosen.set(token, item.run);
        return { label: item.label, token };
      }) });
    };
    document.addEventListener("pointerdown", () => { help(null); if (open) menu({ x: 0, y: 0 }, []); }, true);

    /** @typedef {string | number | null | undefined} Cell */
    /** @type {readonly { key: string, label: string, suffix: string, linked?: boolean, head(): readonly Cell[], rows(): readonly (readonly Cell[])[] }[]} */
    let tables = [];

    let settings = Object.freeze(/** @type {Record<string, unknown>} */ (said.settings ?? {}));
    const keys = panelKeys({ manifest, said: /** @type {Follows} */ (said.keys), tell, settled });
    const tasks = panelTasks({ tell });
    whenCancellable(() => tell("cancels", { on: cancellable() }));
    // the panel changed by whatever hand: how tall it is, what of it can be pressed, what helps
    const changed = () => { measure(); keys.changed(); described(); if (helped && !helped.isConnected) help(null); };
    return {
      handlers: { ...keys.handlers, ...tasks.handlers, look: looks,
        /** @param {{ key: string }} p */
        "table.rows"({ key }) { const t = tables.find((x) => x.key === key); return { rows: t ? [t.head(), ...t.rows()] : [] }; },
        /** @param {{ token: string }} p */
        "menu.run"({ token }) { const run = chosen.get(token); chosen.clear(); open = false; run?.(); } },
      given: {
        $: (/** @type {string} */ selector) => document.querySelector(selector),
        el, html, attrs, setHTML, nodeOf, svg: svgEl, kept: keptChildren, put, redraw, redrawHTML, replaceChanged, replaceChangedHTML,
        // a fresh copy of the content of the <template data-template="name"> its markup holds
        template(/** @type {string} */ name) {
          const t = templates.get(name);
          if (!t) throw new Error(`the panel has no template "${name}"`);
          return document.importNode(t.content, true);
        },
        // what the study's image browser asks of the shell, which draws the dialog's rows
        browser: Object.freeze({
          link: (/** @type {string} */ text) => during(ask("browser.link", { text })),
          show: (/** @type {readonly string[]} */ trail) => during(ask("browser.show", { trail: [...trail] })),
          up: (/** @type {string} */ ref) => during(ask("browser.up", { ref })),
        }),
        menu, tasks: tasks.api, submitTruth: tasks.submit, actions: keys.api,
        algorithm: Object.freeze({ get key() { return algorithm?.key; }, get title() { return algorithm?.title; } }),
        // the numbers of the Summary's download, {over, rows}, or null for none
        summary: Object.freeze({ set: (/** @type {object | null} */ summary) => tell("summary", { summary }) }),
        // the study's own tables beside it, [{key, label, suffix, head(), rows(), linked}], read as one is saved, linked: by its link here alone; null for none
        tables: Object.freeze({ set(/** @type {typeof tables | null} */ list) { tables = list ?? []; tell("tables", { tables: tables.map(({ key, label, suffix, linked = false }) => ({ key, label, suffix, linked })) }); },
          // one of them saved, on the user's press
          save(/** @type {string} */ key) { tell("table.save", { key }); } }),
        // the study's own settings, kept in this browser between visits (its study.json's keeps): as they are, and as they are to be
        settings: Object.freeze({ get: () => settings, set(/** @type {Record<string, unknown>} */ now) { settings = Object.freeze({ ...now }); tell("keep", { settings }); } }),
        // whether a point is in what the summary counts, page.mask of the watched state
        isCounted,
        // a pointer pressed on el, its moves and its release the drag's until Escape, which this part is to hear
        /** @type {typeof drag} */
        drag: (at, down, does) => { focus(); drag(at, down, does); },
        // what is drawn of the image in box, [x0, y0, x1, y1], as an ImageBitmap w by h pixels large; null with no image drawn
        /** @type {(box: readonly number[], size: { w: number, h: number, smooth?: boolean }) => Promise<ImageBitmap | null>} */
        crop: async (box, { w, h, smooth = true }) => /** @type {{ picture?: ImageBitmap }} */ (await ask("crop", { box: [...box], w, h, smooth })).picture ?? null,
        // the image brought to a box, filling this much of the view, to a point, or whole again
        view: Object.freeze({ frame: (/** @type {readonly number[]} */ box, /** @type {number} */ fill) => tell("view", { box: [...box], ...(fill === undefined ? {} : { fill }) }),
          focus: (/** @type {number} */ x, /** @type {number} */ y) => tell("view", { at: { x, y } }), fit: () => tell("view", { whole: true }),
          // the model over the image, a stack in 3D, with none of the view's keys on
          plain: () => tell("view", { plain: true }) }),
      },
      mounted() {
        focusReturn();
        new ResizeObserver(changed).observe(document.body);
        new MutationObserver(changed).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
        // what a press or a choice changes with no change of the document
        for (const type of ["click", "change"]) document.addEventListener(type, () => queueMicrotask(changed));
        try { changed(); } catch (e) { failed(e); }
      },
    };
  });
}

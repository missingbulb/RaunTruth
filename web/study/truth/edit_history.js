// The Edit History window (req/shell/ground-truth/history): the action log of the image open as a list floating over the
// image, newest on top, a dot at the current state, what was undone above it; a click goes to a row and a hover rings
// its item on the image. What the Common Model holds folds into one row, its times blue, and the edits only on this device
// have orange times (req/shell/ground-truth/shared). It reads the log and the study's `describe` and `where` and changes
// nothing but the log's place, through the session's goto. Its switch, a button in the toolbar, is remembered on this device.
"use strict";
import { put, replaceChanged } from "../../base/redrawn.js";
import { addTips } from "../../base/tips.js";
import { once } from "../../models/truth_actions.js";
/** @import { GtAction, Soon } from "../../models/truth_actions.js" */
/** @import { Box } from "../study_contract.js" */
/** @import { Query } from "../../shell/page.js" */
/** @import { ActionLog } from "./truth_history.js" */
/** @typedef {{ring(box: Box | null, opts?: {pan?: boolean}): void, inView(box: Box): boolean}} RingViewer */
/** @typedef {{kind: "row", cls: string[], what: string, when: string, at: string, by?: string, dot: boolean, i: number, a: GtAction, go: number | null, title?: string, key?: string, group?: boolean, open?: boolean, tone?: "shared" | "local", back?: boolean, count?: string}} RowItem */
/** @typedef {{kind: "rule", cls: string[], what: string, at?: undefined, i?: undefined} | {kind: "mark", cls: string[], what: string, at?: undefined, i?: undefined}} Rule */
/** @typedef {{closest?(selector: string): HTMLElement | null}} Closest */
/** @typedef {RowItem | Rule} Row */

// whether the window shows, "on" once its button was pressed, for the visit alone: the tab's own storage, gone with the tab
const SHOWN = "rauntruth-gt-history";
const visit = {
  get: () => { try { return sessionStorage.getItem(SHOWN); } catch { return null; } },
  /** @param {string} v */
  set: (v) => { try { sessionStorage.setItem(SHOWN, v); } catch { /* no storage */ } },
};

/** @param {number} n */
const pad = (n) => String(n).padStart(2, "0");
/** @param {string} iso */
const clock = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** @param {GtAction} a */
const isUser = (a) => a.type !== "open" && a.type !== "run" && a.type !== "base";
/** @param {string} iso */
const dayOf = (iso) => { const d = new Date(iso); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const DAY = 86400000;
// the rows' heights are fixed, so a long list can be drawn by what is in view
const ROW = 26, RULE = 22, MANY = 1000;

/**
 * @param {number} day
 * @param {number} today
 */
function dayName(day, today) {
  if (day === today) return "Today";
  if (day === today - DAY) return "Yesterday";
  return new Date(day).toLocaleDateString(undefined, { day: "numeric", month: "short", year: new Date(day).getFullYear() === new Date(today).getFullYear() ? undefined : "numeric" });
}

// log(): the session's action log, or null; describe(action, count) and where(action): the study's of each; viewer(): the viewer, for the
// ring; shown(): whether the tagger tags now and the image has a run or a base; goto(n): the session's; shared(): how many of
// the log's first actions the Common Model holds
/**
 * @param {object} deps
 * @param {Query} deps.$
 * @param {() => ActionLog | null} deps.log
 * @param {(a: GtAction, count?: number) => string} deps.describe
 * @param {(a: GtAction) => Soon<Box | null>} deps.where
 * @param {() => RingViewer | null} deps.viewer
 * @param {() => boolean} deps.shown
 * @param {(n: number) => unknown} deps.goto  settled once it is there
 * @param {() => number} deps.shared
 */
export function editHistory({ $, log, describe, where, viewer, shown, goto, shared }) {
  const win = $("#edit-history"), list = $("#eh-list");
  let switchedOn = visit.get() === "on";
  const unfolded = new Set();
  let built = /** @type {Row[]} */ ([]), windowed = false;

  /** @type {(a: GtAction, count: number) => string} */
  const text = (a, count) => { try { return describe(a, count) || a.type; } catch { return a.type; } };

  // the rows, newest first: [{kind: "row" | "rule" | "mark", cls, what, when, title, go, at, dot, fold}]; go is the number of
  // actions in force when the row is clicked, at the action whose item hover rings
  function rows() {
    const lg = /** @type {ActionLog} */ (log());
    const acts = lg.actions, undone = lg.undone, floor = lg.floor, dead = lg.dead, cur = acts.length - 1;
    const seq = [...acts, ...undone], common = shared();
    /** @type {Row[]} */
    const out = [];
    /** @param {number} i */
    const classes = (i) => [i > cur ? "undone" : "", i === cur ? "here" : "", i <= floor ? "floor" : "", i < dead && seq[i].type !== "open" ? "dead" : ""].filter(Boolean);
    /** @type {(i: number, extra?: Partial<RowItem>) => RowItem} */
    const one = (i, extra = {}) => {
      const a = seq[i];
      const row = /** @type {RowItem} */ ({ kind: "row", i, a, cls: classes(i), when: clock(a.at), at: a.at, by: a.by, go: i + 1 > floor ? i + 1 : null, dot: i === cur });
      if (a.type === "open") { row.what = "Image opened"; row.go = null; }
      else if (a.type === "run") {
        const d = text(a, 1);
        row.what = d && d !== "run" ? `Algorithm ran: ${d}` : "Algorithm ran";
      }
      else if (a.type === "base") {
        const f = /** @type {{note?: string, tagger?: string, created?: string}} */ (a.from || {});
        row.what = f.note ? `Ground truth from ${f.note}, no history`
          : f.tagger || f.created ? `Ground truth by ${[f.tagger, f.created && f.created.replace("T", " ").slice(0, 16)].filter(Boolean).join(", ")}, no history` : "Ground truth as stored, no history";
        row.title = row.what;
      } else {
        row.what = text(a, 1);
      }
      if (i < dead) { row.go = null; if (a.type !== "open") row.title = "earlier history, not replayable in this version"; }
      if (i < common) row.tone = "shared"; else if (isUser(a)) row.tone = "local";
      return Object.assign(row, extra);
    };
    // the actions in force that fold: consecutive, of one type, taken whole by the current run's replay
    /** @param {number} i */
    const foldable = (i) => i > Math.max(floor, dead) && i <= cur && i >= common && isUser(seq[i]);
    // the Common Model's own edits, consecutive, between the runs and bases that stand apart
    /** @param {number} i */
    const held = (i) => i > Math.max(floor, dead) && i < common && isUser(seq[i]);
    /** @type {({i: number, group?: undefined, common?: boolean} | {group: [number, number], i?: undefined, common?: boolean})[]} */
    const items = []; // in time order
    for (let i = 0; i < seq.length; i++) {
      if (held(i)) {
        let j = i;
        while (held(j + 1)) j++;
        items.push({ group: [i, j], common: true }); i = j; continue;
      }
      if (foldable(i)) {
        let j = i;
        while (j + 1 <= cur && foldable(j + 1) && seq[j + 1].type === seq[i].type) j++;
        if (j > i) { items.push({ group: [i, j] }); i = j; continue; }
      }
      items.push({ i });
    }
    /** @type {RowItem[]} */
    const flat = [];
    for (const it of items.reverse()) {
      if (it.i !== undefined) { flat.push(one(it.i)); continue; }
      const [a, b] = it.group, n = b - a + 1;
      if (it.common) {
        const key = `common@${seq[a].at}`, open = unfolded.has(key), at = cur >= a && cur <= b;
        flat.push({ kind: "row", key, group: true, open, i: b, a: seq[b], cls: ["group", "shared", ...(at && !open ? ["here"] : []), ...(b > cur ? ["undone"] : [])],
          dot: at && !open, what: "Common Model", count: ` · ${n} edit${n === 1 ? "" : "s"}`, when: clock(seq[b].at), at: seq[b].at, go: b + 1, tone: "shared", back: true });
        if (open) for (let k = b; k >= a; k--) flat.push(one(k, { cls: ["member", ...(k === cur ? ["here"] : []), ...(k > cur ? ["undone"] : [])], dot: k === cur }));
        continue;
      }
      const key = `${seq[a].type}@${seq[a].at}`;
      const first = clock(seq[a].at), last = clock(seq[b].at);
      /** @type {RowItem} */
      const head = { kind: "row", key, group: true, open: unfolded.has(key), i: b, a: seq[b], cls: ["group", ...(b === cur ? ["here"] : [])], dot: b === cur && !unfolded.has(key),
        what: text(seq[b], n), when: first === last ? first : `${first}–${last}`, at: seq[b].at, by: seq[b].by, go: b + 1 };
      if (head.open) { head.cls = ["group"]; flat.push(head); for (let k = b; k >= a; k--) flat.push(one(k, { cls: ["member", ...(k === cur ? ["here"] : [])], dot: k === cur })); }
      else flat.push(head);
    }
    // rules between days, and a grey line where an earlier history was set aside
    const today = dayOf(new Date().toISOString());
    let day = /** @type {number | null} */ (null), first = true;
    for (const r of flat) {
      const d = r.at ? dayOf(r.at) : day;
      if (r.at && (d !== day) && !r.cls.includes("member") && (d !== today || !first)) { out.push({ kind: "rule", cls: ["day"], what: dayName(/** @type {number} */ (d), today) }); }
      if (r.at && !r.cls.includes("member")) { day = d; first = false; }
      out.push(r);
      if (r.a?.type === "base" && r.i === dead && seq.slice(0, dead).some((x) => x.type !== "open"))
        out.push({ kind: "mark", cls: ["mark"], what: "Earlier history, not replayable in this version" });
    }
    return out;
  }

  /** @param {Row} r */
  const li = (r) => {
    const el = document.createElement("li");
    el.className = r.cls.join(" ");
    if (r.kind === "rule" || r.kind === "mark") { el.textContent = r.what; return el; }
    if (r.i !== undefined) el.dataset.i = String(r.i);
    if (r.go != null) { el.dataset.go = String(r.go); el.tabIndex = 0; el.classList.add("go"); }
    if (r.title) el.dataset.help = r.title;
    const dot = document.createElement("span"); dot.className = "dot"; dot.textContent = r.dot ? "●" : "";
    const what = document.createElement("span"); what.className = "what"; what.textContent = r.what;
    if (r.count) { const count = document.createElement("span"); count.className = "count"; count.textContent = r.count; what.append(count); }
    const when = document.createElement("span"); when.className = "when"; when.textContent = r.when;
    const by = r.by ? `by ${r.by}` : "";
    if (r.tone) when.classList.add(r.tone);
    const help = r.tone === "local" ? ["Local edit, only on this device", by] : r.tone === "shared" ? ["In the Common Model", by] : [by];
    if (help.some(Boolean)) when.dataset.help = help.filter(Boolean).join(", ");
    const parts = [];
    if (!r.group) parts.push(dot);
    else {
      const chev = document.createElement("button");
      chev.type = "button"; chev.className = "eh-fold"; chev.dataset.key = r.key; chev.dataset.log = "fold"; chev.setAttribute("aria-expanded", String(r.open));
      chev.setAttribute("aria-label", r.open ? "Fold these actions" : "Unfold these actions"); chev.textContent = r.open ? "▾" : "▸";
      parts.push(chev);
    }
    parts.push(when, what);
    if (r.back) { const back = document.createElement("span"); back.className = "back"; back.textContent = "Go back"; parts.push(back); }
    el.append(...parts);
    return el;
  };

  // the rows in view, with a spacer for each stretch not drawn; the current row always drawn, where it is, so it pins to
  // the edge of the list while the list is scrolled away from it
  function draw() {
    const heights = built.map((r) => (r.kind === "rule" ? RULE : ROW));
    const total = heights.reduce((a, b) => a + b, 0);
    windowed = built.length > MANY;
    if (!windowed) { replaceChanged(list, ...built.map(li)); return; }
    const top = list.scrollTop, bottom = top + (list.clientHeight || 400);
    let y = 0; /** @type {Set<number>} */ const keep = new Set();
    built.forEach((r, k) => { if (y + heights[k] >= top - 4 * ROW && y <= bottom + 4 * ROW) keep.add(k); if (r.cls.includes("here")) keep.add(k); y += heights[k]; });
    /** @type {HTMLLIElement[]} */ const out = []; let gap = 0;
    const spacer = () => { if (gap) { const s = document.createElement("li"); s.className = "spacer"; s.style.height = `${gap}px`; out.push(s); gap = 0; } };
    built.forEach((r, k) => { if (keep.has(k)) { spacer(); out.push(li(r)); } else gap += heights[k]; });
    spacer();
    replaceChanged(list, ...out);
    list.dataset.total = String(total);
  }

  function paint() {
    const lg = log(), on = shown();
    put(win, { hidden: !on || !switchedOn });
    put($("#history-btn"), { hidden: !on, attrs: { "aria-pressed": String(switchedOn) } });
    if (!on || !lg) { built = []; list.replaceChildren(); put($("#eh-count"), { textContent: "" }); viewer()?.ring?.(null); return; }
    put($("#eh-count"), { textContent: `· ${lg.count}` });
    if (win.hidden) return;
    built = rows();
    draw();
  }

  /** @param {boolean} on */
  const setSwitch = (on) => { switchedOn = on; visit.set(on ? "on" : "off"); paint(); };
  $("#history-btn").onclick = () => setSwitch(!switchedOn);
  // the ✕ goes with the window, so the keyboard goes to the button that shows it again
  $("#eh-close").onclick = () => { setSwitch(false); $("#history-btn").focus(); };
  list.addEventListener("scroll", () => { if (windowed) draw(); });

  /** @type {(e: Event) => HTMLElement | null | undefined} */
  const rowOf = (e) => /** @type {Closest} */ (e.target).closest?.("#eh-list > li");
  /** @type {(el: HTMLElement) => Soon<Box | null>} */
  const boxOf = (el) => {
    const lg = /** @type {ActionLog} */ (log()), a = [...lg.actions, ...lg.undone][+/** @type {string} */ (el?.dataset.i)];
    if (!a || a.type === "open" || a.type === "run" || a.type === "base") return null;
    try { return where(a); } catch { return null; }
  };
  // what was rung last, or asked to be: a study's answer that comes after another is asked for rings nothing
  let ringing = 0;
  // and what a click goes to, which the row redrawn under the pointer meanwhile does not call off
  let going = 0;
  const OFF = "Off screen — click to go there";
  list.addEventListener("mouseover", (e) => {
    const el = rowOf(e), mine = ++ringing;
    once(el ? boxOf(el) : null, (box) => {
      if (mine !== ringing) return;
      const off = !!box && viewer()?.inView && !/** @type {RingViewer} */ (viewer()).inView(box);
      if (el && off && el.dataset.help !== OFF) { el.dataset.was = el.dataset.help ?? ""; el.dataset.help = OFF; }
      else if (el && !off && el.dataset.help === OFF) { if (el.dataset.was) el.dataset.help = el.dataset.was; else delete el.dataset.help; delete el.dataset.was; }
      viewer()?.ring?.(off ? null : box);
    });
  });
  list.addEventListener("mouseleave", () => { ringing++; viewer()?.ring?.(null); });
  list.addEventListener("click", (e) => {
    const chev = /** @type {Closest} */ (e.target).closest?.(".eh-fold");
    if (chev) { const k = chev.dataset.key; if (unfolded.has(k)) unfolded.delete(k); else unfolded.add(k); built = rows(); draw(); return; }
    const el = rowOf(e);
    if (!el || el.dataset.go === undefined) return;
    const mine = ++going;
    once(once(goto(+el.dataset.go), () => boxOf(el)), (box) => { if (mine === going) { ringing++; viewer()?.ring?.(box, { pan: true }); } });
  });
  list.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && /** @type {HTMLElement} */ (e.target).matches?.("#eh-list > li.go")) { e.preventDefault(); /** @type {HTMLElement} */ (e.target).click(); } });

  return { paint };
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 12, for: "taggers", title: "Going back in time", text: "Edit History lists every edit, the Common Model's in blue and this device's in orange; click a row to go back to it.", needs: ["annotating"], demo: "history" },
]);

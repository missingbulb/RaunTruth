// The site's version in the status bar, on both pages (req/shell/version-history, req/shell/site/out-of-date): the release stamps it into the page's <meta name="version">;
// it lights up once a newer one is published, opens the version history, and after an update a bubble points at it. readJSON and
// writeJSON: the page's settings, under the key that follows the user, and noteJSON those the page writes by itself; calls, the page's network calls.
"use strict";
import { work } from "../base/pending.js";
import { every } from "../base/pacing.js";
import { popup } from "../base/placement.js";
import { CONNECTION } from "../base/connection.js";
import { SEEN_VERSION, UPDATE_BUBBLE } from "../base/follows.js";
/** @import { Query } from "./page.js" */
/** @import { NetworkCalls } from "./network_calls.js" */

// a release the version history names, newest first in its file: each change its words, or its words and the tips of
// the empty viewer that teach it
/** @typedef {{ version: string, changes: (string | { text: string, tips: number[] })[] }} Release */

// tips: the page's tips, where it draws them, a change's link opening one (req/shell/version-history)
/**
 * @param {{ $: Query, calls: NetworkCalls, readJSON: (key: string, fallback: null) => unknown, writeJSON: (key: string, value: unknown) => void, noteJSON: (key: string, value: unknown) => void,
 *   tips?: { has: (n: number) => boolean, open: (n: number) => void } }} deps
 * @returns {string} the page's version
 */
export function siteVersion({ $, calls, readJSON, writeJSON, noteJSON, tips }) {
  const VERSION = $("#site-version").title.replace(/^version /, "");
  $("#sb-version").textContent = "v" + VERSION;
  // every 5 minutes while the tab is shown, compare this page's version with the one now published; a newer one
  // lights up the version box, which then reloads the page when clicked
  {
    const v = $("#sb-version");
    const check = work.counting("the published version read", async () => {
      try {
        const html = await (await fetch(location.pathname, { cache: "no-store" })).text();
        const live = ((html.match(/id="site-version" title="version ([^"]*)"/) || [])[1]);
        if (!live || live === VERSION || v.classList.contains("stale")) return;
        v.classList.add("stale"); v.textContent = "Refresh for v" + live;
        v.dataset.help = `This page is v${VERSION}; v${live} is out. Click to refresh.`;
      } catch { /* offline: try again next time */ }
    });
    every(5 * 60 * 1000, check);
    addEventListener(CONNECTION, (e) => { if (e.detail.online) check(); });
  }

  // Version history: the version box opens it; after an update, a bubble points at the box
  /** @param {string} version */
  const build = (version) => Number(String(version).split(".").pop());
  /** @param {string} version */
  const releaseDay = (version) => { // the middle part is years since 2025, then month and day
    const m = String(version).split(".")[1]?.match(/^(\d+)(\d\d)(\d\d)$/);
    return m ? new Date(Date.UTC(2025 + Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  };
  /** @type {Promise<Release[]> | null} */
  let historyLoad = null;
  /** @returns {Promise<Release[]>} */
  const loadHistory = () => historyLoad ||= work.during(calls.during("site", "the version history", () => fetch("version_history.json", { cache: "no-cache" }))
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }), "the version history read");
  /** @param {string | null} since */
  async function showHistory(since) {
    const list = $("#history-list");
    list.textContent = "Loading…";
    /** @type {HTMLInputElement} */ ($("#history-bubble-off")).checked = !!readJSON(UPDATE_BUBBLE, null);
    /** @type {HTMLDialogElement} */ ($("#history-dlg")).showModal();
    let releases;
    try { releases = await loadHistory(); } catch { historyLoad = null; list.textContent = "The version history could not be loaded. Please try again later."; return; }
    list.replaceChildren();
    if (since) list.append(Object.assign(document.createElement("p"), { className: "since", textContent: `New since v${since}, the version you saw last:` }));
    for (const r of releases) {
      const sec = document.createElement("section"), h = document.createElement("h3"), ul = document.createElement("ul");
      h.append("v" + r.version);
      const day = releaseDay(r.version);
      if (day) h.append(Object.assign(document.createElement("span"), { className: "date", textContent: day.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) }));
      if (since && build(r.version) > build(since)) h.append(Object.assign(document.createElement("span"), { className: "tag", textContent: "New" }));
      for (const c of r.changes) {
        const li = Object.assign(document.createElement("li"), { textContent: typeof c === "string" ? c : c.text });
        if (typeof c !== "string" && tips) {
          const { has, open } = tips;
          for (const n of c.tips.filter(has)) li.append(" ", Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: `Tip #${n}`, onclick: () => open(n) }));
        }
        ul.append(li);
      }
      sec.append(h, ul); list.append(sec);
    }
  }
  {
    const v = $("#sb-version"), bubble = $("#whats-new");
    popup(bubble, { anchor: v, side: "top", align: "end", gap: 10 });
    const seen = /** @type {string | null} */ (readJSON(SEEN_VERSION, null));
    const dismiss = () => { bubble.hidden = true; noteJSON(SEEN_VERSION, VERSION); };
    v.onclick = () => {
      if (v.classList.contains("stale")) return location.reload();
      const since = bubble.hidden ? null : seen;
      if (!bubble.hidden) dismiss();
      showHistory(since);
    };
    $("#whats-new-open").onclick = () => { dismiss(); showHistory(seen); };
    $("#whats-new-x").onclick = dismiss;
    $("#history-bubble-off").onchange = () => writeJSON(UPDATE_BUBBLE, /** @type {HTMLInputElement} */ ($("#history-bubble-off")).checked);
    // a first visit has nothing to compare with, and a user who turned the bubble off is never pointed at the history
    if (!seen || readJSON(UPDATE_BUBBLE, null)) { if (seen !== VERSION) noteJSON(SEEN_VERSION, VERSION); }
    else if (seen !== VERSION && build(VERSION) > build(seen)) {
      // only an update that changed something the history names earns the bubble
      loadHistory().then((releases) => {
        if (!releases.some((r) => build(r.version) > build(seen))) return noteJSON(SEEN_VERSION, VERSION);
        $("#whats-new-open").textContent = `Click here to see what was updated since v${seen}.`;
        bubble.hidden = false;
      }).catch(() => { historyLoad = null; /* no history to point at: ask again on the next visit */ });
    }
  }
  return VERSION;
}

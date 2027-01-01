// Literature (req/setup/literature): Study Setup's list of the papers in the study's Literature folder in the store, each beside the
// repo's summary of it, and the summaries no paper there pairs with, a line said only where something is amiss. The folder is listed when
// the page asks, and not before; the summaries are the site's own list of them.
"use strict";
import { work } from "../base/pending.js";
import { el } from "../base/dom.js";
import { redraw } from "../base/redrawn.js";
/** @import { Query } from "../shell/page.js" */
/** @import { NetworkCalls } from "../shell/network_calls.js" */
/** @import { StudyPlace } from "../shell/study_stage.js" */
/** @import { RootReader } from "../storage/study_root.js" */

/**
 * The repo's summary of a paper, as the site lists it: its file, its heading and the paper it names
 * @typedef {{ file: string, title: string, paper?: string | null }} LiteratureSummary
 */
/**
 * A paper in the Literature folder, beside its summary
 * @typedef {{ id: string, name: string, summary: LiteratureSummary | null }} Paper
 */

const stem = (/** @type {string} */ name) => String(name).replace(/\.[^.]*$/, "").normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().normalize("NFC").toLowerCase() === b.trim().normalize("NFC").toLowerCase();

// files: [{id, name}] of the folder; summaries: [{file, title, paper}]. {papers: [{id, name, summary | null}] by name, orphans: the
// summaries no file pairs with}: a summary's named paper first, else the two file names alike once reduced to letters and digits
/**
 * @param {readonly { id: string, name: string }[]} files
 * @param {readonly LiteratureSummary[]} summaries
 * @returns {{ papers: Paper[], orphans: LiteratureSummary[] }}
 */
export function paired(files, summaries) {
  /** @type {Set<LiteratureSummary>} */
  const taken = new Set();
  const papers = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((f) => {
    const summary = summaries.find((s) => s.paper && same(s.paper, f.name)) || summaries.find((s) => stem(s.file) === stem(f.name)) || null;
    if (summary) taken.add(summary);
    return { id: f.id, name: f.name, summary };
  });
  return { papers, orphans: summaries.filter((s) => !taken.has(s)) };
}

// $: the page's selector; reader, place: the store's reads and the study's place in it; calls: the page's calls shown; study(): the id of
// the code of the study on show; summariesAt: the address of the site's list of summaries; linkOf(id): a file's address in the store
/**
 * @param {{ $: Query, reader: RootReader, place: StudyPlace, calls: NetworkCalls, study: () => string | null, summariesAt: URL, linkOf: (id: string) => string }} deps
 */
export function setupLiterature({ $, reader, place, calls, study, summariesAt, linkOf }) {
  const list = $("#literature-papers"), orphans = $("#literature-orphans"), msg = $("#literature-msg");
  const say = (/** @type {string} */ t) => { msg.textContent = t; };
  /** @type {Record<string, LiteratureSummary[]> | null} */
  let listed = null;
  /** @returns {Promise<LiteratureSummary[]>} */
  const summaries = work.counting("the literature's summaries read", async () => {
    if (!listed) {
      try { const r = await fetch(summariesAt, { cache: "no-cache" }); listed = r.ok ? await r.json() : {}; } catch { listed = {}; }
    }
    return /** @type {Record<string, LiteratureSummary[]>} */ (listed)[/** @type {string} */ (study())] || [];
  });

  async function show() {
    orphans.hidden = true; redraw($("#literature-summaries")); say("");
    const slot = calls.fill(list, "store", "the Literature folder");
    try {
      const [folder, known] = await Promise.all([place.literature(), calls.during("site", "the summaries", summaries)]);
      const files = folder ? (await reader.all(folder)).filter((f) => !f.folder) : [];
      if (!slot.done()) return;
      const { papers, orphans: alone } = paired(files, known);
      redraw(list, ...papers.map((p) => {
        const li = document.createElement("li"), a = el("a", { className: "name" }, p.name);
        a.href = linkOf(p.id); a.target = "_blank"; a.rel = "noopener";
        li.append(a, ...(p.summary ? [el("span", { className: "of" }, p.summary.title), el("span", { className: "has yes" }, "summary")] : [el("span", { className: "has no" }, "no summary in the repo")]));
        return li;
      }));
      redraw($("#literature-summaries"), ...alone.map((s) => { const li = document.createElement("li"); li.append(el("span", { className: "name" }, s.title), el("span", { className: "of" }, s.paper || s.file)); return li; }));
      orphans.hidden = !alone.length;
      say(!folder ? "The study's root has no Literature folder." : !papers.length ? "The Literature folder holds no file."
        : known.length ? "" : "The site lists no summary for this study.");
    } catch (e) {
      if (slot.failed(e)) say(`The Literature folder could not be read: ${/** @type {Error} */ (e).message}`);
    }
  }
  return { show };
}

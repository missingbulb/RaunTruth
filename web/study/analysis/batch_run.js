// Batch run (req/shell/batch): an item of the avatar menu, for whoever may save a model, opening a dialog that lists the study's
// images as Open Image lists them, flat by name, each picked by a checkbox. Run runs the study's analysis on each picked
// image, as the page's user runs it (the shell's batchRunner), and saves the result as the image's model where it has none; an image
// with a model is left as it is, so a run stopped for any reason goes on from where it was.
"use strict";
import * as tf from "../../models/truth_folders.js";
import { byName, isHidden } from "../../formats/tags.js";
import { work } from "../../base/pending.js";
import { redraw } from "../../base/redrawn.js";
/** @import { StudyAlgorithm } from "../study_contract.js" */
/** @import { ModelDoc } from "../../models/model_file.js" */
/** @import { StoreSource } from "../../storage/drive.js" */
/** @import { store } from "../../storage/storage.js" */
/** @import { studyPlace, IndexImage } from "../../storage/study_root.js" */
/** @import { Account } from "../../shell/account.js" */
/** @import { NetworkCalls } from "../../shell/network_calls.js" */
/** @import { Query } from "../../shell/page.js" */
/**
 * @typedef {object} BatchRunner
 * @property {() => Promise<readonly StudyAlgorithm[]>} list
 * @property {(source: StoreSource, algorithm: string | null, signal: AbortSignal) => Promise<ModelDoc>} run
 */
/** @typedef {{status?: number, message?: string} | null | undefined} Failure */

// $, esc: the page's selector and escaping; runner: the shell's batchRunner; remote, account, place: the store, the sign-in and the
// study's place in it; may(): whether the user may run it now (saves models, the stage opens it, the study can be run); manager():
// whether they see the images the study hides; status(text): the page's line; calls: the page's calls to other servers
/**
 * @param {object} deps
 * @param {Query} deps.$
 * @param {(text: string) => string} deps.esc
 * @param {BatchRunner} deps.runner
 * @param {typeof store} deps.remote
 * @param {Account} deps.account
 * @param {ReturnType<typeof studyPlace>} deps.place
 * @param {() => boolean} deps.may
 * @param {() => boolean} deps.manager
 * @param {(text: string) => void} deps.status
 * @param {NetworkCalls} deps.calls
 */
export function batchRun({ $, esc, runner, remote, account, place, may, manager, status, calls }) {
  const item = $("#open-batch-run"), dlg = /** @type {HTMLDialogElement} */ ($("#batch-run-dlg")), list = $("#batch-run-list"), msg = $("#batch-run-msg"), go = /** @type {HTMLButtonElement} */ ($("#batch-run-go")), close = /** @type {HTMLButtonElement} */ ($("#batch-run-close"));
  // the images listed, [{id, name, folder, sha}]; the file names of the study's images, by folder; the ids picked; the run under way
  // (its abort); what each image came to, by id
  let images = /** @type {IndexImage[]} */ ([]), namesIn = /** @type {Map<string, string[]>} */ (new Map()), picked = /** @type {Set<string>} */ (new Set()), running = /** @type {AbortController | null} */ (null), came = /** @type {Map<string, string>} */ (new Map()), epoch = 0;
  /** @type {(t: string, err?: boolean) => void} */
  const say = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };
  /** @type {(n: number, w: string) => string} */
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  $("#user-menu").addEventListener("toggle", () => { item.hidden = !may(); });

  function draw() {
    for (const b of list.querySelectorAll("input")) b.disabled = !!running;
    for (const box of list.querySelectorAll(".batch-group")) {
      const ids = [.../** @type {NodeListOf<HTMLInputElement>} */ (box.querySelectorAll("input.pick"))].map((b) => /** @type {string} */ (b.dataset.id)), on = ids.filter((id) => picked.has(id)).length;
      const all = /** @type {HTMLInputElement} */ (box.querySelector("input.pick-group"));
      all.checked = !!ids.length && on === ids.length; all.indeterminate = on > 0 && on < ids.length;
    }
    for (const b of /** @type {NodeListOf<HTMLInputElement>} */ (list.querySelectorAll("input.pick"))) {
      b.checked = picked.has(/** @type {string} */ (b.dataset.id));
      /** @type {HTMLElement} */ (/** @type {HTMLLabelElement} */ (b.closest("label")).querySelector(".came")).textContent = came.get(/** @type {string} */ (b.dataset.id)) || "";
    }
    go.textContent = running ? "Stop" : "Run";
    go.disabled = !running && !picked.size;
    close.disabled = !!running;
  }

  // the study's index read now, by name, less what its rules hide but to a study owner
  async function readImages() {
    const mine = ++epoch;
    list.replaceChildren(); say("Reading the study's images…");
    let ix;
    try { ix = await calls.during("store", "the study's images", () => place.index()); } catch (e) { if (mine === epoch) say(`The study's images could not be read: ${/** @type {Error} */ (e).message || e}`, true); return; }
    if (mine !== epoch) return;
    const hide = ix?.hide || [];
    namesIn = new Map();
    for (const im of ix?.images || []) namesIn.set(im.folder, [...(namesIn.get(im.folder) ?? []), im.name]);
    images = (ix?.images || []).filter((im) => manager() || !isHidden(im.tags || [], hide));
    picked = new Set([...picked].filter((id) => images.some((im) => im.id === id)));
    redraw(list, ...(images.length ? [{ label: "All images", items: byName(images) }] : []).map((g) => {
      const box = Object.assign(document.createElement("fieldset"), { className: "batch-group" });
      box.innerHTML = `<legend><label><input type="checkbox" class="pick-group" autocomplete="off"> ${esc(g.label)} <span class="dim">(${g.items.length})</span></label></legend>` +
        g.items.map((im) => `<label class="batch-image"><input type="checkbox" class="pick" autocomplete="off" data-id="${esc(im.id)}"><span class="name">${esc(im.name)}</span><span class="came dim"></span></label>`).join("");
      /** @type {HTMLInputElement} */ (box.querySelector("input.pick-group")).onchange = (e) => {
        // the group standing on the page: a redraw keeps it and drops the one made here
        const shown = /** @type {Element} */ (/** @type {Element} */ (e.target).closest("fieldset"));
        for (const b of /** @type {NodeListOf<HTMLInputElement>} */ (shown.querySelectorAll("input.pick"))) if (/** @type {HTMLInputElement} */ (e.target).checked) picked.add(/** @type {string} */ (b.dataset.id)); else picked.delete(/** @type {string} */ (b.dataset.id));
        draw();
      };
      return box;
    }));
    say(images.length ? "" : "No images in the study's index.");
    draw();
  }
  list.addEventListener("change", (e) => {
    const b = /** @type {{closest?(selector: string): HTMLInputElement | null}} */ (e.target).closest?.("input.pick");
    if (!b) return;
    if (b.checked) picked.add(/** @type {string} */ (b.dataset.id)); else picked.delete(/** @type {string} */ (b.dataset.id));
    draw();
  });

  async function run() {
    const chosen = images.filter((im) => picked.has(im.id)), stop = new AbortController();
    running = stop; say(""); draw();
    let made = 0, had = 0;
    const ran = () => [`${plural(made, "model")} saved`, had && `${had} already had one`].filter(Boolean).join(", ");
    try {
      await account.forRead();
      const algorithm = (await runner.list()).find((a) => a.default === true)?.key ?? null;
      const reader = place.reader, writer = remote.writer(account);
      /**
       * @param {number} k
       * @param {IndexImage} im
       */
      const one = async (k, im) => {
        if (!im.sha) { came.set(im.id, "its SHA-256 is not known"); return draw(); }
        const image = { name: im.name, sha256: im.sha }, folder = im.folder, names = namesIn.get(folder) ?? [im.name];
        if (!folder) { came.set(im.id, "its folder is not known"); return draw(); }
        if (tf.sharesName(names, image)) { came.set(im.id, tf.REPEATED(remote)); return draw(); }
        if ((await tf.lookup(reader, folder, image)).model) { had++; came.set(im.id, "already has a model"); return draw(); }
        came.set(im.id, "running…"); draw();
        say(`Running ${k + 1} of ${chosen.length}: ${im.name}…`);
        status(`Batch run: ${im.name}, ${k + 1} of ${chosen.length}…`);
        const doc = await runner.run(remote.source(im.id, { name: im.name, folder: im.folder }), algorithm, stop.signal);
        /** @type {{kept?: boolean, refused?: "repeated"}} */
        const { kept } = await calls.during("store", `the model of ${im.name}`, () => tf.putModel({ reader, writer, folder, image, names, doc }), { sending: true });
        if (kept) { had++; came.set(im.id, "already has a model"); } else { made++; came.set(im.id, "model saved"); }
        draw();
      };
      for (const [k, im] of chosen.entries()) {
        if (stop.signal.aborted) break;
        // the token refused: it is forgotten, and the image tried again once the user signs back in (req/shell/account/sign-in-again)
        try { await one(k, im); } catch (e) {
          if (/** @type {Failure} */ (e)?.status !== 401) throw e;
          account.refused(); await account.forRead(); await one(k, im);
        }
      }
      say(`${stop.signal.aborted ? "Stopped" : "Done"}: ${ran()}.`);
      status(made ? `The batch run is over: ${plural(made, "model")} saved.` : "The batch run is over: nothing new to save.");
    } catch (e) {
      if (/** @type {Failure} */ (e)?.status === 401) account.refused();
      for (const [id, c] of came) if (c === "running…") came.delete(id);
      if (stop.signal.aborted) say(`Stopped: ${ran()}.`);
      else say(`The run stopped: ${/** @type {Error} */ (e).message || e} (${ran()}). Click Run to try again from there.`, true);
      status("The batch run is held.");
    } finally {
      running = null;
      draw();
    }
  }

  item.onclick = () => {
    /** @type {HTMLDetailsElement} */ ($("#user-menu")).open = false;
    came = new Map(); say("");
    dlg.showModal();
    work.during(readImages(), "the batch run's images listed");
  };
  go.onclick = () => { if (running) { running.abort(); say("Stopping after this image…"); } else if (picked.size) work.during(run(), "a batch run over the picked images"); };
  close.onclick = () => { if (!running) dlg.close(); };
  // Escape closes the dialog only while nothing runs
  dlg.addEventListener("cancel", (e) => { if (running) e.preventDefault(); });

  return {
    // the study leaves: a run under way stops, and the dialog closes
    leave() { epoch++; running?.abort(); running = null; images = []; picked = new Set(); came = new Map(); list.replaceChildren(); say(""); if (dlg.open) dlg.close(); },
  };
}

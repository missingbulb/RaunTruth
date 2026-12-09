// Batch run (req/shell/batch): an item of the avatar menu, for whoever may save a model, opening a dialog that lists the study's
// images as Load study images groups them (tags.js groupsOf), each picked by a checkbox. Run runs the study's analysis on each picked
// image, as the page's user runs it (the shell's batchRunner), and saves the result as the image's model where it has none; an image
// with a model is left as it is, so a run stopped for any reason goes on from where it was.
"use strict";
import * as tf from "../shared/truth_folders.js";
import { groupsOf, isHidden } from "../shared/tags.js";
import { work } from "../shared/pending.js";

// $, esc: the page's selector and escaping; runner: the shell's batchRunner; remote, account, place: the store, the sign-in and the
// study's place in it; may(): whether the user may run it now (saves models, the stage opens it, the study can be run); manager():
// whether they see the images the study hides; status(text): the page's line; calls: the page's calls to other servers
export function batchRun({ $, esc, runner, remote, account, place, may, manager, status, calls }) {
  const item = $("#open-batch-run"), dlg = $("#batch-run-dlg"), list = $("#batch-run-list"), msg = $("#batch-run-msg"), go = $("#batch-run-go"), close = $("#batch-run-close");
  // the images listed, [{id, name, folder, sha}]; the file names of the study's images, by folder; the ids picked; the run under way
  // (its abort); what each image came to, by id
  let images = [], namesIn = new Map(), picked = new Set(), running = null, came = new Map(), epoch = 0;
  const say = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  $("#user-menu").addEventListener("toggle", () => { item.hidden = !may(); });

  function draw() {
    for (const b of list.querySelectorAll("input")) b.disabled = !!running;
    for (const box of list.querySelectorAll(".batch-group")) {
      const ids = [...box.querySelectorAll("input.pick")].map((b) => b.dataset.id), on = ids.filter((id) => picked.has(id)).length;
      const all = box.querySelector("input.pick-group");
      all.checked = !!ids.length && on === ids.length; all.indeterminate = on > 0 && on < ids.length;
    }
    for (const b of list.querySelectorAll("input.pick")) {
      b.checked = picked.has(b.dataset.id);
      b.closest("label").querySelector(".came").textContent = came.get(b.dataset.id) || "";
    }
    go.textContent = running ? "Stop" : "Run";
    go.disabled = !running && !picked.size;
    close.disabled = !!running;
  }

  // the study's index read now, in groups, less what its rules hide but to a study owner
  async function readImages() {
    const mine = ++epoch;
    list.replaceChildren(); say("Reading the study's images…");
    let ix;
    try { ix = await calls.during("store", "the study's images", () => place.index()); } catch (e) { if (mine === epoch) say(`The study's images could not be read: ${e.message || e}`, true); return; }
    if (mine !== epoch) return;
    const hide = ix?.hide || [];
    namesIn = new Map();
    for (const im of ix?.images || []) namesIn.set(im.folder, [...(namesIn.get(im.folder) ?? []), im.name]);
    images = (ix?.images || []).filter((im) => manager() || !isHidden(im.tags || [], hide));
    picked = new Set([...picked].filter((id) => images.some((im) => im.id === id)));
    list.replaceChildren(...groupsOf(images, ix?.group).map((g) => {
      const box = Object.assign(document.createElement("fieldset"), { className: "batch-group" });
      box.innerHTML = `<legend><label><input type="checkbox" class="pick-group" autocomplete="off"> ${esc(g.label)} <span class="dim">(${g.items.length})</span></label></legend>` +
        g.items.map((im) => `<label class="batch-image"><input type="checkbox" class="pick" autocomplete="off" data-id="${esc(im.id)}"><span class="name">${esc(im.name)}</span><span class="came dim"></span></label>`).join("");
      box.querySelector("input.pick-group").onchange = (e) => {
        for (const b of box.querySelectorAll("input.pick")) if (e.target.checked) picked.add(b.dataset.id); else picked.delete(b.dataset.id);
        draw();
      };
      return box;
    }));
    say(images.length ? "" : "No images in the study's index.");
    draw();
  }
  list.addEventListener("change", (e) => {
    const b = e.target.closest?.("input.pick");
    if (!b) return;
    if (b.checked) picked.add(b.dataset.id); else picked.delete(b.dataset.id);
    draw();
  });

  // the token has run out, or the store said so: the run waits for the next click, which renews it
  const ranOut = (e) => e?.status === 401 || /sign-in has run out|refused the token/i.test(e?.message || "");

  async function run() {
    const chosen = images.filter((im) => picked.has(im.id)), stop = new AbortController();
    running = stop; say(""); draw();
    let made = 0, had = 0;
    const ran = () => [`${plural(made, "model")} saved`, had && `${had} already had one`].filter(Boolean).join(", ");
    try {
      await account.forRead();
      const algorithm = (await runner.list()).find((a) => a.default === true)?.key ?? null;
      const reader = place.reader, writer = remote.writer(account);
      for (const [k, im] of chosen.entries()) {
        if (stop.signal.aborted) break;
        if (!im.sha) { came.set(im.id, "its SHA-256 is not known"); draw(); continue; }
        const image = { name: im.name, sha256: im.sha }, folder = im.folder, names = namesIn.get(folder) ?? [im.name];
        if (!folder) { came.set(im.id, "its folder is not known"); draw(); continue; }
        if (tf.sharesName(names, image)) { came.set(im.id, "another image in its folder has its name"); draw(); continue; }
        if ((await tf.lookup(reader, folder, image)).model) { had++; came.set(im.id, "already has a model"); draw(); continue; }
        if (!account.token()) throw new Error("Your sign-in has run out: click Run again to renew it");
        came.set(im.id, "running…"); draw();
        say(`Running ${k + 1} of ${chosen.length}: ${im.name}…`);
        status(`Batch run: ${im.name}, ${k + 1} of ${chosen.length}…`);
        const doc = await runner.run(remote.source(im.id, { name: im.name, folder: im.folder }), algorithm, stop.signal);
        const { kept } = await calls.during("store", `the model of ${im.name}`, () => tf.putModel({ reader, writer, folder, image, names, doc }), { sending: true });
        if (kept) { had++; came.set(im.id, "already has a model"); } else { made++; came.set(im.id, "model saved"); }
        draw();
      }
      say(`${stop.signal.aborted ? "Stopped" : "Done"}: ${ran()}.`);
      status(made ? `The batch run is over: ${plural(made, "model")} saved.` : "The batch run is over: nothing new to save.");
    } catch (e) {
      if (e?.status === 401) account.refused();
      for (const [id, c] of came) if (c === "running…") came.delete(id);
      if (stop.signal.aborted) say(`Stopped: ${ran()}.`);
      else say(ranOut(e) ? `Your sign-in ran out: the run is held (${ran()}). Click Run to go on from here.` : `The run stopped: ${e.message || e} (${ran()}). Click Run to try again from there.`, !ranOut(e));
      status("The batch run is held.");
    } finally {
      running = null;
      draw();
    }
  }

  item.onclick = () => {
    $("#user-menu").open = false;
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

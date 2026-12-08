// The images selected and what is done to them together (req/setup/batch): on Study Setup's Images, each image of the folder on show
// has a checkbox, and a selection shows a bar of actions, Hide and Request GT, Data Management's own writes asked of it for the selection.
"use strict";
import { work } from "../shared/pending.js";
import { asLoaded } from "../shared/as_loaded.js";
import { holdOwns } from "../shared/connection.js";

// $: the page's selector; data: Data Management ({hide(images), requestTruth(images)}, its own writes for the selection);
// allows(action): what the study's stage opens
export function setupBatch({ $, data, allows }) {
  const bar = $("#batch-bar"), all = $("#batch-all"), msg = $("#batch-msg"), items = $("#folder-items");
  const hide = $("#batch-hide"), request = $("#batch-gt");
  // the bar as the page loaded, put back when the study leaves
  const asStarted = asLoaded([bar, $("#batch-select"), msg], holdOwns);
  // the folder on show, {id, name, images: [{id, name, sha, folder}]}; the ids of the images selected; whether a write is under way
  let folder = null, chosen = new Set(), acting = false;
  const say = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };

  function draw() {
    const n = folder?.images.length || 0;
    $("#batch-for").textContent = folder ? `${chosen.size} of ${n} selected` : "";
    all.checked = n > 0 && chosen.size === n; all.indeterminate = chosen.size > 0 && chosen.size < n; all.disabled = acting || !n;
    bar.hidden = !folder || !chosen.size;
    hide.hidden = request.hidden = !allows("setup-data");
    hide.disabled = request.disabled = acting || !chosen.size;
    for (const b of items.querySelectorAll(".pick")) b.disabled = acting;
  }

  // the checkboxes of the folder's cells, and the ones this keeps selected
  const sync = () => { for (const b of items.querySelectorAll(".pick")) b.checked = chosen.has(b.dataset.id); };
  items.addEventListener("change", (e) => {
    const b = e.target.closest?.(".pick");
    if (!b) return;
    if (b.checked) chosen.add(b.dataset.id); else chosen.delete(b.dataset.id);
    draw();
  });
  all.onchange = () => {
    if (!folder) return;
    chosen = all.checked ? new Set(folder.images.map((i) => i.id)) : new Set();
    sync(); draw();
  };
  const selection = () => folder.images.filter((i) => chosen.has(i.id));

  // Data Management's own write for the selection, which is then let go
  const act = (what, name) => work.during((async () => {
    if (!folder || !chosen.size || acting) return;
    acting = true; draw();
    try { await what(selection()); chosen = new Set(); sync(); say(""); } catch (e) { say(e.message || String(e), true); }
    acting = false; draw();
  })(), name);
  hide.onclick = () => act(data.hide, "the selected images hidden");
  request.onclick = () => act(data.requestTruth, "ground truth requested for the selected images");

  return {
    // a folder chosen in Data Management, with its images; an image chosen in it, which leaves the folder's selection as it is; or nothing
    chose(kind, info) {
      if (kind === "image") return;
      if (kind === "folder") {
        if (folder?.id !== info.id) say("");
        folder = info; chosen = new Set([...chosen].filter((id) => info.images.some((i) => i.id === id))); sync();
      } else folder = null;
      draw();
    },
    // the stage changed: what it opens of the actions
    stageChanged: () => draw(),
    leave() { folder = null; chosen = new Set(); acting = false; asStarted(); },
  };
}

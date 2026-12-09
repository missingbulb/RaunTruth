// The images selected and what is done to them together (req/setup/batch): on Study Setup's Images & Models, each row has a checkbox, and
// a selection shows a bar of actions, Hide and Request a model, Data Management's own write asked of it for the selection.
"use strict";
import { work } from "../shared/pending.js";
import { asLoaded } from "../shared/as_loaded.js";
import { holdOwns } from "../shared/connection.js";

// $: the page's selector; data: Data Management ({hide(images), request(images)}, its own writes for the selection);
// allows(action): what the study's stage opens
export function setupBatch({ $, data, allows }) {
  const bar = $("#batch-bar"), all = $("#batch-all"), msg = $("#batch-msg"), items = $("#images-rows");
  const hide = $("#batch-hide"), request = $("#batch-request");
  // the bar as the page loaded, put back when the study leaves
  const asStarted = asLoaded([bar, $("#batch-select"), msg], holdOwns);
  // the images listed, [{id, name, sha, folder, locked}]; the ids of the images selected; whether a write is under way
  let listed = [], chosen = new Set(), acting = false;
  const say = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };
  const selection = () => listed.filter((i) => chosen.has(i.id));

  function draw() {
    const n = listed.length;
    $("#batch-for").textContent = n ? `${chosen.size} of ${n} selected` : "";
    all.checked = n > 0 && chosen.size === n; all.indeterminate = chosen.size > 0 && chosen.size < n; all.disabled = acting || !n;
    bar.hidden = !chosen.size;
    hide.hidden = !allows("setup-data");
    request.hidden = !allows("setup-data");
    hide.disabled = acting || !chosen.size;
    // a locked model is not asked for again: the button waits until the selection holds none
    const locked = selection().some((i) => i.locked);
    request.disabled = acting || !chosen.size || locked;
    request.dataset.help = locked ? "A selected image has a locked model: take it off the selection" : "Ask for a model of each selected image";
    for (const b of items.querySelectorAll(".pick")) b.disabled = acting;
  }

  // the checkboxes of the rows, and the ones this keeps selected
  const sync = () => { for (const b of items.querySelectorAll(".pick")) b.checked = chosen.has(b.dataset.id); };
  items.addEventListener("change", (e) => {
    const b = e.target.closest?.(".pick");
    if (!b) return;
    if (b.checked) chosen.add(b.dataset.id); else chosen.delete(b.dataset.id);
    draw();
  });
  all.onchange = () => {
    chosen = all.checked ? new Set(listed.map((i) => i.id)) : new Set();
    sync(); draw();
  };

  // Data Management's own write for the selection, which is then let go
  const act = (what, name) => work.during((async () => {
    if (!chosen.size || acting) return;
    acting = true; draw();
    try { await what(selection()); chosen = new Set(); sync(); say(""); } catch (e) { say(e.message || String(e), true); }
    acting = false; draw();
  })(), name);
  hide.onclick = () => act(data.hide, "the selected images hidden");
  request.onclick = () => act(data.request, "a model asked for the selected images");

  return {
    // the images listed now, after a folder or chip chosen or a row drawn again: what was selected and is no longer listed leaves the selection
    chose(kind, info) {
      if (kind !== "folder") { listed = []; chosen = new Set(); draw(); return; }
      listed = info.images; chosen = new Set([...chosen].filter((id) => listed.some((i) => i.id === id)));
      sync(); draw();
    },
    // the stage changed: what it opens of the actions
    stageChanged: () => draw(),
    leave() { listed = []; chosen = new Set(); acting = false; asStarted(); },
  };
}

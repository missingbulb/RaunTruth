// Analysis Files (req/setup/marks): Study Setup's box for the image chosen, listing the image's extractions, the one its owner locked
// on the study page (req/shell/extractions/lock) carrying the lock.
"use strict";
import * as tf from "../shared/truth_folders.js";
import { work } from "../shared/pending.js";
import { asLoaded } from "../shared/as_loaded.js";
import { holdOwns } from "../shared/connection.js";
import { lockIcon } from "../shared/lock.js";

// $: the page's selector; reader, place: the store's reads and the study's place in it; calls: the page's network calls, which the list
// is a place of (req/setup/loading)
export function setupMarks({ $, reader, place, calls }) {
  const box = $("#marks-box"), list = $("#marks-list"), msg = $("#marks-msg");
  // the box as the page loaded, put back when the study leaves
  const asStarted = asLoaded([$("#marks-box")], holdOwns);
  let image = null, epoch = 0;
  const say = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };
  const when = (iso) => (iso ? new Date(iso).toLocaleString() : "");

  const draw = work.counting("the image's extractions drawn", () => paint());

  async function paint() {
    const mine = ++epoch, img = image;
    list.replaceChildren();
    box.hidden = false;
    $("#marks-for").classList.toggle("none-chosen", !img);
    if (!img) { $("#marks-for").textContent = "No image chosen"; return say(""); }
    $("#marks-for").textContent = img.name;
    if (!img.sha) return say("The store does not say this image's SHA-256, which a mark is kept under.", true);
    say("");
    const slot = calls.fill(list, "store", `${img.name}'s Analysis Files`);
    let rows;
    try {
      const s = await place.settings({ fresh: true }), folder = tf.folderOf(s);
      if (!folder) { slot.done(); return say("Set up Analysis Files first: the files marked are kept in their folder."); }
      const files = await tf.files(reader, folder, { name: img.name, sha256: img.sha });
      rows = tf.rows({ files, marks: tf.marksOf(s.marks, img.sha), key: null, member: true });
    } catch (e) { slot.failed(e); return mine === epoch && say("The image's Analysis Files could not be read: " + (e.message || e), true); }
    if (mine !== epoch || !slot.done()) return;
    if (!rows.length) return say("No Analysis File of this image yet.");
    list.replaceChildren(...rows.map((row) => {
      const el = Object.assign(document.createElement("div"), { className: "mark-row" });
      el.setAttribute("role", "listitem"); el.dataset.id = row.id;
      el.innerHTML = `<span class="mark-label"></span>`;
      el.querySelector(".mark-label").textContent = [row.label, when(row.modified)].filter(Boolean).join(" · ");
      if (row.locked) {
        const lock = Object.assign(document.createElement("span"), { className: "mark-lock", innerHTML: lockIcon() });
        lock.dataset.help = "Locked by the study's owner"; lock.setAttribute("role", "img"); lock.setAttribute("aria-label", "Locked");
        el.append(lock);
      }
      return el;
    }));
    say("");
  }

  return {
    // an image chosen in Data Management, or nothing
    chose(kind, info) {
      image = kind === "image" ? info : null;
      draw();
    },
    leave() { image = null; ++epoch; asStarted(); },
  };
}

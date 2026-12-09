// Stage (req/setup/promote): the study's five stages across the top of Study Setup, the current one selected, each saying on hover what
// it is and what moves the study on. The owner promotes the study and moves it back from the cogwheel's menu left of them; the
// stage is one key of the study file (study_root.js setStudy), and promoting is always the owner's act, however the page measures the
// gate. Promoting to Review asks to confirm, since that freezes locking and data (stages.js).
"use strict";
import { setStudy } from "../shared/study_root.js";
import { work } from "../shared/pending.js";
import { asLoaded } from "../shared/as_loaded.js";
import { holdOwns } from "../shared/connection.js";
import { STAGES, NAME, WHAT, NEXT, LIGHT, next, before, confirming } from "../shared/stages.js";

// $: the page's selector; reader, writer, place: the store's reads and writes and the study's place in it; changed(stage): told once the
// stage is written, for what follows from it to be drawn again
export function setupStage({ $, reader, writer, place, changed, calls }) {
  const box = $("#stage-box"), dlg = $("#stage-freeze-dlg"), ask = $("#stage-change-dlg"), msg = $("#stage-msg"), steps = $("#stage-steps");
  const menu = $("#stage-menu"), cog = menu.querySelector(":scope > summary"), up = $("#stage-up"), back = $("#stage-back");
  steps.replaceChildren(...STAGES.map((name) => {
    const li = document.createElement("li");
    li.dataset.stage = name; li.dataset.light = LIGHT[name]; li.dataset.help = `${WHAT[name]} ${NEXT[name]}`; li.dataset.helpSide = "below";
    li.innerHTML = '<span class="stage-name"></span>';
    li.querySelector(".stage-name").textContent = NAME[name];
    return li;
  }));
  $("#stage-freeze-title").textContent = `Promote to ${NAME.Review}`; $("#stage-freeze-name").textContent = NAME.Review;
  // the box as the page loaded, put back when the study leaves
  const asStarted = asLoaded([box], holdOwns);
  let manifest = null, epoch = 0, busy = false;
  const say = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };
  const stage = () => (manifest && STAGES.includes(manifest.stage) ? manifest.stage : null);

  function draw() {
    const now = stage();
    if (!now) return asStarted();
    box.hidden = false;
    box.classList.toggle("busy", busy);
    for (const li of steps.children) {
      if (li.dataset.stage === now) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    }
    const to = next(now), from = before(now);
    up.hidden = !to; up.textContent = to ? `Promote to ${NAME[to]}…` : "";
    back.hidden = !from; back.textContent = from ? `Move back to ${NAME[from]}…` : "";
    up.disabled = back.disabled = busy;
  }

  async function write(to) {
    busy = true; draw(); say("");
    try {
      const s = await calls.saving("store", `Moved the study to ${NAME[to]}.`, () => setStudy({ reader, writer, root: place.root(), changes: { stage: to } }));
      busy = false;
      changed(STAGES.includes(s.stage) ? s.stage : to);
      say(`The study is in ${NAME[to]}.`);
    } catch (e) { busy = false; say(e.message || String(e), true); }
    draw();
  }

  // a change asked first: the stage it goes to, what that is and what the change opens and closes; its button writes it
  let asked = null;
  function confirm(to, verb) {
    const [what, moves] = confirming(stage(), to);
    asked = to;
    $("#stage-change-title").textContent = `${verb} ${NAME[to]}`;
    $("#stage-change-what").textContent = what; $("#stage-change-moves").textContent = moves;
    $("#stage-change-go").textContent = `${verb} ${NAME[to]}`;
    ask.showModal();
  }
  // an item pressed: the menu shut, the keyboard on the cogwheel, for the dialog to give it back to
  const chosen = () => { menu.open = false; cog.focus(); };
  $("#stage-change-cancel").onclick = () => ask.close();
  $("#stage-change-go").onclick = () => { const to = asked; ask.close(); if (to) work.during(write(to), "the study's stage changed"); };

  async function promote() {
    const to = next(stage());
    if (!to) return;
    if (to !== "Review") return confirm(to, "Promote to");
    dlg.showModal();
  }
  up.onclick = () => { chosen(); work.during(promote(), "the study's stage changed"); };
  back.onclick = () => { chosen(); const to = before(stage()); if (to) confirm(to, "Move back to"); };
  $("#stage-freeze-cancel").onclick = () => dlg.close();
  $("#stage-freeze").onclick = () => { dlg.close(); work.during(write("Review"), "the study's stage changed"); };

  return {
    // a study comes in: its stage, from the page's read of the study file
    mount(m) { epoch++; manifest = m; busy = false; say(""); draw(); },
    // the stage changed from outside this box (the page read it again)
    stageChanged() { epoch++; draw(); },
    // Study Setup opened for someone the store lets write the root, or not: only then is the store asked
    open() {},
    signedIn() {},
    opened() {},
    leave() { epoch++; manifest = null; asked = null; menu.open = false; if (ask.open) ask.close(); asStarted(); },
    get on() { return false; },
  };
}

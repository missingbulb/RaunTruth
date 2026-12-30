// Stage (req/setup/promote): the study's five stages across the top of Study Setup, the current one selected, each saying on hover what
// it is and what moves the study on. The owner promotes the study and moves it back from the cogwheel's menu left of them; the
// stage is one key of the study file (study_root.js setStudy), and promoting is always the owner's act, however the page measures the
// gate. Every change asks first, saying what the move means, gains and loses (stages.js).
"use strict";
import { setStudy } from "../storage/study_root.js";
import { refusalKnown } from "../storage/outcomes.js";
import { refuse } from "../formats/save_policy.js";
import { work } from "../base/pending.js";
import { asLoaded } from "../base/as_loaded.js";
import { holdOwns } from "../base/connection.js";
import { STAGES, NAME, WHAT, NEXT, LIGHT, next, before, move } from "../shell/stages.js";
import { redraw } from "../base/redrawn.js";
import { html, setHTML } from "../base/dom.js";
/** @import { Query } from "../shell/page.js" */
/** @import { Stage } from "../shell/stages.js" */
/** @import { NetworkCalls } from "../shell/network_calls.js" */
/** @import { StudyPlace } from "../shell/study_stage.js" */
/** @import { RootReader, RootWriter } from "../storage/study_root.js" */
/** @import { SetupStudy } from "./setup_parts.js" */

// $: the page's selector; reader, writer, place: the store's reads and writes and the study's place in it; changed(stage): told once the
// stage is written, for what follows from it to be drawn again; moved(): the stage was changed elsewhere, for the page to read it again
/**
 * @param {{ $: Query, reader: RootReader, writer: RootWriter, place: StudyPlace, changed: (stage: Stage) => void, moved: () => Promise<void>, calls: NetworkCalls }} deps
 */
export function setupStage({ $, reader, writer, place, changed, moved, calls }) {
  const box = $("#stage-box"), ask = /** @type {HTMLDialogElement} */ ($("#stage-change-dlg")), msg = $("#stage-msg"), steps = $("#stage-steps");
  const menu = /** @type {HTMLDetailsElement} */ ($("#stage-menu")), cog = /** @type {HTMLElement} */ (menu.querySelector(":scope > summary")), up = /** @type {HTMLButtonElement} */ ($("#stage-up")), back = /** @type {HTMLButtonElement} */ ($("#stage-back"));
  redraw(steps, ...STAGES.map((name) => {
    const li = document.createElement("li");
    li.dataset.stage = name; li.dataset.light = LIGHT[name]; li.dataset.help = `${WHAT[name]} ${NEXT[name]}`; li.dataset.helpSide = "below";
    setHTML(li, html`<span class="stage-name"></span>`);
    /** @type {HTMLElement} */ (li.querySelector(".stage-name")).textContent = NAME[name];
    return li;
  }));
  // the box as the page loaded, put back when the study leaves
  const asStarted = asLoaded([box], holdOwns);
  let /** @type {SetupStudy | null} */ manifest = null, epoch = 0, busy = false;
  /** @param {string} t @param {boolean} [err] */
  const say = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };
  /** @returns {Stage | null} */
  const stage = () => (manifest && STAGES.includes(manifest.stage) ? manifest.stage : null);

  function draw() {
    const now = stage();
    if (!now) return asStarted();
    box.hidden = false;
    box.classList.toggle("busy", busy);
    for (const li of /** @type {HTMLCollectionOf<HTMLElement>} */ (steps.children)) {
      if (li.dataset.stage === now) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    }
    const to = next(now), from = before(now);
    up.hidden = !to; up.textContent = to ? `Promote to ${NAME[to]}…` : "";
    back.hidden = !from; back.textContent = from ? `Move back to ${NAME[from]}…` : "";
    up.disabled = back.disabled = busy;
  }

  /** @param {Stage} to */
  async function write(to) {
    const seen = { stage: stage() };
    busy = true; draw(); say("");
    try {
      const s = await calls.saving("store", `Moved the study to ${NAME[to]}.`, () => setStudy({ reader, writer, root: /** @type {string} */ (place.root()), changes: { stage: to }, onEdited: refuse(seen) }).settle("setup.stage", {
        ok: ({ value }) => value, missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, changed: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; },
      }));
      busy = false;
      changed(STAGES.includes(s.stage) ? s.stage : to);
      say(`The study is in ${NAME[to]}.`);
    } catch (e) {
      const why = refusalKnown(e);
      if (why?.kind === "changed" && why.edited) await moved();
      busy = false; say(/** @type {Error} */ (e).message || String(e), true);
    }
    draw();
  }

  // a change asked first: the stage it goes to, what the move means and what it gains and loses, a list hidden with its heading when
  // empty; its button writes it
  /** @type {Stage | null} */
  let asked = null;
  /** @param {string} id @param {{ line: string }[]} items */
  const list = (id, items) => {
    const sec = $(id);
    sec.hidden = !items.length;
    redraw(/** @type {HTMLElement} */ (sec.querySelector("ul")), ...items.map(({ line }) => { const li = document.createElement("li"); li.textContent = line; return li; }));
  };
  /** @param {Stage} to @param {string} verb */
  function confirm(to, verb) {
    const said = move(/** @type {Stage} */ (stage()), to);
    if (!said) return;
    asked = to;
    $("#stage-change-title").textContent = `${verb} ${NAME[to]}`;
    $("#stage-change-means").textContent = said.means;
    list("#stage-change-gains", said.gains); list("#stage-change-loses", said.loses);
    $("#stage-change-go").textContent = `${verb} ${NAME[to]}`;
    ask.showModal();
  }
  // an item pressed: the menu shut, the keyboard on the cogwheel, for the dialog to give it back to
  const chosen = () => { menu.open = false; cog.focus(); };
  $("#stage-change-cancel").onclick = () => ask.close();
  $("#stage-change-go").onclick = () => { const to = asked; ask.close(); if (to) work.during(write(to), "the study's stage changed"); };

  up.onclick = () => { chosen(); const to = next(/** @type {Stage} */ (stage())); if (to) confirm(to, "Promote to"); };
  back.onclick = () => { chosen(); const to = before(/** @type {Stage} */ (stage())); if (to) confirm(to, "Move back to"); };

  return {
    // a study comes in: its stage, from the page's read of the study file
    /** @param {SetupStudy} m */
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

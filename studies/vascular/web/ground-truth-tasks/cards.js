// The card of the item the walk asks, in the tasks' panel: a doubt kept or rejected, a junction judged, a look for what was
// missed, a vessel's width at its points. Each is its markup and what each of its buttons answers; its pictures are drawn
// once it is there (pictures.js).
import * as Mo from '../model/model.js';
import { depthsKey } from '../model/stack_reads.js';
import { STEP_UM } from '../model/widths.js';
import { agreed, algorithmUm, answered, cannotTell, ids, pointNow, range, step, stepped } from '../model/walk.js';
import { junctionArms, junctionPicture, vesselPicture } from './pictures.js';
/** @import { VascularPanel, VascularSnapshot } from "../vascular_shell.js" */
/** @import { Markup } from "../../../../web/base/dom.js" */
/** @import { Model } from "../model/model.js" */
/** @import { Io, JunctionItem, On, Step, StepItem, VesselItem, Walk } from "../model/walk.js" */
/** @import { From } from "./pictures.js" */

// a card's picture is as wide as the panel, and no narrower than this
const MIN_PX = 160;
/** @typedef {{ readonly m: Model, readonly item: StepItem, readonly io: Io, readonly on: On }} Asked */

/** @param {VascularPanel} shell */
export function vesselCards({ html, attrs }) {
  const button = (/** @type {string} */ log, /** @type {string} */ label, cls = '', help = '') => (help ? html`<button type="button" data-log="${log}" class="${cls}" data-help="${help}">${label}</button>` : html`<button type="button" data-log="${log}" class="${cls}">${label}</button>`);

  const doubtCard = (/** @type {VesselItem} */ v) => html`<div class="task-card" data-key="${v.key}"><canvas></canvas><p class="note">Low confidence · ${v.length.toFixed(0)} µm</p><div class="verdict">${button('keep', 'Keep', 'yes', 'A vessel: keep it in the model')}${button('reject', 'Reject', 'no', 'Not a vessel: leave it out')}</div></div>`;

  /** @param {Model} m @param {JunctionItem} j */
  function junctionCard(m, j) {
    // kept inside the picture, so no label is cut at its edge
    const clamp = (/** @type {number} */ f) => `${(Math.min(Math.max(f, .14), .86) * 100).toFixed(1)}%`;
    const arms = junctionArms(m, j).map((a) => html`<span class="arm-z" style="left:${clamp(a.at[0])};top:${clamp(a.at[1])}">${a.z_um.toFixed(0)} µm</span>`);
    // a crossing is a finding, not a rejection: neutral, though J presses it as the card's second answer
    return html`<div class="task-card" data-key="${j.key}"><div class="pics"><div class="pic"><canvas></canvas></div><div class="pic"><canvas data-by="depth"></canvas>${arms}</div></div><p class="note">As the image shows it, and coloured by depth: red the first slice, blue the last. Each arm's depth where it leaves.</p><div class="verdict">${button('junction', 'Junction', 'yes', 'Three or more vessels really meet here')}${button('cross', 'They cross', 'no neutral', 'The vessels only pass each other at different depths: split them')}${button('unclear', "Can't tell", 'unclear', 'Neither can be told: kept apart and left out of the score')}</div></div>`;
  }

  const missedCard = () => html`<div class="task-card" data-key="missed"><p>Look over the tile for vessels the algorithm missed. Right-click the image where one runs to draw it.</p></div>`;

  // a vessel's width card (req/vascular/model/point-widths, req/vascular/truth/widths): its points' widths at half height
  // beside the algorithm's, and the widths an answer records
  /** @param {Model} m @param {VesselItem} v @param {Walk} walk @param {On} on */
  function widthCard(m, v, walk, on) {
    const { read } = on;
    if (!read) return html`<div class="task-card" data-key="${v.key}"></div>`;
    const now = v.points.map((id) => pointNow(m, v, id, walk, on));
    const half = range(now.map((x) => x.measured)), algo = range(v.points.map((id) => algorithmUm(m, id, v)));
    const said = v.said.some(Mo.measured) ? ` · said ${range(v.said.map((w) => (Mo.measured(w) ? w.um : null)))}` : v.said.some((w) => w?.how === 'unclear') ? " · said can't tell" : '';
    const apart = now.some((x, i) => { const a = algorithmUm(m, v.points[i], v); return x.measured != null && a != null && Math.abs(x.measured - a) / x.measured > .15; });
    const sel = stepped(v, walk), shown = sel.map((id) => now[v.points.indexOf(id)]), some = shown.some((x) => x.um != null);
    const off = (/** @type {boolean} */ is) => attrs({ disabled: is });
    return html`<div class="task-card" data-key="${v.key}"><p class="facts"><span id="w-measured">${half ? `Half height ${half}` : 'No clear edges'}</span><span id="w-estimate">${!v.drawn && algo ? ` · algorithm ${algo}` : ' · drawn by you'}</span>${said}${apart ? html`<strong> · more than 15% apart</strong>` : ''}</p><p class="w-now" id="w-um">${some ? `Width ${range(shown.map((x) => x.um))}` : 'Width ?'}</p><div class="verdict"><button type="button" data-log="agree" class="yes" ${off(!now.some((x) => x.um != null))}>Agree</button>${button('not-a-vessel', 'Not a vessel', 'no')}${button('unclear', "Can't tell", 'unclear')}</div><div class="verdict steps"><button type="button" id="w-narrower" data-glyph="minus" data-log="narrower" data-help="0.25 µm narrower" ${off(shown.every((x) => x.um == null || x.um <= STEP_UM))}>−</button><button type="button" id="w-wider" data-glyph="plus" data-log="wider" data-help="0.25 µm wider" ${off(!some)}>+</button><button type="button" id="w-reset" data-log="reset" data-help="The width at half height again" ${off(!sel.some((id) => walk.adjust[id]))}>Reset</button></div></div>`;
  }

  return {
    // whether what a step's card says is read off the stack
    /** @param {Model} m @param {Step} at @param {StepItem | null} item @param {On} on */
    read: (m, at, item, { read }) => at !== 'vessels' || !item || (!!read && /** @type {VesselItem} */ (item).points.every((id) => read(m, /** @type {VesselItem} */ (item), id) !== undefined)),
    // the card of a step's item; none with nothing left to ask
    /** @param {Model} m @param {Step} at @param {StepItem | null} item @param {Walk} walk @param {On} on @param {boolean} looked @returns {Markup | null} */
    card(m, at, item, walk, on, looked) {
      if (at === 'missed') return looked ? null : missedCard();
      if (!item) return null;
      return at === 'doubts' ? doubtCard(/** @type {VesselItem} */ (item)) : at === 'junctions' ? junctionCard(m, /** @type {JunctionItem} */ (item)) : widthCard(m, /** @type {VesselItem} */ (item), walk, on);
    },
    // its pictures, on the canvases it holds
    /** @param {Element} card @param {Model} m @param {Step} at @param {StepItem} item @param {From} from @param {VascularSnapshot['study']['depths']} depths */
    draw(card, m, at, item, from, depths) {
      const px = Math.max(MIN_PX, Math.round(card.clientWidth || 280)), canvases = /** @type {NodeListOf<HTMLCanvasElement>} */ (card.querySelectorAll('canvas'));
      if (at === 'doubts') return Promise.all([...canvases].map((cv) => vesselPicture(cv, m, /** @type {VesselItem} */ (item), px, from)));
      const j = /** @type {JunctionItem} */ (item), deep = depths[depthsKey(j)] ?? null;
      return Promise.all([...canvases].map((cv) => (cv.dataset.by && !deep ? null : junctionPicture(cv, m, j, Math.floor(px / 2) - 3, from, cv.dataset.by ? deep : null))));
    },
  };
}

// what each button of a card answers, by the name the page's log gives it
/** @type {{ readonly [log: string]: (asked: Asked) => unknown }} */
export const ANSWERS = {
  keep: ({ m, item, io, on }) => answered(io, on, { type: 'decide', segments: ids(m, /** @type {VesselItem} */ (item)), verdict: 'accepted' }),
  reject: ({ m, item, io, on }) => answered(io, on, { type: 'decide', segments: ids(m, /** @type {VesselItem} */ (item)), verdict: 'rejected' }),
  junction: ({ item, io, on }) => answered(io, on, { type: 'check-junction', node: /** @type {JunctionItem} */ (item).id, on: true }),
  cross: ({ item, io, on }) => answered(io, on, { type: 'split-junction', node: /** @type {JunctionItem} */ (item).id, zScale: on.zum }),
  unclear: ({ m, item, io, on }) => ('segments' in item ? cannotTell(io, on, m, item) : answered(io, on, { type: 'unclear-junction', node: item.id, on: true })),
  agree: ({ m, item, io, on }) => agreed(io, on, m, /** @type {VesselItem} */ (item)),
  'not-a-vessel': ({ m, item, io, on }) => { const v = /** @type {VesselItem} */ (item); return answered(io, on, v.drawn ? { type: 'delete-segment', segments: ids(m, v) } : { type: 'decide', segments: ids(m, v), verdict: 'rejected' }); },
  narrower: ({ m, item, io, on }) => step(io, on, m, /** @type {VesselItem} */ (item), -STEP_UM),
  wider: ({ m, item, io, on }) => step(io, on, m, /** @type {VesselItem} */ (item), STEP_UM),
  reset: ({ m, item, io, on }) => step(io, on, m, /** @type {VesselItem} */ (item), null),
};

// The image's channels on the number keys (req/shell/image/channel-keys): 1 is the first channel, 9 the ninth. A key held
// shows a hidden channel or hides a shown one until let go; a click on its cap keeps it.
/** @import { StudyActions } from "../study_contract.js" */
/** @import { ViewChannel } from "./viewer2d.js" */
/** @import { Action } from "../actions.js" */

const MOST = 9;

// a channel's colour under the cap's number: dark ink on a light colour, light on a dark one
/** @param {string} colour "#rrggbb" */
export function inkOn(colour) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  return 0.3 * r + 0.59 * g + 0.11 * b > 170 ? "dark" : "light";
}

// channels() is those with a row now, none while no image is open; flip(channel) shows or hides one. draw() puts
// each channel's name and colour on its cap, one kept for as long as there is a channel for it.
/**
 * @param {{ actions: { add(spec: import("../study_contract.js").ViewerActionSpec, signal: AbortSignal): Action | void, refresh(): void }, channels: () => ViewChannel[], flip: (c: ViewChannel) => void }} parts
 */
export function channelKeys({ actions, channels, flip }) {
  /** @type {{ a: Action, gone: AbortController }[]} */
  const made = [];
  function make(/** @type {number} */ k) {
    const gone = new AbortController();
    // the channel a held key flipped: another image's is not flipped back as the key is let go
    let /** @type {ViewChannel | null} */ held = null;
    const a = actions.add({
      id: `channel-key-${k + 1}`, label: "", keys: [`Digit${k + 1}`, `Numpad${k + 1}`], kind: "hold", legend: true, cap: { row: "channels", at: k },
      active: () => k < channels().length, on: () => !!channels()[k]?.on,
      handler: (phase) => {
        const c = channels()[k];
        if (phase === "up") { if (held && held === c) flip(c); held = null; return; }
        if (!c) return;
        if (phase === "down") held = c;
        flip(c);
      },
    }, gone.signal);
    if (a) made.push({ a, gone });
  }
  return {
    draw() {
      const now = channels().slice(0, MOST);
      while (made.length < now.length) make(made.length);
      for (const { gone } of made.splice(now.length)) gone.abort();
      now.forEach((c, k) => {
        const { label, row } = made[k].a, name = /** @type {HTMLElement} */ (label.querySelector(".key-label"));
        if (name.textContent !== c.name) name.textContent = c.name;
        label.dataset.help = `${c.name}: hold ${k + 1} to show or hide it while held; click to keep it`;
        row.dataset.ink = inkOn(c.colour); row.style.setProperty("--ch", c.colour);
      });
      actions.refresh();
    },
  };
}

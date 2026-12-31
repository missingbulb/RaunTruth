// The Microglia Finder's summary (req/shell/study/parts): the cells inside the summary's mask (req/shell/summary/mask)
// counted, those the tagger rejected aside; CD68 inside the cells' outlines against outside them (model/cd68.js); and
// the cells' shapes as the finder measured them. In the Summary box and as the shell's Download Summary saves it.
import { decode } from "../model/masks.js";
import { tally } from "../model/cd68.js";
/** @import { Frozen, PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { SummaryRow } from "../../../../web/models/summary_download.js" */
/** @import { Cell } from "../model/gt_actions.js" */
/** @import { Outline } from "../model/masks.js" */
/** @import { MgPartShell, MgShared, MgSnapshot, CellShape, FoundShape } from "../microglia.js" */

// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html", style = "summary.css";

// the mask's region as a pixel map, read on a grid of this many pixels and filled between
const GRID = 2;
// the shapes the summary gives the median of, by the finder's name, with its row's label and unit
/** @type {[measure: keyof CellShape, label: string, unit: string][]} */
const SHAPES = [
  ["area", "Cell area, median", "µm²"],
  ["soma_area", "Soma area, median", "µm²"],
  ["primary", "Primary processes, median", "per cell"],
  ["tips", "Process tips, median", "per cell"],
  ["junctions", "Branch points, median", "per cell"],
  ["length", "Process length, median", "µm per cell"],
  ["sholl_max", "Sholl intersections at most (circles), median", "per cell"],
  ["shell_max", "Branches at most (path shells), median", "per cell"],
  ["solidity", "Solidity (area / hull), median", "ratio"],
];
/** @param {number[]} v */
const median = (v) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** @param {number | null} v */
const pct = (v) => (v == null ? "–" : `${Math.round(v * 100)}%`);
/** @param {unknown} a @param {unknown} b */
const same = (a, b) => a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));

/** @param {MgPartShell} shell @param {Frozen<MgShared>} shared @returns {PartHooks["summary-box"]} */
export function mount(shell, shared) {
  const { $ } = shell, w = shell.watched;
  // the region's pixels, 1 inside: null over the whole image with no mask
  /** @param {number} W @param {number} H */
  const regionOf = (W, H) => {
    if (!shell.mask.polygons().length) return null;
    const r = new Uint8Array(W * H);
    for (let y = 0; y < H; y += GRID) for (let x = 0; x < W; x += GRID) {
      if (!shell.mask.inside(x + GRID / 2, y + GRID / 2)) continue;
      for (let dy = 0; dy < GRID && y + dy < H; dy++) r.fill(1, (y + dy) * W + x, (y + dy) * W + Math.min(W, x + GRID));
    }
    return r;
  };
  /** @param {{cells: readonly Cell[] | null}} counts */
  const draw = ({ cells: all }) => {
    const box = /** @type {HTMLElement} */ ($("#mg-summary"));
    if (!all) { box.replaceChildren(); shell.put(box, { classes: { dim: true } }); shell.summary.set(null); return; }
    const masked = shell.mask.polygons().length > 0, cells = all.filter((c) => c.verdict !== "no" && shell.mask.inside(c.x, c.y)), approved = cells.filter((c) => c.verdict === "yes").length;
    const outlined = cells.filter((c) => c.mask);
    /** @type {SummaryRow[]} */
    const rows = [
      { measurement: "Microglia", unit: "cells", value: cells.length },
      { measurement: "Approved by you", unit: "cells", value: approved },
      { measurement: "Outlined", unit: "cells", value: outlined.length }];
    const { maps, shapes } = shared.found();
    let t = null;
    if (maps && outlined.length) {
      t = tally({ cells: /** @type {Outline[]} */ (outlined.map((c) => decode(c.mask))), signal: maps.cd68, iba1: maps.iba1, W: maps.W, H: maps.H, region: regionOf(maps.W, maps.H), um: maps.um });
      rows.push(
        { measurement: "CD68 inside the cells", unit: "share of CD68 area", value: t.inside },
        { measurement: "CD68 inside the cells and 1 µm around", unit: "share of CD68 area", value: t.insideWithBand },
        { measurement: "CD68 inside the cells, by intensity", unit: "share of CD68 signal", value: t.insideByIntensity },
        { measurement: "CD68 inside over outside", unit: "area ratio", value: t.ratio },
        { measurement: "CD68 density in the cells", unit: "share of cell area", value: t.densityIn },
        { measurement: "CD68 density outside the cells and Iba1", unit: "share of area", value: t.densityOut },
        { measurement: "CD68 enrichment in the cells", unit: "density ratio", value: t.enrichment });
    }
    // the finder's measures hold only for an outline the tagger left as it was
    const measured = /** @type {FoundShape[]} */ (outlined.map((c) => shapes.get(c.id)).filter((s, i) => s && same(s.of, outlined[i].mask)));
    if (measured.length) {
      rows.push({ measurement: "Measured as found", unit: "cells", value: measured.length });
      for (const [k, label, unit] of SHAPES) rows.push({ measurement: label, unit, value: median(measured.map((s) => s[k]).filter((v) => v != null)) });
    }
    shell.put(box, { classes: { dim: false } });
    const n = document.createElement("span"), cd = document.createElement("span");
    n.className = "mg-sum-count"; n.textContent = `${cells.length}`;
    cd.className = "mg-sum-cd68"; cd.textContent = t ? `CD68 in cells ${pct(t.inside)}` : "";
    shell.redraw(box, n, cd);
    shell.summary.set({ over: masked ? "the mask" : "the whole image", rows });
  };
  const counts = /** @param {MgSnapshot} s */ (s) => ({ cells: s.result?.cells ?? null, mask: s.ui.mask });
  w.watch("counts", counts, draw, { same: w.shallow });
  shared.onFound(() => draw(counts(w.get())));
  return {};
}

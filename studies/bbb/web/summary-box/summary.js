// The BBB Leakage study's summary (req/shell/study/parts, req/bbb/truth/summary): the stack's four primary endpoints,
// IgG-positive volume fraction and mean IgG inside the vascular compartment and outside it, each beside its denominator;
// the secondary numbers; and the run's QC flags. A value the algorithm could not give shows as a dash with the flag that
// says why in its hover help, never as 0. In the Summary box and as the shell's Download Summary saves it.
/** @import { PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { SummaryRow } from "../../../../web/models/summary_download.js" */
/** @import { Metrics } from "../model/gt_actions.js" */
/** @import { BbbPartShell, BbbSnapshot } from "../bbb.js" */
/**
 * @typedef {{voxels?: number, volume_um3?: number | null, positive_pct?: number | null, mean?: number | null}} Compartment
 * @typedef {{primary?: {[k: string]: number | null}, secondary?: {[k: string]: number | null}, compartments?: {[name: string]: Compartment}, qc?: string[]}} Measured
 */

// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html", style = "summary.css";

/** @param {number | null | undefined} v @param {number} digits */
const fmt = (v, digits) => (v == null ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: digits }));

/** @param {BbbPartShell} shell @returns {PartHooks["summary-box"]} */
export function mount(shell) {
  const { $ } = shell, w = shell.watched;
  /** @param {Metrics | null} metrics */
  const draw = (metrics) => {
    const box = /** @type {HTMLElement} */ ($("#bbb-summary"));
    const m = /** @type {Measured | null} */ (metrics);
    if (!m?.primary) { box.replaceChildren(); shell.put(box, { classes: { dim: true } }); shell.summary.set(null); return; }
    const p = m.primary, s = m.secondary ?? {}, qc = m.qc ?? [], comp = m.compartments ?? {};
    const inside = comp.vascular ?? {}, outside = comp.extravascular ?? {};
    // the flags a missing value of a compartment owes to: its own, else the stack's z-step for a volume
    const flagOf = /** @param {string} name @param {boolean} [volume] */ (name, volume = false) =>
      qc.filter((q) => q.startsWith(name + ":") || (volume && q.startsWith("z-step"))).join("; ");
    /** @param {number | null | undefined} v @param {number} digits @param {string} unit @param {string} flag */
    const cell = (v, digits, unit, flag) => {
      const td = document.createElement("td");
      td.textContent = v == null ? "—" : fmt(v, digits) + unit;
      if (v == null && flag) td.dataset.help = flag;
      return td;
    };
    /** @param {string} label @param {HTMLTableCellElement[]} cells */
    const row = (label, ...cells) => { const tr = document.createElement("tr"), th = document.createElement("th"); th.textContent = label; tr.append(th, ...cells); return tr; };
    const head = document.createElement("tr");
    for (const t of ["", "Inside", "Outside"]) { const th = document.createElement("th"); th.textContent = t; head.append(th); }
    const primary = document.createElement("table");
    primary.className = "bbb-sum-primary";
    primary.append(head,
      row("IgG+ volume", cell(p.igg_positive_pct_inside, 2, " %", flagOf("vascular")), cell(p.igg_positive_pct_outside, 2, " %", flagOf("extravascular"))),
      row("Mean IgG", cell(p.igg_mean_inside, 1, "", flagOf("vascular")), cell(p.igg_mean_outside, 1, "", flagOf("extravascular"))),
      row("Voxels", cell(inside.voxels, 0, "", flagOf("vascular")), cell(outside.voxels, 0, "", flagOf("extravascular"))),
      row("Volume, µm³", cell(inside.volume_um3, 0, "", flagOf("vascular", true)), cell(outside.volume_um3, 0, "", flagOf("extravascular", true))));
    const secondary = document.createElement("table");
    secondary.className = "bbb-sum-secondary";
    const tissue = flagOf("tissue");
    secondary.append(
      row("CD31, of tissue", cell(s.cd31_pct, 2, " %", tissue)),
      row("Vascular, of tissue", cell(s.vascular_pct, 2, " %", tissue)),
      row("Leakage burden", cell(s.leakage_burden_pct, 2, " %", tissue)),
      row("Outside / inside mean", cell(s.outside_inside_ratio, 3, "", flagOf("vascular") || flagOf("extravascular"))));
    const flags = document.createElement("ul");
    flags.className = "bbb-sum-qc";
    for (const q of qc) { const li = document.createElement("li"); li.textContent = q; flags.append(li); }
    shell.put(box, { classes: { dim: false } });
    // redrawn whole: figures alone, nothing that takes the keyboard or scrolls
    box.replaceChildren(primary, secondary, flags);
    /** @type {SummaryRow[]} */
    const rows = [
      { measurement: "IgG-positive volume fraction, inside", unit: "%", value: p.igg_positive_pct_inside ?? null },
      { measurement: "IgG-positive volume fraction, outside", unit: "%", value: p.igg_positive_pct_outside ?? null },
      { measurement: "Mean IgG intensity, inside", unit: "AU", value: p.igg_mean_inside ?? null },
      { measurement: "Mean IgG intensity, outside", unit: "AU", value: p.igg_mean_outside ?? null },
      { measurement: "Vascular compartment", unit: "voxels", value: inside.voxels ?? null },
      { measurement: "Extravascular space", unit: "voxels", value: outside.voxels ?? null },
      { measurement: "Vascular compartment", unit: "µm³", value: inside.volume_um3 ?? null },
      { measurement: "Extravascular space", unit: "µm³", value: outside.volume_um3 ?? null },
      { measurement: "CD31 of tissue", unit: "%", value: s.cd31_pct ?? null },
      { measurement: "Vascular compartment of tissue", unit: "%", value: s.vascular_pct ?? null },
      { measurement: "Leakage burden", unit: "% of tissue", value: s.leakage_burden_pct ?? null },
      { measurement: "Outside / inside mean IgG", unit: "ratio", value: s.outside_inside_ratio ?? null },
      ...qc.map((q) => ({ measurement: "QC flag", unit: "", value: q })),
    ];
    shell.summary.set({ over: "the whole stack", rows });
  };
  w.watch("metrics", /** @param {BbbSnapshot} s */ (s) => s.result?.metrics ?? null, draw);
  return {};
}

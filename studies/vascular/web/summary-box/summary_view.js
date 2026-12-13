// The Summary box: what the vessel model adds up to over the tissue the shell's mask outlines, at three levels - the
// whole image (summary.js), each sub-network and each branch (networks.js) - as numbers and as pictures. The mask is
// lassoed on the stack seen from straight above and runs through every slice (req/shell/summary/mask).
import { summarize, nearestVessel } from './summary.js';
import { networks } from './networks.js';
import * as Mo from '../model/model.js';
/** @import { StudyViewer } from "../../../../web/study/study_contract.js" */
/** @import { SummaryRow } from "../../../../web/models/summary_download.js" */
/** @import { Model } from "../model/model.js" */
/** @import { VascularPart, VascularSnapshot } from "../vascular.js" */
/** @import { Component } from "./networks.js" */
/** @import { Stats } from "./summary.js" */

/** @typedef {ReturnType<typeof networks>} Net */
/** @typedef {ReturnType<typeof summarize> & { nearest: ReturnType<typeof nearestVessel> }} Numbers */
/** @typedef {Stats & { readonly p90?: number, readonly p95?: number }} HistStats */
/** @typedef {{ readonly key: string, readonly [attr: string]: string }} GroupItem */
/**
 * @template T
 * @typedef {{ first(): Element | undefined, set(items: readonly T[]): void }} Kept
 */
/**
 * @typedef {{ note: Element, tiles: Element, nets: HTMLElement, svg: Element, field: Element, route: Element, shares: Element,
 *   head: Element, paths: Element, none: Element, rest: Element, heat: Element, groups: Kept<GroupItem>, rows: Kept<string>,
 *   masks: Kept<string> }} Frame
 */

/** @type {Map<number, Intl.NumberFormat>} */
const formats = new Map();
const format = (/** @type {number} */ d) => formats.get(d) || /** @type {Intl.NumberFormat} */ (formats.set(d, new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })).get(d));
const fmt = (/** @type {number | null | undefined} */ v, d = 1) => (Number.isFinite(v) ? format(d).format(/** @type {number} */ (v)) : '–');
const pct = (/** @type {number | null | undefined} */ v, d = 0) => (Number.isFinite(v) ? `${fmt(100 * /** @type {number} */ (v), d)}%` : '–');
// the sub-networks drawn in a colour of their own; the rest share one
const COLOURED = 3;
const tone = (/** @type {Component} */ c) => (/** @type {number} */ (c.rank) <= COLOURED ? `c${c.rank}` : 'c0');

let /** @type {StudyViewer['three']} */ V, /** @type {VascularPart} */ shell, /** @type {() => Model | null} */ model = () => null,
  /** @type {[number, number][][]} */ mask = [], /** @type {[number, number][][]} */ damaged = [],
  /** @type {{ readonly [measure: string]: unknown } | null} */ last = null, /** @type {Net | null} */ net = null,
  /** @type {Numbers['nearest'] | null} */ near = null;
// what a person chose in the box, kept across redraws: the table's order, the sub-network picked, the distance asked of
let sortBy = 'lengthUm', sortDown = true, /** @type {string | null | undefined} */ picked = null, farUm = 30;
const $ = (/** @type {string} */ id) => document.getElementById(id);

// sh: the study's shell; current(s): the model a snapshot of its watched state adds up. The numbers follow that model and
// the shell's mask, drawn once however many changes come in one event, and never for a drag's preview.
/**
 * @param {VascularPart} sh
 * @param {(s: VascularSnapshot) => Model | null} current
 */
export function init(sh, current) {
  shell = sh; V = sh.viewer.three; model = () => current(sh.watched.get());
  V.onSpacing(render, shell.signal);
  sh.watched.watch('numbers', (s) => ({ m: current(s), mask: s.ui.mask }), render, { same: sh.watched.shallow });
  // the model in a line, over the box; with none, once a stack is open, how to get one
  sh.watched.watch('facts', (s) => ({ m: current(s), edits: sh.gt.count(), image: s.page.image }), ({ m, edits, image }, was) => {
    if (m) /** @type {HTMLElement} */ ($('model-facts')).textContent = facts(m, edits);
    else if (was?.m || image) /** @type {HTMLElement} */ ($('model-facts')).textContent = 'No vessel model yet: Run algorithm draws one.';
  }, { same: sh.watched.shallow });
  const box = /** @type {HTMLElement} */ ($('vm-summary'));
  box.addEventListener('click', clicked);
  box.addEventListener('input', (e) => { if (/** @type {HTMLInputElement} */ (e.target).id === 'vm-far') { farUm = Math.max(0, +/** @type {HTMLInputElement} */ (e.target).value || 0); farLine(); } });
  box.addEventListener('pointerover', (e) => { const c = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-c]')); focus(c ? c.dataset.c : picked); });
  box.addEventListener('pointerleave', () => focus(picked));
}

export const inspect = () => ({ mask, summary: last, networks: net && { ...net, components: net.components.map(({ branchList: _b, longestPath: _p, ...c }) => c) } });

// a model's counts, its vessels to review, its dense and damaged areas, and the edits made to it
/**
 * @param {Model} m
 * @param {number} edits
 */
function facts(m, edits) {
  const s = Mo.stats(m), v = Mo.pieceCounts(m);
  return `${m.status === 'corrected' ? 'Corrected' : 'Draft'} model of ${m.source}: ` +
    `${v.vessel + v.accepted} vessel edges, ${s.junctions} junctions, ${s.tips} tips, ${m.slices} slices. ` +
    (v.candidate || v.accepted || v.rejected ? `${v.candidate} low-confidence vessel${v.candidate === 1 ? '' : 's'} to review` +
      `${s.pendingJunctions ? ` (they would add up to ${s.pendingJunctions} junctions)` : ''}, ${v.accepted} approved, ${v.rejected} declined. ` : '') +
    (m.dense_regions?.length ? `${m.dense_regions.length} area${m.dense_regions.length === 1 ? '' : 's'} with far more junctions ` +
      'than the rest of the stack, likely traced wrong, outlined in amber. ' : '') +
    (m.excluded_regions?.length ? `${m.excluded_regions.length} damaged area${m.excluded_regions.length === 1 ? '' : 's'} ` +
      `(${(100 * Mo.excludedFraction(m)).toFixed(1)}% of the field, hatched) left out of the analysis, with the ${v.excluded} ` +
      `vessel edge${v.excluded === 1 ? '' : 's'} in ${m.excluded_regions.length === 1 ? 'it' : 'them'}. ` : '') +
    (edits ? `${edits} edit${edits === 1 ? '' : 's'} so far.` : 'No edits yet.');
}

// ---------- the numbers ----------
// the shell's outlines are in the image's pixels; the model's, in µm
function read() {
  const um = shell.page.get('image')?.um || 1, toUm = (/** @type {readonly (readonly number[])[]} */ p) => p.map(/** @returns {[number, number]} */ ([x, y]) => [x * um, y * um]);
  // the image's damaged areas, whatever model is shown (req/vascular/model/damaged)
  mask = shell.mask.polygons().map(toUm); damaged = shell.mask.damaged().map(toUm);
}
// the box's frame, made once a model is there: what every redraw writes into, the sub-networks' rows and their places
// on the map kept from one redraw to the next
/** @type {Frame | null} */
let frame = null;
/**
 * @param {HTMLElement} box
 * @returns {Frame}
 */
function framed(box) {
  if (frame) return frame;
  box.replaceChildren(shell.template('vm-frame'));
  /** @type {Element} */ (box.querySelector('#vm-far')).setAttribute('value', String(farUm));
  const q = (/** @type {string} */ sel) => /** @type {Element} */ (box.querySelector(sel)), svg = q('#vm-net-map'), route = q('.route');
  // a sub-network's place on the map held by its paths, so one whose colour or figures alone changed keeps them
  const groups = kept(svg, (/** @type {GroupItem} */ g) => /** @type {Element} */ (parsed(`<svg>${group(g)}</svg>`).firstChild), () => route,
    (n, g, was) => { for (const k of ['data-c', 'class', 'data-help']) if (g[k] !== was[k]) n.setAttribute(k, g[k]); });
  frame = {
    note: q('.note'), tiles: q('.vm-tiles'), nets: /** @type {HTMLElement} */ (q('[data-s="nets"]')), svg, field: q('.field'), route, shares: q('[data-s="shares"]'),
    head: q('thead'), paths: q('[data-s="paths"]'), none: q('[data-s="none"]'), rest: q('[data-s="rest"]'), heat: q('[data-s="heat"]'),
    groups, rows: kept(q('tbody'), (/** @type {string} */ h) => /** @type {Element} */ (parsed(`<table><tbody>${h}</tbody></table>`).querySelector('tr')), () => null),
    masks: kept(svg, (/** @type {string} */ h) => /** @type {Element} */ (parsed(`<svg>${h}</svg>`).firstChild), () => groups.first() ?? route),
  };
  return frame;
}
/** @type {HTMLTemplateElement | null} */
let tpl = null;
const parsed = (/** @type {string} */ html) => { (tpl ||= document.createElement('template')).innerHTML = html; return /** @type {Element} */ (tpl.content.firstChild); };
// el's markup written only where it is not the same
/** @type {WeakMap<Element, string>} */
const wrote = new WeakMap();
const write = (/** @type {Element} */ el, /** @type {string} */ html) => { if (wrote.get(el) !== html) { wrote.set(el, html); el.innerHTML = html; } };
const attr = (/** @type {Element} */ el, /** @type {string} */ k, /** @type {string} */ v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };

// The children of parent made from a list of items, one each, in its order, before anchor(): an item is its markup, or
// {key, ...} where refresh(node, item, was) brings a child up to the item held under the same key. A child whose item is
// in the new list stays, one whose item is not is removed, and an item new to the list is made into a child, so a
// change to one item rewrites that item alone.
/**
 * @template {string | { readonly key: string }} T
 * @param {Node} parent
 * @param {(it: T) => Element} make
 * @param {() => Node | null} anchor
 * @param {(node: Element, it: T, was: T) => void} [refresh]
 * @returns {Kept<T>}
 */
function kept(parent, make, anchor, refresh) {
  let /** @type {{ node: Element, it: T }[]} */ order = [], /** @type {Map<string, { node: Element, it: T }>} */ byKey = new Map();
  const keyOf = (/** @type {T} */ it) => (typeof it === 'string' ? it : it.key);
  return {
    first: () => order[0]?.node,
    set(items) {
      const /** @type {Map<string, { node: Element, it: T }>} */ next = new Map(), want = items.map((it) => {
        const k = keyOf(it), had = byKey.get(k);
        let node = had?.node;
        if (!node) node = make(it);
        else if (refresh && /** @type {{ it: T }} */ (had).it !== it) refresh(node, it, /** @type {{ it: T }} */ (had).it);
        const e = { node, it }; next.set(k, e); return e;
      });
      for (const [k, e] of byKey) if (next.get(k)?.node !== e.node) e.node.remove();
      const live = order.map((e) => e.node).filter((n) => n.isConnected), placed = new Set();
      let j = 0;
      for (const { node } of want) {
        while (j < live.length && placed.has(live[j])) j++;
        if (live[j] === node) j++;
        else parent.insertBefore(node, live[j] ?? anchor());
        placed.add(node);
      }
      order = want; byKey = next;
    },
  };
}

function render() {
  read();
  const m = model(), box = /** @type {HTMLElement} */ ($('vm-summary'));
  if (!m) { last = net = near = null; frame = null; box.replaceChildren(); shell.summary.set(null); return; }
  const o = { mask, damaged, zStepUm: V.S.zs };
  const s = { ...summarize(m, o), nearest: nearestVessel(m, o) };
  net = networks(m, o); near = s.nearest;
  if (picked && !net.components.some((c) => c.id === picked)) picked = null;
  last = { ...s, branchLength: strip(s.branchLength), diameter: strip(s.diameter), tortuosity: strip(s.tortuosity), nearest: strip(s.nearest), masked: mask.length };
  const where = mask.length ? `inside the mask (${mask.length} area${mask.length === 1 ? '' : 's'})` : 'over the whole field';
  const dmg = m.excluded_regions?.length || damaged.length ? ', damaged areas left out' : '';
  shell.summary.set({ over: `${mask.length ? `a mask of ${mask.length} area${mask.length === 1 ? '' : 's'}` : 'the whole field'}${dmg}`, rows: rows(s, net) });
  const C = net.components, big = C[0], border = C.filter((c) => c.touchesBorder).length, f = framed(box);
  write(f.note, `Confirmed vessels ${where}${dmg}: ${fmt(s.tissueMm3 * 1e9 / 1e6, 2)} × 10⁶ µm³ of tissue, all ${m.slices} slices at ${fmt(V.S.zs, 2)} µm.`);
  write(f.tiles, `
      ${tile('Vascular volume fraction', pct(s.volumeFraction, 2), '', 'the model\'s tubes, πr² along each vessel')}
      ${tile('Vessel length density', fmt(s.lengthDensity, 0), 'mm/mm³', `${fmt(s.lengthUm / 1000, 2)} mm in all`)}
      ${tile('Junction density', fmt(s.junctionDensity, 0), '/mm³', `${s.junctions} junctions · ${fmt(s.junctionsPerMm, 1)} per mm of vessel`)}
      ${tile('Branch density', fmt(s.branchDensity, 0), '/mm³', `${s.branches} branches`)}
      ${tile('Mean branch length', fmt(s.branchLength.mean), 'µm', `junction to junction, n ${s.branchLength.n}`)}
      ${tile('Sub-networks', String(C.length), '', big ? `the largest holds ${pct(big.share)} of the length · ${border} touch the border` : 'none')}`);
  if (f.nets.hidden !== !C.length) f.nets.hidden = !C.length;
  write(f.none, C.length ? '' : '<p class="dim">No confirmed vessels to group.</p>');
  map(m, f);
  write(f.shares, C.length ? shares(C) : '');
  table(C, f);
  write(f.paths, C.length ? hist('Longest shortest path per sub-network, µm', stats(C.map((c) => c.longestPathUm)), { d: 0, unit: 'sub-networks' }) : '');
  write(f.rest, `<h4>Junctions and branching</h4>
    ${degreeChart(net.degrees)}
    ${hist('3D branching angle between branches at a junction, °', net.angles, { d: 0, lo: 0, hi: 180, bins: 18, unit: 'pairs' })}
    <h4>Per branch</h4>
    ${hist('Branch length, junction to junction, µm', s.branchLength)}${hist('Vessel diameter, µm', s.diameter)}${hist('Vessel tortuosity (length ÷ end-to-end)', s.tortuosity, { d: 2 })}
    <h4>Tissue to the nearest vessel</h4>
    ${hist(`Nearest-vessel distance, to the nearest wall, µm, from tissue points ${fmt(s.nearest.spacingUm)} µm apart`, s.nearest, { marks: /** @type {[string, number][]} */ ([['median', s.nearest.med], ['90th', s.nearest.p90], ['95th', s.nearest.p95]]), unit: 'points' })}`);
  write(f.heat, heat(net.grid));
  farLine(); focus(picked);
}
const strip = (/** @type {{ readonly v: unknown, readonly beyond?: unknown, readonly [k: string]: unknown }} */ { v: _v, beyond: _b, ...rest }) => rest;
const stats = /** @returns {Stats} */ (/** @type {readonly (number | null | undefined)[]} */ xs) => { const v = /** @type {number[]} */ (xs.filter(Number.isFinite)).sort((a, b) => a - b), n = v.length; if (!n) return { n, v }; const mean = v.reduce((a, b) => a + b, 0) / n; return { n, v, mean, sd: Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(n - 1, 1)), med: n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2, min: v[0], max: v[n - 1] }; };

function farLine() {
  const out = $('vm-far-out'); if (!out || !near) return;
  const text = near.n ? `${pct(near.beyond(farUm), 1)} of it` : '–';
  if (out.textContent !== text) out.textContent = text;
}

/** @param {MouseEvent} e */
function clicked(e) {
  const h = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('th[data-sort]'));
  if (h) { const k = /** @type {string} */ (h.dataset.sort); sortDown = sortBy === k ? !sortDown : true; sortBy = k; table(/** @type {Net} */ (net).components, /** @type {Frame} */ (frame)); focus(picked); return; }
  const dl = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-dl]'));
  if (dl) { download(/** @type {string} */ (dl.dataset.dl)); return; }
  const c = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-c]'));
  if (c) { picked = picked === c.dataset.c ? null : c.dataset.c; focus(picked); }
}

// one sub-network brought forward on the map and in the table, with its longest shortest path drawn over it
/** @param {string | null | undefined} id */
function focus(id) {
  const svg = $('vm-net-map'); if (!svg) return;
  svg.classList.toggle('focus', !!id);
  for (const g of /** @type {NodeListOf<SVGGElement>} */ (svg.querySelectorAll('g[data-c]'))) g.classList.toggle('on', g.dataset.c === id);
  for (const r of /** @type {NodeListOf<HTMLTableRowElement>} */ (document.querySelectorAll('#vm-net-table tr[data-c]'))) { r.classList.toggle('on', r.dataset.c === id); r.classList.toggle('picked', r.dataset.c === picked); }
  const c = /** @type {Net} */ (net).components.find((x) => x.id === id);
  attr(/** @type {Element} */ (svg.querySelector('.route')), 'd', c?.longestPath.length ? 'M' + c.longestPath.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L') : '');
}
// a sub-network's figures, the tooltip of its place on the map
const about = (/** @type {Component} */ c) => `${fmt(c.lengthUm, 0)} µm of vessel (${pct(c.share, 1)}), ${c.junctions} junctions, ${c.tips} tips${c.borderTips ? ` (${c.borderTips} at the border)` : ''}; longest shortest path ${fmt(c.longestPathUm, 0)} µm, dashed; longest trail, no segment twice, ${c.trailExact ? '' : 'at least '}${fmt(c.longestTrailUm, 0)} µm`;

const tile = (/** @type {string} */ label, /** @type {string} */ value, /** @type {string} */ unit, /** @type {string} */ sub) => `<div class="vm-tile"><div class="k">${label}</div><div class="v"><b>${value}</b> ${unit}</div><div class="dim">${sub}</div></div>`;

// the counted network from straight above, each sub-network in its colour, the largest drawn last
/**
 * @param {Model} m
 * @param {Frame} f
 */
function map(m, f) {
  const W = (m.size_px[0] * m.um_per_px).toFixed(1), H = (m.size_px[1] * m.um_per_px).toFixed(1);
  attr(f.svg, 'viewBox', `0 0 ${W} ${H}`); attr(f.field, 'width', W); attr(f.field, 'height', H);
  f.masks.set(mask.map((p) => `<path class="mask" d="M${p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z"/>`));
  f.groups.set(/** @type {Net} */ (net).components.slice().reverse().map((c) => ({ key: c.branchList.map((b) => `<path d="M${b.path.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('L')}"/>`).join(''),
    'data-c': /** @type {string} */ (c.id), class: tone(c), 'data-help': about(c) })));
}
const group = (/** @type {GroupItem} */ g) => `<g data-c="${shell.esc(g['data-c'])}" class="${g.class}" data-help="${g['data-help']}">${g.key}</g>`;

// how the vessel length shares out between the sub-networks: one bar, the coloured ones and the rest
/** @param {readonly Component[]} C */
function shares(C) {
  const top = C.slice(0, COLOURED), rest = C.slice(COLOURED), restShare = rest.reduce((t, c) => t + /** @type {number} */ (c.share), 0);
  /** @type {{ cls: string, share: number, label: string, id?: string }[]} */
  const parts = [...top.map((c) => ({ cls: tone(c), share: /** @type {number} */ (c.share), label: '', id: c.id })), ...(rest.length ? [{ cls: 'c0', share: restShare, label: `${rest.length} more ` }] : [])];
  const bar = parts.map((p) => `<span class="${p.cls}" style="flex-grow:${Math.max(p.share, 0.002)}"${p.id ? ` data-c="${shell.esc(p.id)}"` : ''} data-help="${p.label ? `${p.label.trim()}: ` : ''}${pct(p.share, 1)} of the length"></span>`).join('');
  const legend = parts.map((p) => `<span${p.id ? ` data-c="${shell.esc(p.id)}"` : ''}><i class="${p.cls}"></i>${p.label}${pct(p.share, p.share < 0.1 ? 1 : 0)}</span>`).join('');
  return `<div class="vm-share-label dim">Share of the vessel length</div><div class="vm-share">${bar}</div><div class="vm-legend">${legend}</div>`;
}

/** @type {[key: string, title: string, cell: (c: Component) => string | number][]} */
const COLS = [
  ['lengthUm', 'Length µm', (c) => `<i class="${tone(c)}"></i>${fmt(c.lengthUm, 0)} <span class="dim">${pct(c.share, /** @type {number} */ (c.share) < 0.1 ? 1 : 0)}</span>`],
  ['junctions', 'Junct.', (c) => c.junctions],
  ['tips', 'Tips', (c) => `${c.tips}${c.borderTips ? ` <span class="dim">(${c.borderTips} at border)</span>` : ''}`],
  ['branches', 'Branches', (c) => c.branches],
  ['longestPathUm', 'Longest shortest path µm', (c) => fmt(c.longestPathUm, 0)],
  ['longestTrailUm', 'Longest trail µm', (c) => `${c.trailExact ? '' : '≥ '}${fmt(c.longestTrailUm, 0)}`],
  ['medBranch', 'Median branch µm', (c) => fmt(c.branchLength.med, 0)],
  ['medDiameter', 'Median ⌀ µm', (c) => fmt(c.diameter.med, 1)],
  ['meanTortuosity', 'Tortuosity', (c) => fmt(c.tortuosity.mean, 2)],
  ['junctionsPerMm', 'Junct./mm', (c) => fmt(c.junctionsPerMm, 1)],
  ['touchesBorder', 'Border', (c) => (c.touchesBorder ? (c.touchesSide ? 'side' : 'top/bottom') : '–')],
];
const key = (/** @type {Component} */ c, /** @type {string} */ k) => /** @type {{ readonly [k: string]: unknown }} */ ({ medBranch: c.branchLength.med, medDiameter: c.diameter.med, meanTortuosity: c.tortuosity.mean, touchesBorder: c.touchesBorder ? 1 : 0 })[k] ?? /** @type {{ readonly [k: string]: unknown }} */ (c)[k];
// the sub-networks' table in the order a person chose, a row each
/**
 * @param {readonly Component[]} C
 * @param {Frame} f
 */
function table(C, f) {
  const order = C.slice().sort((a, b) => { const x = key(a, sortBy), y = key(b, sortBy), u = Number.isFinite(x) ? /** @type {number} */ (x) : -Infinity, w = Number.isFinite(y) ? /** @type {number} */ (y) : -Infinity; return sortDown ? w - u : u - w; });
  write(f.head, C.length ? `<tr>${COLS.map(([k, t]) => `<th data-sort="${k}"${k === sortBy ? ` class="sorted ${sortDown ? 'down' : 'up'}"` : ''}>${t}</th>`).join('')}</tr>` : '');
  f.rows.set(order.map((c) => `<tr data-c="${shell.esc(c.id)}">${COLS.map(([, , g]) => `<td>${g(c)}</td>`).join('')}</tr>`));
}

// how many confirmed vessels meet at each point: tips, points along a vessel, junctions of three and of four or more
/** @param {{ readonly [degree: string]: number }} d */
function degreeChart(d) {
  const ks = [['1', 'tips'], ['2', 'along a vessel'], ['3', 'junctions'], ['4+', 'junctions']], top = Math.max(1, ...ks.map(([k]) => d[k]));
  const W = 300, H = 60, L = 6, T = 14, bw = W / ks.length;
  const bars = ks.map(([k, what], i) => { const h = (d[k] / top) * H, x = L + i * bw + 8; return `<rect class="bar${k === '2' ? ' quiet' : ''}" x="${x}" y="${T + H - h}" width="${bw - 16}" height="${Math.max(h, 0.5)}" rx="2"><title>${d[k]} points with ${k} vessel${k === '1' ? '' : 's'} (${what})</title></rect>
    <text x="${x + (bw - 16) / 2}" y="${T + H - h - 3}" text-anchor="middle" class="val">${d[k].toLocaleString('en-US')}</text>
    <text x="${x + (bw - 16) / 2}" y="${T + H + 12}" text-anchor="middle">${k}</text><text x="${x + (bw - 16) / 2}" y="${T + H + 23}" text-anchor="middle" class="dimt">${what}</text>`; }).join('');
  return `<div class="hist"><div>Node degree: vessels meeting at each of the model's points</div><svg viewBox="0 0 ${L + W + 2} ${T + H + 27}">${bars}<line class="grid" x1="${L}" x2="${L + W}" y1="${T + H}" y2="${T + H}"/></svg></div>`;
}

// Spatial heterogeneity: vessel length density in each cell of the grid from above, darker where denser
/** @param {Net['grid']} g */
function heat(g) {
  const top = Math.max(1e-9, ...g.cells.map((c) => c.density || 0)), s = g.cellUm;
  const cells = g.cells.map((c) => (c.tissue > 0 ? `<rect x="${c.i * s}" y="${c.j * s}" width="${s}" height="${s}" class="cell${c.tissue < 0.5 ? ' part' : ''}" style="fill-opacity:${(0.06 + 0.94 * ((c.density || 0) / top)).toFixed(3)}"><title>${fmt(c.density, 0)} mm/mm³ (${fmt(c.lengthUm, 0)} µm of vessel)${c.tissue < 0.5 ? ', under half tissue: left out of the CV' : ''}</title></rect>` : '')).join('');
  return `<div class="hist"><div>Vessel length density in ${s} µm squares from above: CV <b>${fmt(g.cv, 2)}</b> <span class="dim">over ${g.density.n} squares at least half tissue, ${fmt(g.density.min, 0)}–${fmt(g.density.max, 0)} mm/mm³</span></div>
    <svg class="vm-heat" viewBox="0 0 ${g.nx * s} ${g.ny * s}">${cells}</svg>
    <div class="vm-scale"><span>0</span><i></i><span>${fmt(top, 0)} mm/mm³</span></div></div>`;
}

// a histogram with a count axis, the mean as a line and one SD either side of it as a band, or marks of its own
/**
 * @param {string} label
 * @param {HistStats} s
 * @param {{ d?: number, lo?: number, hi?: number, bins?: number, marks?: readonly (readonly [name: string, at: number])[], unit?: string }} [look]
 */
function hist(label, s, { d = 1, lo: lo0, hi: hi0, bins = 20, marks, unit = 'branches' } = {}) {
  const W = 300, H = 60, L = 30, T = 6;
  if (!s.n) return `<div class="hist"><div>${label}: none</div></div>`;
  const lo = lo0 ?? /** @type {number} */ (s.min), hi = hi0 ?? (s.max === s.min ? /** @type {number} */ (s.min) + 1 : /** @type {number} */ (s.max)), cnt = new Array(bins).fill(0);
  for (const x of s.v) cnt[Math.max(0, Math.min(bins - 1, Math.floor(((x - lo) / (hi - lo)) * bins)))]++;
  const top = Math.max(...cnt), bw = W / bins, X = (/** @type {number} */ v) => L + Math.min(W, Math.max(0, ((v - lo) / (hi - lo)) * W)), Y = (/** @type {number} */ c) => T + H - (c / top) * H;
  const ticks = [...new Set([0, top])].map((t) => `<line class="grid" x1="${L}" x2="${L + W}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${L - 4}" y="${Y(t) + 3}" text-anchor="end">${t >= 1e4 ? Math.round(t / 1e3) + 'k' : t}</text>`).join('');
  const bars = cnt.map((c, k) => `<rect class="bar" x="${L + k * bw + 0.5}" y="${Y(c)}" width="${bw - 1}" height="${T + H - Y(c)}"><title>${c} ${unit}, ${fmt(lo + (k * (hi - lo)) / bins, d)}–${fmt(lo + ((k + 1) * (hi - lo)) / bins, d)}</title></rect>`).join('');
  const sd = s.sd || 0, mid = (lo + hi) / 2;
  // under the bars the SD band; over them the mean, or the marks asked for, each named
  const under = marks ? '' : `<rect class="sd" x="${X(/** @type {number} */ (s.mean) - sd)}" y="${T}" width="${X(/** @type {number} */ (s.mean) + sd) - X(/** @type {number} */ (s.mean) - sd)}" height="${H}"/>`;
  const over = marks
    ? marks.map(([name, v], k) => `<line class="mark" x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${T + H}"/><text class="marktext" x="${X(v) + (v > mid ? -2 : 2)}" y="${T + 8 + 9 * k}" text-anchor="${v > mid ? 'end' : 'start'}">${name}</text>`).join('')
    : `<line class="mean" x1="${X(/** @type {number} */ (s.mean))}" x2="${X(/** @type {number} */ (s.mean))}" y1="${T}" y2="${T + H}"/>`;
  const head = marks ? `median <b>${fmt(s.med, d)}</b>, 90th ${fmt(s.p90, d)}, 95th ${fmt(s.p95, d)}, mean ${fmt(s.mean, d)}, n ${s.n.toLocaleString('en-US')}`
    : `mean <b>${fmt(s.mean, d)}</b> ± ${fmt(sd, d)} SD, median ${fmt(s.med, d)}, n ${s.n.toLocaleString('en-US')}`;
  return `<div class="hist"><div>${label}: ${head}</div><svg viewBox="0 0 ${L + W + 2} ${T + H + 14}">
    ${ticks}${under}<g>${bars}</g>${over}
    <text x="${L}" y="${T + H + 12}">${fmt(lo, d)}</text><text x="${L + W}" y="${T + H + 12}" text-anchor="end">${fmt(hi, d)}</text></svg></div>`;
}

// ---------- what is saved ----------
// the summary as the shell's Download Summary saves it: a row per measurement, a distribution with its statistics
const dist = /** @returns {SummaryRow} */ (/** @type {string} */ measurement, /** @type {string} */ unit, /** @type {Stats} */ st) => ({ measurement, unit, n: st.n, mean: st.mean, sd: st.sd, median: st.med, min: st.min, max: st.max });
const rows = /** @returns {SummaryRow[]} */ (/** @type {Numbers} */ s, /** @type {Net} */ n) => [
  { measurement: 'Tissue volume', unit: 'mm³', value: s.tissueMm3 },
  { measurement: 'Vascular volume fraction', unit: '%', value: 100 * /** @type {number} */ (s.volumeFraction) },
  { measurement: 'Vessel length density', unit: 'mm/mm³', value: s.lengthDensity },
  { measurement: 'Vessel length', unit: 'µm', value: s.lengthUm },
  { measurement: 'Junction density', unit: 'per mm³', value: s.junctionDensity },
  { measurement: 'Junction density', unit: 'per mm of vessel', value: s.junctionsPerMm },
  { measurement: 'Junctions', unit: 'count', value: s.junctions },
  { measurement: 'Branch density', unit: 'per mm³', value: s.branchDensity },
  { measurement: 'Branches', unit: 'count', value: s.branches },
  dist('Branch length, junction to junction', 'µm', s.branchLength),
  dist('Vessel diameter', 'µm', s.diameter),
  dist('Vessel tortuosity', 'length ÷ end-to-end', s.tortuosity),
  dist('Nearest-vessel distance', 'µm', s.nearest),
  { measurement: 'Nearest-vessel distance, 90th percentile', unit: 'µm', value: s.nearest.p90 },
  { measurement: 'Nearest-vessel distance, 95th percentile', unit: 'µm', value: s.nearest.p95 },
  { measurement: `Tissue farther than ${farUm} µm from a vessel`, unit: '%', value: s.nearest.n ? 100 * /** @type {number} */ (s.nearest.beyond(farUm)) : null },
  { measurement: 'Sub-networks', unit: 'count', value: n.components.length },
  { measurement: 'Sub-networks touching the border', unit: 'count', value: n.components.filter((c) => c.touchesBorder).length },
  { measurement: 'Largest sub-network', unit: '% of vessel length', value: n.components.length ? 100 * /** @type {number} */ (n.components[0].share) : null },
  dist('Sub-network length', 'µm', stats(n.components.map((c) => c.lengthUm))),
  dist('Longest shortest path per sub-network', 'µm', stats(n.components.map((c) => c.longestPathUm))),
  dist('Longest trail per sub-network', 'µm', stats(n.components.map((c) => c.longestTrailUm))),
  ...Object.entries(n.degrees).map(([k, v]) => ({ measurement: `Points where ${k} vessels meet`, unit: 'count', value: v })),
  dist('3D branching angle', '°', n.angles),
  { measurement: `Vessel length density CV over ${n.grid.cellUm} µm squares`, unit: 'ratio', value: n.grid.cv },
];

/**
 * @template T
 * @param {readonly (readonly [column: string, value: (row: T) => string | number | null | undefined])[]} cols
 * @param {readonly T[]} list
 */
const csv = (cols, list) => [cols.map(([k]) => k).join(','), ...list.map((r) => cols.map(([, f]) => { const v = f(r); return v == null || (typeof v === 'number' && !Number.isFinite(v)) ? '' : typeof v === 'number' ? String(Number(v.toPrecision(6))) : /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v); }).join(','))].join('\n') + '\n';
/** @param {string} which */
function download(which) {
  const name = (shell.state?.fileName || model()?.source || 'image').replace(/\.[^.]*$/, '');
  if (which === 'networks') shell.saveFile(`${name}_subnetworks.csv`, csv([
    ['subnetwork', (c) => c.id], ['length_um', (c) => c.lengthUm], ['share_of_length', (c) => c.share], ['nodes', (c) => c.nodes],
    ['junctions', (c) => c.junctions], ['tips', (c) => c.tips], ['border_tips', (c) => c.borderTips], ['branches', (c) => c.branches],
    ['mean_branch_um', (c) => c.branchLength.mean], ['median_branch_um', (c) => c.branchLength.med],
    ['median_diameter_um', (c) => c.diameter.med], ['min_diameter_um', (c) => c.diameter.min], ['max_diameter_um', (c) => c.diameter.max],
    ['mean_tortuosity', (c) => c.tortuosity.mean], ['longest_shortest_path_um', (c) => c.longestPathUm],
    ['longest_trail_um', (c) => c.longestTrailUm], ['longest_trail_exact', (c) => (c.trailExact ? 'yes' : 'no, the longest found')],
    ['junctions_per_mm', (c) => c.junctionsPerMm], ['touches_border', (c) => (c.touchesBorder ? (c.touchesSide ? 'side' : 'top/bottom') : 'no')],
  ], /** @type {Net} */ (net).components), 'text/csv');
  else shell.saveFile(`${name}_branches.csv`, csv([
    ['subnetwork', (b) => b.component], ['from_point', (b) => b.at[0]], ['to_point', (b) => b.at[1]], ['from_kind', (b) => b.ends[0]], ['to_kind', (b) => b.ends[1]],
    ['length_um', (b) => b.length], ['end_to_end_um', (b) => b.span], ['tortuosity', (b) => (b.span > 1 ? b.length / b.span : null)],
    ['diameter_um', (b) => b.diameter], ['mid_x_um', (b) => b.mid.x], ['mid_y_um', (b) => b.mid.y],
  ], /** @type {Net} */ (net).branches), 'text/csv');
}

// The ring Edit History draws round an action's item (the settings file's ring, else the shell's yellow) is in a
// colour neither the stack nor the model's marks carry: measured against every depth palette along its depth, the
// channels' own colours and each colour the model and the widths are drawn in but the model's lines over a channel in
// its own colour, which share the ring's green (req/vascular/model/correct, owner 2026-11-28) and are themselves apart
// from the stack.
// Run: node tests/test_ring_colour.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PALETTES, paletteAt, rgb } from '../../../web/study/image/depth_palettes.js';

const SHELL_RING = '#ffd400';
// two colours read apart when the cosine of the angle between them, as RGB, is under this
const APART = .9;
const here = new URL('.', import.meta.url);
const study = JSON.parse(fs.readFileSync(new URL('../study.json', here), 'utf8'));
// its ring and channels as its settings file on Drive holds them, which the page tests' Drive keeps
const settings = JSON.parse(fs.readFileSync(new URL('./drive_settings.json', here), 'utf8'));
const ring = rgb(settings.truth.ring ?? SHELL_RING);
const cos = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b) || 1);

const carried = [];
for (const key of Object.keys(PALETTES)) for (let k = 0; k <= 100; k++) carried.push([`${key} at ${k}% of the depth`, paletteAt(key, k / 100)]);
for (const c of settings.channels ?? []) if (c.colour) carried.push([`channel ${c.id ?? c.name}`, rgb(c.colour)]);
const stack = [...carried];
// the model's lines: the overlay's own colour; the study's looks (req/setup/settings/looks) at their defaults
const look = (key) => study.looks?.find((l) => l.key === key)?.colour;
const OVERLAY = look('lines');
assert.ok(OVERLAY, 'the model view names the colour its lines are drawn in');
let drawn = 0;
// the model view's and edit's looks but the lines over a channel, which share the ring's green, and those over a palette, below
for (const l of study.looks ?? []) {
  if (!['view', 'edit'].includes(l.part) || l.key === 'lines' || l.key.startsWith('lines-') || typeof l.colour !== 'string' || /^#0{6}$/.test(l.colour)) continue;
  carried.push([`look ${l.key}`, rgb(l.colour)]); drawn++;
}
assert.ok(carried.length > 400 && drawn >= 8, `the palettes and the model's colours were read: ${carried.length}, ${drawn}`);
const near = carried.map(([what, c]) => [cos(ring, c), what]).sort((a, b) => b[0] - a[0]);
assert.ok(near[0][0] < APART, `the ring's colour is too near ${near[0][1]}: ${near[0][0].toFixed(3)} (and ${near.filter(([s]) => s >= APART).length - 1} more)`);
console.log(`ok the ring's colour is apart from all ${carried.length} colours the stack and the model carry: nearest ${near[0][1]}, ${near[0][0].toFixed(3)}`);
// the model's lines are apart from the stack they are laid over
const lines = stack.map(([what, c]) => [cos(rgb(OVERLAY), c), what]).sort((a, b) => b[0] - a[0]);
assert.ok(lines[0][0] < APART, `the model's lines are too near ${lines[0][1]}: ${lines[0][0].toFixed(3)}`);
console.log(`ok the model's lines are apart from all ${stack.length} colours of the stack: nearest ${lines[0][1]}, ${lines[0][0].toFixed(3)}`);
// over a channel coloured by depth, the lines take that palette's own colour, apart from every colour of the palette
// and from the marks drawn with them over the stack (req/vascular/model/view, owner 2026-11-29)
const perPalette = Object.fromEntries((study.looks ?? []).filter((l) => l.key.startsWith('lines-')).map((l) => [l.key.slice('lines-'.length), l.colour]));
assert.deepEqual(Object.keys(perPalette).sort(), Object.keys(PALETTES).sort(), 'one line colour for each depth palette');
const MARKS_WITH_LINES = ['dense', 'excluded', 'beside'].map(look);
for (const [key, hex] of Object.entries(perPalette)) {
  const own = Math.max(...Array.from({ length: 101 }, (_, k) => cos(rgb(hex), paletteAt(key, k / 100))));
  const marks = Math.max(...MARKS_WITH_LINES.map((m) => cos(rgb(hex), rgb(m))));
  assert.ok(own < APART && marks < APART, `${PALETTES[key].name}'s line colour ${hex} is too near its palette (${own.toFixed(3)}) or the marks (${marks.toFixed(3)})`);
  console.log(`ok over ${PALETTES[key].name} the lines are ${hex}: nearest its palette ${own.toFixed(3)}, the marks ${marks.toFixed(3)}`);
}

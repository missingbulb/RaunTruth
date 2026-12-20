// The colour Edit Mode draws a vessel not yet approved in (req/vascular/model/view) is an orange (the owner's call:
// green reads as done), and of the oranges the one furthest from what it is laid over and beside: the stack's bright
// pixels, in each channel's colour and where two channels meet; the model's lines over that stack, whatever palette
// colours the depth; and the amber of a dense area. Over a depth palette it is no nearer that palette than to those,
// but over turbo, which passes through every orange.
// Run: node test_unverified_colour.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PALETTES, paletteAt, rgb } from '../../../web/study/image/depth_palettes.js';

// the oranges: hues of the wheel from red-orange to yellow-orange, in degrees
const ORANGE = [15, 45];
// the palette that runs through every orange, so no orange stands apart from it
const THROUGH_ORANGE = 'turbo';
const study = JSON.parse(fs.readFileSync(new URL('../study.json', import.meta.url), 'utf8'));
// its ring and channels as its settings file on Drive holds them, which the page tests' Drive keeps
const settings = JSON.parse(fs.readFileSync(new URL('./drive_settings.json', import.meta.url), 'utf8'));
// the study's looks at their defaults (req/setup/settings/looks)
const look = (key) => study.looks?.find((l) => l.key === key)?.colour;
const UNVERIFIED = look('unverified'), DENSE = look('dense');
const overlayColour = (key) => look(key ? `lines-${key}` : 'lines');
const cos = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b) || 1);
const hue = (h) => { const f = (n) => { const k = (n + h / 60) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };
const hueOf = ([r, g, b]) => { const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); return d ? ((mx === r ? (g - b) / d : mx === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360 : 0; };
const oranges = Array.from({ length: ORANGE[1] - ORANGE[0] + 1 }, (_, k) => hue(ORANGE[0] + k));
const own = rgb(UNVERIFIED);

assert.ok(hueOf(own) >= ORANGE[0] && hueOf(own) <= ORANGE[1], `${UNVERIFIED} is an orange: hue ${hueOf(own).toFixed(1)}°`);
const channels = (settings.channels ?? []).filter((c) => c.colour).map((c) => rgb(c.colour));
assert.ok(channels.length >= 2, `the study's channels have colours: ${channels.length}`);
// a bright pixel of every channel alone, and of each two at once
const stack = [...channels, ...channels.flatMap((a, i) => channels.slice(i + 1).map((b) => a.map((v, k) => Math.min(1, v + b[k]))))];
let swept = 0;
for (const key of [null, ...Object.keys(PALETTES)]) {
  const nearest = (c, against) => Math.max(...against.map((a) => cos(c, a)));
  const marks = [...stack, rgb(overlayColour(key)), rgb(DENSE)];
  const best = Math.min(...oranges.map((c) => nearest(c, marks))), near = nearest(own, marks);
  const name = key ? PALETTES[key].name : 'the channels\' colours';
  assert.ok(near <= best + 1e-9, `over ${name}, ${UNVERIFIED} (${near.toFixed(3)}) is nearer the stack and the marks than the best orange (${best.toFixed(3)})`);
  const palette = key ? nearest(own, Array.from({ length: 101 }, (_, k) => paletteAt(key, k / 100))) : 0;
  if (key !== THROUGH_ORANGE) assert.ok(palette <= near, `over ${name}, ${UNVERIFIED} is nearer the palette (${palette.toFixed(3)}) than the marks (${near.toFixed(3)})`);
  console.log(`ok over ${name} unapproved vessels are ${UNVERIFIED}: nearest mark ${near.toFixed(3)}, the best orange's ${best.toFixed(3)}, the palette ${palette.toFixed(3)}`);
  swept++;
}
assert.equal(swept, Object.keys(PALETTES).length + 1);

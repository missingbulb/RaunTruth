// The colour Edit Mode draws a vessel not yet approved in (req/vascular/model/view) is apart from what it is laid over
// and beside: the stack's bright pixels, in each channel's colour and where two channels meet, and in each depth palette
// along its depth; the model's lines over that stack; and the amber of a dense area. Over each depth palette it is the
// hue of a 30° wheel whose nearest of those is furthest; with none, the cyan the owner was shown, near that hue.
// Run: node test_unverified_colour.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PALETTES, paletteAt, rgb } from '../../../web/study/image/depth_palettes.js';
import { unverifiedColour, overlayColour } from '../web/model/drawing.js';

// two colours read apart when the cosine of the angle between them, as RGB, is under this
const APART = .9;
// a hue the owner was shown may stand this far nearer than the wheel's best
const SHOWN_SLACK = .05;
const DENSE = '#ffb020';
const study = JSON.parse(fs.readFileSync(new URL('../study.json', import.meta.url), 'utf8'));
const cos = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b) || 1);
const hue = (h) => { const f = (n) => { const k = (n + h / 60) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };
const WHEEL = Array.from({ length: 12 }, (_, k) => hue(k * 30));

const channels = (study.channels ?? []).filter((c) => c.colour).map((c) => rgb(c.colour));
assert.ok(channels.length >= 2, `the study's channels have colours: ${channels.length}`);
// a bright pixel of every channel alone, and of each two at once
const stack = [...channels, ...channels.flatMap((a, i) => channels.slice(i + 1).map((b) => a.map((v, k) => Math.min(1, v + b[k]))))];
let swept = 0;
for (const key of [null, ...Object.keys(PALETTES)]) {
  // a depth palette paints a channel along its depth, the others keeping their colours
  const under = [...stack, ...(key ? Array.from({ length: 101 }, (_, k) => paletteAt(key, k / 100)) : [])];
  const against = [...under, rgb(overlayColour(key)), rgb(DENSE)];
  const nearest = (c) => Math.max(...against.map((a) => cos(c, a)));
  const best = Math.min(...WHEEL.map(nearest)), own = nearest(rgb(unverifiedColour(key)));
  const name = key ? PALETTES[key].name : 'the channels\' colours';
  assert.ok(own < APART, `over ${name}, ${unverifiedColour(key)} is too near what it is drawn over: ${own.toFixed(3)}`);
  assert.ok(key ? own <= best + 1e-9 : own <= best + SHOWN_SLACK, `over ${name}, ${unverifiedColour(key)} (${own.toFixed(3)}) is nearer than the wheel's best (${best.toFixed(3)})`);
  console.log(`ok over ${name} unapproved vessels are ${unverifiedColour(key)}: nearest ${own.toFixed(3)}, the wheel's best ${best.toFixed(3)}`);
  swept++;
}
assert.equal(swept, Object.keys(PALETTES).length + 1);

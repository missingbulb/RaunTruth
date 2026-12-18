// The 3D viewer: a stack shown in 3D, a WebGL2 ray-caster through every slice, in the place of the 2D viewer of its
// flattened planes (viewer2d.js), whose interface it keeps; the 2D viewer shows a flat image, a stack while the page's
// flat is on, and every stack where WebGL2 is missing.
// Each shown channel is drawn in its colour between its row's black and white points, so the rows drive it, and a row
// of the 3D view's own under them shows part of the depth and sets the spacing between slices. Each channel may be
// coloured by depth instead of in its colour: an icon tick on its row, and its colour picker then a palette picker
// (the channel's `depth`, a palette's key; a study's channels may set it, true taking a palette no other channel has).
// The 2D view's Ruler measures here too, on the plane of the top slice shown. ring(box) rings a box of the image over the
// stack at its middle depth, and never pans. A study painting a canvas over the stack registers a pass per layer kind (three.paint,
// req/shell/image/layers), which the shell draws only while it shows that kind.
// The study's `view` in study.json sets what the 3D view opens with, render ("brightest" | "surface"); the spacing between
// slices when the file does not say is the study file's, with who stated it (req/setup/z-step).
//
// The stack reaches it as the page's image: its flattened planes (C of W × H), then, for a stack (Z > 1), every
// slice of every channel, channel by channel.
"use strict";
import { asLoaded } from "../../base/as_loaded.js";
import { actionsOwn } from "../actions.js";
import { drag } from "../../base/drag.js";
import { rulerMarks, rulerText } from "./viewer2d.js";
import { PALETTES, paletteAt, rgb } from "./depth_palettes.js";
import { KINDS, kindOf, kindsShown } from "./image_layers.js";
import { popup } from "../../base/placement.js";
import { el, html } from "../../base/dom.js";
import { PAN_ICONS } from "./view_key_icons.js";
import { redrawHTML } from "../../base/redrawn.js";
/** @import { viewer, ViewChannel, ViewerHooks, ViewerShell, Look, RowsWith } from "./viewer2d.js" */
/** @import { LayerKind } from "./image_layers.js" */
/** @import { PaletteKey, Palette } from "./depth_palettes.js" */
/** @import { AreaMap } from "./gt_area_map.js" */
/** @import { Box, PageImage, StudyActions } from "../study_contract.js" */

// a 4×4 matrix, column-major as WebGL expects; a point or direction [x, y, z] in the world
/** @typedef {number[]} Mat4 */
/** @typedef {number[]} Vec3 */
// the screen's three directions in the world: right, up, and back towards the viewer
/** @typedef {Vec3[]} Rot */
// the 2D viewer the 3D view sits over
/** @typedef {ReturnType<typeof viewer>} FlatViewer */
// what the 3D view needs of the shell beyond the 2D viewer's: the keys legend's rows
/** @typedef {ViewerShell & { actions: Pick<StudyActions, "add" | "refresh"> }} Viewer3dShell */
// the 3D view as it was left for the 2D one, and what the 2D view was given
/** @typedef {{ cam: string, look: Look | null }} Left */
// the volume drawn: each shown channel's voxels, Z slices of Y rows of X, binned by bin in x and y
/** @typedef {{ vols: Uint8Array[], X: number, Y: number, Z: number, bin: number }} Volume3d */
/**
 * the view's state: render mode (0 brightest, 1 surface) and its surface's level; the slices shown z0..z1, and the µm between
 * them, zs, with who stated it, zsFrom; the camera's turn, distance and pivot; clip, the part of the stack shown in world units;
 * spot, the part of the screen kept clear (fractions of its width and height, r of its height); held, looking straight down
 * @typedef {{ mode: number, iso: number, z0: number, z1: number, zs: number, zsFrom?: string | null, rot: Rot, dist: number, pivot: Vec3,
 *   dragging: boolean, clip: Quad | null, spot: { x: number, y: number, r: number } | null, held: boolean }} View3dState
 */
// a box of the stack's field in world units, [x0, y0, x1, y1]
/** @typedef {[number, number, number, number]} Quad */
// the viewer the shell hands a study: the 2D viewer's interface, with the 3D view's own under `three`
/** @typedef {ReturnType<typeof viewer3d>} Viewer3d */
/** @typedef {Viewer3d["three"]} Three */
// a canvas's own drag, which takes a press from the view's gestures
/** @typedef {{ move(e: PointerEvent): void, up(e: PointerEvent): void, cancel?(): void }} Grab */
// what the ruler on the view holds: its points in world coordinates while it is drawn, and the press that began it
/** @typedef {{ armed: boolean, from: Vec3 | null, to: Vec3 | null, live: boolean, at?: number[] }} Ruler3d */

const MAX_SIDE = 640; // the GPU's budget: a ray samples every voxel it crosses, so a wider volume is binned to this
const CHANNELS = 4;   // the most channels the 3D view adds together
const FIT_DIST = 4.4, MIN_DIST = 0.15, CLICK_PX = 4, WHEEL_LINE_PX = 16;
const TURN_PER_PX = 0.008, ROLL_PER_PX = 0.0025; // radians the view turns for a pixel dragged, and for a pixel scrolled sideways
const TAN_HALF_FOV = Math.tan((15 * Math.PI) / 180);

// ---------- small matrix kit (column-major, as WebGL expects) ----------
const M = {
  /** @type {(fovy: number, asp: number, n: number, f: number) => Mat4} */
  persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), r = 1 / (n - f);
    return [t / asp,0,0,0, 0,t,0,0, 0,0,(n + f) * r,-1, 0,0,2 * n * f * r,0]; },
  /** @type {(e: Vec3, c: Vec3, u: Vec3) => Mat4} */
  look(e, c, u) {
    /** @type {(a: Vec3, b: Vec3) => Vec3} */
    const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
    /** @type {(a: Vec3) => Vec3} */
    const nrm = (a) => { const l = Math.hypot(...a); return a.map(x => x / l); };
    /** @type {(a: Vec3, b: Vec3) => Vec3} */
    const cr = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const z = nrm(sub(e, c)), x = nrm(cr(u, z)), y = cr(z, x);
    /** @type {(a: Vec3, b: Vec3) => number} */
    const d = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
    return [x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -d(x,e),-d(y,e),-d(z,e),1]; },
  /** @type {(a: Mat4, b: Mat4) => Mat4} */
  mul(a, b) { const o = new Array(16).fill(0);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c*4+r] += a[k*4+r] * b[c*4+k];
    return o; },
  /** @type {(m: Mat4) => Mat4} */
  inv(m) { const /** @type {number[]} */ i = new Array(16);
    i[0]=m[5]*m[10]*m[15]-m[5]*m[11]*m[14]-m[9]*m[6]*m[15]+m[9]*m[7]*m[14]+m[13]*m[6]*m[11]-m[13]*m[7]*m[10];
    i[4]=-m[4]*m[10]*m[15]+m[4]*m[11]*m[14]+m[8]*m[6]*m[15]-m[8]*m[7]*m[14]-m[12]*m[6]*m[11]+m[12]*m[7]*m[10];
    i[8]=m[4]*m[9]*m[15]-m[4]*m[11]*m[13]-m[8]*m[5]*m[15]+m[8]*m[7]*m[13]+m[12]*m[5]*m[11]-m[12]*m[7]*m[9];
    i[12]=-m[4]*m[9]*m[14]+m[4]*m[10]*m[13]+m[8]*m[5]*m[14]-m[8]*m[6]*m[13]-m[12]*m[5]*m[10]+m[12]*m[6]*m[9];
    i[1]=-m[1]*m[10]*m[15]+m[1]*m[11]*m[14]+m[9]*m[2]*m[15]-m[9]*m[3]*m[14]-m[13]*m[2]*m[11]+m[13]*m[3]*m[10];
    i[5]=m[0]*m[10]*m[15]-m[0]*m[11]*m[14]-m[8]*m[2]*m[15]+m[8]*m[3]*m[14]+m[12]*m[2]*m[11]-m[12]*m[3]*m[10];
    i[9]=-m[0]*m[9]*m[15]+m[0]*m[11]*m[13]+m[8]*m[1]*m[15]-m[8]*m[3]*m[13]-m[12]*m[1]*m[11]+m[12]*m[3]*m[9];
    i[13]=m[0]*m[9]*m[14]-m[0]*m[10]*m[13]-m[8]*m[1]*m[14]+m[8]*m[2]*m[13]+m[12]*m[1]*m[10]-m[12]*m[2]*m[9];
    i[2]=m[1]*m[6]*m[15]-m[1]*m[7]*m[14]-m[5]*m[2]*m[15]+m[5]*m[3]*m[14]+m[13]*m[2]*m[7]-m[13]*m[3]*m[6];
    i[6]=-m[0]*m[6]*m[15]+m[0]*m[7]*m[14]+m[4]*m[2]*m[15]-m[4]*m[3]*m[14]-m[12]*m[2]*m[7]+m[12]*m[3]*m[6];
    i[10]=m[0]*m[5]*m[15]-m[0]*m[7]*m[13]-m[4]*m[1]*m[15]+m[4]*m[3]*m[13]+m[12]*m[1]*m[7]-m[12]*m[3]*m[5];
    i[14]=-m[0]*m[5]*m[14]+m[0]*m[6]*m[13]+m[4]*m[1]*m[14]-m[4]*m[2]*m[13]-m[12]*m[1]*m[6]+m[12]*m[2]*m[5];
    i[3]=-m[1]*m[6]*m[11]+m[1]*m[7]*m[10]+m[5]*m[2]*m[11]-m[5]*m[3]*m[10]-m[9]*m[2]*m[7]+m[9]*m[3]*m[6];
    i[7]=m[0]*m[6]*m[11]-m[0]*m[7]*m[10]-m[4]*m[2]*m[11]+m[4]*m[3]*m[10]+m[8]*m[2]*m[7]-m[8]*m[3]*m[6];
    i[11]=-m[0]*m[5]*m[11]+m[0]*m[7]*m[9]+m[4]*m[1]*m[11]-m[4]*m[3]*m[9]-m[8]*m[1]*m[7]+m[8]*m[3]*m[5];
    i[15]=m[0]*m[5]*m[10]-m[0]*m[6]*m[9]-m[4]*m[1]*m[10]+m[4]*m[2]*m[9]+m[8]*m[1]*m[6]-m[8]*m[2]*m[5];
    const det = m[0]*i[0] + m[1]*i[4] + m[2]*i[8] + m[3]*i[12];
    return i.map(x => x / det); },
  /** @type {(m: Mat4, p: readonly number[]) => number[]} */
  xf(m, p) { const v = [0,0,0,0];
    for (let r = 0; r < 4; r++) v[r] = m[r]*p[0] + m[4+r]*p[1] + m[8+r]*p[2] + m[12+r];
    return v; },
};

// the screen's directions in the world (right, up, back towards the viewer) for a view from `yaw` around the stack's
// y axis and `pitch` above its x-z plane, upright: the screen's right level
/**
 * @param {number} yaw
 * @param {number} pitch
 * @returns {Rot}
 */
function facing(yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return [[cy, 0, -sy], [-sp * sy, cp, -sp * cy], [cp * sy, sp, cp * cy]];
}
// those directions turned by `a` radians about the k-th of them, the other two kept square to it
/**
 * @param {Rot} rot
 * @param {number} k
 * @param {number} a
 * @returns {Rot}
 */
function turn(rot, k, a) {
  const ax = rot[k], c = Math.cos(a), s = Math.sin(a);
  const r = rot.map((v) => {
    const d = ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2], x = [ax[1] * v[2] - ax[2] * v[1], ax[2] * v[0] - ax[0] * v[2], ax[0] * v[1] - ax[1] * v[0]];
    return v.map((w, i) => w * c + x[i] * s + ax[i] * d * (1 - c));
  });
  const nrm = (/** @type {Vec3} */ v) => { const l = Math.hypot(...v); return v.map((w) => w / l); }, dot = (/** @type {Vec3} */ a, /** @type {Vec3} */ b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const b = nrm(r[2]), rt = nrm(r[0].map((w, i) => w - b[i] * dot(r[0], b)));
  return [rt, [b[1] * rt[2] - b[2] * rt[1], b[2] * rt[0] - b[0] * rt[2], b[0] * rt[1] - b[1] * rt[0]], b];
}

const VS = `#version 300 es
in vec2 aPos; out vec2 vNdc;
void main(){ vNdc = aPos; gl_Position = vec4(aPos, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler3D;
uniform sampler3D uV0; uniform sampler3D uV1; uniform sampler3D uV2; uniform sampler3D uV3; uniform sampler3D uMask;
uniform mat4 uInvVP; uniform vec3 uHalf; uniform vec2 uZc; uniform vec4 uClip; uniform vec3 uTexel; uniform int uKeep;
uniform int uMode; uniform float uIso; uniform float uStep; uniform float uDep[4]; uniform vec3 uPal[32];
uniform float uOn[4]; uniform vec3 uCol[4]; uniform float uLo[4]; uniform float uHi[4];
in vec2 vNdc; out vec4 o;
vec3 toTc(vec3 p){ return vec3((p.x/uHalf.x+1.)*.5, (1.-p.y/uHalf.y)*.5, (1.-p.z/uHalf.z)*.5); }
// a mask keeps the stack inside it (1) or outside it (2), or all of it (0)
float keep(vec3 tc){ if (uKeep == 0) return 1.; float k = smoothstep(.3, .7, texture(uMask,tc).r); return uKeep == 1 ? k : 1. - k; }
vec4 raw(vec3 tc){ return vec4(texture(uV0,tc).r, texture(uV1,tc).r, texture(uV2,tc).r, texture(uV3,tc).r) * keep(tc); }
float win(int k, float v){ return uOn[k] * clamp((v-uLo[k])/max(uHi[k]-uLo[k],1e-4), 0., 1.); }
vec4 wins(vec4 v){ return vec4(win(0,v.x), win(1,v.y), win(2,v.z), win(3,v.w)); }
float field(vec3 tc){ vec4 w = wins(raw(tc)); return max(max(w.x,w.y), max(w.z,w.w)); }
// a channel's colour at a depth: its palette's, between its stops, while it is coloured by depth, else its own
vec3 hue(int k, float z){
  if (uDep[k] < .5) return uCol[k];
  float x = clamp((z - uZc.x) / max(uZc.y - uZc.x, 1e-4), 0., 1.) * 7.; int i = int(min(floor(x), 6.));
  return mix(uPal[k*8+i], uPal[k*8+i+1], x - float(i)); }
vec3 mixed(vec4 w, vec4 z){ return w.x*hue(0,z.x) + w.y*hue(1,z.y) + w.z*hue(2,z.z) + w.w*hue(3,z.w); }
void main(){
  vec4 a = uInvVP*vec4(vNdc,-1.,1.), b = uInvVP*vec4(vNdc,1.,1.);
  vec3 ro = a.xyz/a.w, rd = normalize(b.xyz/b.w - ro);
  rd = mix(rd, vec3(1e-6), vec3(equal(rd, vec3(0.))));
  vec3 bmin = vec3(uClip.xy, uHalf.z*(1.-2.*uZc.y)), bmax = vec3(uClip.zw, uHalf.z*(1.-2.*uZc.x));
  vec3 inv = 1./rd, t0 = (bmin-ro)*inv, t1 = (bmax-ro)*inv, tn = min(t0,t1), tf = max(t0,t1);
  float tN = max(max(tn.x,tn.y), max(tn.z,0.)), tF = min(min(tf.x,tf.y), tf.z);
  if (tF <= tN) { o = vec4(0.); return; }
  float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453);
  if (uMode == 0) {
    vec4 m = vec4(0.), z = vec4(0.);
    for (int i = 0; i < 4096; i++) {
      float t = tN + (float(i)+jit)*uStep; if (t > tF) break;
      vec3 tc = toTc(ro + rd*t); vec4 v = raw(tc);
      if (v.x > m.x) { m.x = v.x; z.x = tc.z; } if (v.y > m.y) { m.y = v.y; z.y = tc.z; }
      if (v.z > m.z) { m.z = v.z; z.z = tc.z; } if (v.w > m.w) { m.w = v.w; z.w = tc.z; }
    }
    o = vec4(min(mixed(wins(m), z), 1.), 1.);
    return;
  }
  float prev = tN;
  for (int i = 0; i < 4096; i++) {
    float t = tN + (float(i)+jit)*uStep; if (t > tF) break;
    if (field(toTc(ro + rd*t)) >= uIso) {
      float lo = prev, hi = t;
      for (int k = 0; k < 6; k++) { float mid = .5*(lo+hi); if (field(toTc(ro+rd*mid)) >= uIso) hi = mid; else lo = mid; }
      vec3 tc = toTc(ro + rd*hi);
      vec3 g = vec3(field(tc+vec3(uTexel.x,0,0)) - field(tc-vec3(uTexel.x,0,0)),
                    field(tc+vec3(0,uTexel.y,0)) - field(tc-vec3(0,uTexel.y,0)),
                    field(tc+vec3(0,0,uTexel.z)) - field(tc-vec3(0,0,uTexel.z)));
      g = g / (2.*uTexel) * vec3(.5/uHalf.x, -.5/uHalf.y, -.5/uHalf.z);
      vec3 n = length(g) > 1e-6 ? -normalize(g) : -rd;
      float d = abs(dot(n, -rd)), s = pow(max(dot(reflect(rd, n), -rd), 0.), 24.);
      vec4 w = wins(raw(tc)); float top = max(max(w.x,w.y), max(w.z,w.w));
      vec3 base = mixed(w, vec4(tc.z)) / max(top, 1e-4);
      o = vec4(base*(.22+.78*d) + .25*s, 1.);
      return;
    }
    prev = t;
  }
  o = vec4(0.,0.,0.,1.);
}`;

/** @param {PaletteKey} key */
const gradient = (key) => `linear-gradient(90deg, ${PALETTES[key].stops.map((c) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`).join(",")})`;

// planes: C channel volumes of Z × H × W, channel by channel, binned in x and y by `bin` (block mean), slice by slice
/**
 * @param {Uint8Array} planes
 * @param {number} at
 * @param {number} C
 * @param {number} Z
 * @param {number} W
 * @param {number} H
 * @param {number} bin
 * @returns {{ vols: Uint8Array[], X: number, Y: number }}
 */
function binned(planes, at, C, Z, W, H, bin) {
  const X = Math.floor(W / bin), Y = Math.floor(H / bin), n = W * H, k = 1 / (bin * bin), /** @type {Uint8Array[]} */ out = [];
  for (let c = 0; c < C; c++) {
    const v = new Uint8Array(Z * X * Y);
    if (bin === 1) v.set(planes.subarray(at + c * Z * n, at + (c + 1) * Z * n));
    else for (let z = 0; z < Z; z++) {
      const src = at + (c * Z + z) * n, acc = new Float32Array(X * Y);
      for (let y = 0; y < Y * bin; y++) for (let x = 0, row = src + y * W, o = Math.floor(y / bin) * X; x < X * bin; x++) acc[o + Math.floor(x / bin)] += planes[row + x];
      for (let i = 0; i < X * Y; i++) v[z * X * Y + i] = Math.round(acc[i] * k);
    }
    out.push(v);
  }
  return { vols: out, X, Y };
}

/**
 * @param {Viewer3dShell} shell
 * @param {FlatViewer} flat
 */
export function viewer3d(shell, flat) {
  const { $, page } = shell;
  let active = false, /** @type {WebGL2RenderingContext | null} */ gl = null, /** @type {Record<string, WebGLUniformLocation | null>} */ U = {}, /** @type {WebGLTexture[]} */ tex = [], frame = 0, /** @type {Volume3d | null} */ vol = null, mode3d = false, can3d = false;
  // clip: [x0, y0, x1, y1] in world units, the part of the stack shown, or null for all; spot: {x, y, r}, the part of the
  // screen kept clear while the rest dims (x and y fractions of the width and height, r of the height), or null;
  // held: the view stays looking straight down, a drag panning it, never turning it
  /** @type {View3dState} */
  const S = { mode: 0, iso: 0.35, z0: 0, z1: 0, zs: 1, rot: facing(0, 0), dist: FIT_DIST, pivot: [0, 0, 0], dragging: false, clip: null, spot: null, held: false };
  let /** @type {Uint8Array | null} */ mask = null, keepSide = 0;
  // loaded: counts the volumes and masks handed to the GPU; drawnFrom: what the picture on the canvas was drawn from
  let loaded = 0, /** @type {string | null} */ drawnFrom = null;
  const /** @type {(() => void)[]} */ drawers = [], /** @type {(() => void)[]} */ spacingHeard = [], /** @type {(() => boolean | void)[]} */ resetHeard = [];
  // a canvas painter's passes by kind (req/shell/image/layers), each called after the frame's drawers only while the shell shows its kind
  const passes = /** @type {Record<LayerKind, (() => void)[]>} */ (Object.fromEntries(KINDS.map((k) => [k, /** @type {(() => void)[]} */ ([])])));
  let /** @type {[number, number, number]} */ half = [1, 1, 0.1], perWorld = 1; // perWorld: µm (or the image's pixels) in a world unit across x and y

  // ---------- the page's parts: Reset view to top in the toolbar beside Zoom, the slices' row and Colour by depth
  // under the channels' rows, the stage in the 2D one's place ----------
  const part = (/** @type {string} */ name) => /** @type {HTMLElement} */ (/** @type {Element} */ (/** @type {HTMLTemplateElement} */ ($(`template[data-template="${name}"]`)).content.firstElementChild).cloneNode(true));
  const tools = part("v3-tools");
  const bar = $("#view .toolbar"), zoom = /** @type {HTMLElement} */ ($("#zoom-out").parentElement);
  // the slices shown, from the first to the last, as a channel's row holds its points, and in the colour picker's
  // place the spacing between slices, read with its unit and stepped by
  // the keys and its arrows
  const ZS = { min: 0.05, max: 50, step: 0.05 }, umText = (/** @type {number} */ v) => `${+v.toFixed(2)} µm`;
  const slicesRow = part("v3-slices");
  /** @type {Element} */ (slicesRow.querySelector("#v3-zs")).setAttribute("aria-valuemin", String(ZS.min));
  /** @type {Element} */ (slicesRow.querySelector("#v3-zs")).setAttribute("aria-valuemax", String(ZS.max));
  // colour by depth, each channel's own: an icon tick beside its colour picker and, ticked, a palette picker in the
  // colour picker's place; the palettes in one popup the picker opens
  const palettes = el("div", { className: "v3-palettes", popover: "auto" });
  palettes.setAttribute("aria-label", "Depth palettes");
  const palettesAt = popup(palettes, { align: "end", gap: 4 });
  redrawHTML(palettes, html`${/** @type {[PaletteKey, Palette][]} */ (Object.entries(PALETTES)).map(([k, p]) => html`<button type="button" data-palette="${k}"><span class="v3-swatch" style="--scale: ${gradient(k)}"></span>${p.name}</button>`)}`);
  let /** @type {ViewChannel | null} */ choosing = null; // the channel whose palette the popup chooses
  palettes.onclick = (e) => { const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[data-palette]")); if (!b || !choosing) return; choosing.depth = /** @type {string} */ (b.dataset.palette); palettes.hidePopover(); depthRows(); };
  // a palette no other channel coloured by depth has, so two of them read apart
  const freePalette = (/** @type {number} */ k) => { const used = flat.levels().filter((c, j) => j !== k && PALETTES[String(c.depth)]).map((c) => c.depth);
    return Object.keys(PALETTES).find((p) => !used.includes(p)) || Object.keys(PALETTES)[k % Object.keys(PALETTES).length]; };
  /** @type {RowsWith} */
  function depthRow(c, k, { pick }) {
    if (c.depth && !PALETTES[String(c.depth)]) c.depth = freePalette(k);
    const tick = el("input", { type: "checkbox", id: `depth-${k}`, className: "v3-tick", help: "Colour by depth", checked: !!c.depth });
    tick.setAttribute("aria-label", `${c.name}: colour by depth`);
    tick.onchange = () => { c.depth = tick.checked ? freePalette(k) : null; depthRows(); };
    let /** @type {HTMLElement} */ picker = pick;
    if (c.depth) {
      picker = el("button", { type: "button", className: "v3-palette", help: `${c.name} by depth in ${PALETTES[/** @type {PaletteKey} */ (c.depth)].name}: choose its palette` });
      picker.dataset.palette = /** @type {PaletteKey} */ (c.depth); picker.style.setProperty("--scale", gradient(/** @type {PaletteKey} */ (c.depth))); picker.setAttribute("aria-label", `${c.name} depth palette`);
      picker.onclick = () => {
        // a palette another channel coloured by depth has is not offered, so the two read apart
        const others = flat.levels().filter((x) => x !== c && PALETTES[String(x.depth)]).map((x) => x.depth);
        for (const o of /** @type {NodeListOf<HTMLButtonElement>} */ (palettes.querySelectorAll("[data-palette]"))) o.disabled = others.includes(/** @type {string} */ (o.dataset.palette));
        choosing = c; palettes.showPopover(); palettesAt.at(picker); };
    }
    const end = el("span", { className: "v3-pickers" });
    pick.replaceWith(end); end.append(tick, picker);
    return [];
  }
  const depthRows = () => { flat.rowsWith(mode3d ? depthRow : null); redraw(); };
  const stage = el("div", { id: "v3-stage", hidden: true });
  const cv = el("canvas", { id: "v3-gl" }), hudCv = el("canvas", { id: "v3-hud" });
  // whether a plain drag pans rather than turns: its row's state in the keys legend, and shift held; kept only while
  // the page is open. Shift is heard here, wherever the focus is, its row only lit by it
  let panOn = false, shiftHeld = false;
  const panning = () => panOn || shiftHeld;
  addEventListener("keydown", (e) => { if (e.key === "Shift") { shiftHeld = true; shell.actions.refresh(); } });
  addEventListener("keyup", (e) => { if (e.key === "Shift") { shiftHeld = false; shell.actions.refresh(); } });
  addEventListener("blur", () => { shiftHeld = false; shell.actions.refresh(); });
  // its row in the keys legend, there while this viewer is the study's
  let /** @type {AbortController | null} */ panRow = null;
  /** @param {boolean} on */
  function panKey(on) {
    panRow?.abort(); panRow = on ? new AbortController() : null;
    if (on) shell.actions.add({ id: "v3-pan", label: "Panning", title: "Press Shift to pan, or click to keep panning on", keys: ["ShiftLeft", "ShiftRight"],
      hint: "shift", icons: { on: PAN_ICONS.pan, off: PAN_ICONS.turn }, kind: "toggle", legend: true, wired: false, active: () => !stage.hidden, on: () => panning() || S.held, handler: (phase) => { if (phase === "click") panOn = !panOn; } }, /** @type {AbortController} */ (panRow).signal);
  }
  const rulerSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  rulerSvg.id = "v3-ruler";
  // the ring the Edit History window hovers, over the stage: a box of the image, [x0, y0, x1, y1], at the stack's middle depth
  const ringEl = el("div", { className: "v3-ring", hidden: true });
  let /** @type {Box | null} */ ringBox = null;
  stage.append(cv, hudCv, rulerSvg, ringEl);

  // ---------- GL ----------
  function initGL() {
    if (gl) return gl;
    gl = cv.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    /**
     * @param {number} type
     * @param {string} src
     */
    const sh = (type, src) => { const s = /** @type {WebGLShader} */ (/** @type {WebGL2RenderingContext} */ (gl).createShader(type)); /** @type {WebGL2RenderingContext} */ (gl).shaderSource(s, src); /** @type {WebGL2RenderingContext} */ (gl).compileShader(s);
      if (!/** @type {WebGL2RenderingContext} */ (gl).getShaderParameter(s, /** @type {WebGL2RenderingContext} */ (gl).COMPILE_STATUS)) throw new Error(String(/** @type {WebGL2RenderingContext} */ (gl).getShaderInfoLog(s))); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(String(gl.getProgramInfoLog(prog)));
    gl.useProgram(prog);
    for (const n of ["uInvVP", "uHalf", "uZc", "uClip", "uTexel", "uKeep", "uMode", "uIso", "uStep", "uOn", "uCol", "uLo", "uHi", "uDep", "uPal"]) U[n] = gl.getUniformLocation(prog, n);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos"); gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (let k = 0; k < CHANNELS; k++) gl.uniform1i(gl.getUniformLocation(prog, "uV" + k), k);
    gl.uniform1i(gl.getUniformLocation(prog, "uMask"), CHANNELS);
    return gl;
  }
  /**
   * @param {number} unit
   * @param {Uint8Array | null | undefined} data
   */
  function texture(unit, data) {
    if (tex[unit]) /** @type {WebGL2RenderingContext} */ (gl).deleteTexture(tex[unit]);
    const t = (tex[unit] = /** @type {WebGL2RenderingContext} */ (gl).createTexture()); loaded++;
    /** @type {WebGL2RenderingContext} */ (gl).activeTexture(/** @type {WebGL2RenderingContext} */ (gl).TEXTURE0 + unit); /** @type {WebGL2RenderingContext} */ (gl).bindTexture(/** @type {WebGL2RenderingContext} */ (gl).TEXTURE_3D, t); /** @type {WebGL2RenderingContext} */ (gl).pixelStorei(/** @type {WebGL2RenderingContext} */ (gl).UNPACK_ALIGNMENT, 1);
    if (data) /** @type {WebGL2RenderingContext} */ (gl).texImage3D(/** @type {WebGL2RenderingContext} */ (gl).TEXTURE_3D, 0, /** @type {WebGL2RenderingContext} */ (gl).R8, /** @type {Volume3d} */ (vol).X, /** @type {Volume3d} */ (vol).Y, /** @type {Volume3d} */ (vol).Z, 0, /** @type {WebGL2RenderingContext} */ (gl).RED, /** @type {WebGL2RenderingContext} */ (gl).UNSIGNED_BYTE, data);
    else /** @type {WebGL2RenderingContext} */ (gl).texImage3D(/** @type {WebGL2RenderingContext} */ (gl).TEXTURE_3D, 0, /** @type {WebGL2RenderingContext} */ (gl).R8, 1, 1, 1, 0, /** @type {WebGL2RenderingContext} */ (gl).RED, /** @type {WebGL2RenderingContext} */ (gl).UNSIGNED_BYTE, new Uint8Array(1));
    for (const [p, v] of [[/** @type {WebGL2RenderingContext} */ (gl).TEXTURE_MIN_FILTER, /** @type {WebGL2RenderingContext} */ (gl).LINEAR], [/** @type {WebGL2RenderingContext} */ (gl).TEXTURE_MAG_FILTER, /** @type {WebGL2RenderingContext} */ (gl).LINEAR],
      [/** @type {WebGL2RenderingContext} */ (gl).TEXTURE_WRAP_S, /** @type {WebGL2RenderingContext} */ (gl).CLAMP_TO_EDGE], [/** @type {WebGL2RenderingContext} */ (gl).TEXTURE_WRAP_T, /** @type {WebGL2RenderingContext} */ (gl).CLAMP_TO_EDGE], [/** @type {WebGL2RenderingContext} */ (gl).TEXTURE_WRAP_R, /** @type {WebGL2RenderingContext} */ (gl).CLAMP_TO_EDGE]]) /** @type {WebGL2RenderingContext} */ (gl).texParameteri(/** @type {WebGL2RenderingContext} */ (gl).TEXTURE_3D, p, v);
  }
  function upload() {
    for (let k = 0; k < CHANNELS; k++) texture(k, /** @type {Volume3d} */ (vol).vols[k]);
    mask = null; keepSide = 0; texture(CHANNELS, null);
  }

  // ---------- the camera: it turns about `pivot`, the world point at the centre of the screen ----------
  // S.rot is the screen's three directions in the world: right, up, and back out of the screen towards the viewer
  const screenAxes = () => ({ right: S.rot[0], up: S.rot[1] });
  /**
   * @param {number} asp
   * @returns {Mat4}
   */
  function camera(asp) {
    const e = S.rot[2].map((v, i) => S.pivot[i] + S.dist * v);
    return M.mul(M.persp(2 * Math.atan(TAN_HALF_FOV), asp, 0.05, 50), M.look(e, S.pivot, S.rot[1]));
  }
  const pan = (/** @type {number} */ dx, /** @type {number} */ dy) => { const { right, up } = screenAxes(); S.pivot = S.pivot.map((v, i) => v + dx * right[i] + dy * up[i]); };
  const perPx = (/** @type {number} */ h) => (2 * TAN_HALF_FOV * S.dist) / h;
  /**
   * @param {Element} el
   * @param {number} x
   * @param {number} y
   * @param {number} to
   */
  function zoomAt(el, x, y, to) {
    to = Math.min(Math.max(to, MIN_DIST), 12);
    const r = el.getBoundingClientRect(), k = TAN_HALF_FOV * (S.dist - to);
    pan(((x - r.left) / r.width * 2 - 1) * (r.width / r.height) * k, (1 - ((y - r.top) / r.height) * 2) * k);
    S.dist = to;
  }
  function geometry() {
    const um = page.get("image")?.um || 1, ext = [/** @type {Volume3d} */ (vol).X * /** @type {Volume3d} */ (vol).bin * um, /** @type {Volume3d} */ (vol).Y * /** @type {Volume3d} */ (vol).bin * um, /** @type {Volume3d} */ (vol).Z * S.zs], m = Math.max(...ext);
    half = /** @type {[number, number, number]} */ (ext.map((e) => e / m)); perWorld = m / 2;
  }

  // ---------- drawing ----------
  function render() {
    if (!vol || stage.hidden || !gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * (S.dragging ? 0.6 : 1);
    const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
    if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; drawnFrom = null; }
    // the model alone shows over the stack's box in black, as the 2D viewer shows it over the image's
    const vp = camera(w / h), rows = flat.levels(), alone = stage.classList.contains("alone");
    const on = [], col = [], lo = [], hi = [], dep = [], pal = [];
    for (let k = 0; k < CHANNELS; k++) {
      const c = k < vol.vols.length ? rows[k] : null, p = c && PALETTES[String(c.depth)];
      on.push(c && c.on && !alone ? 1 : 0); col.push(...(c ? rgb(c.colour) : [0, 0, 0]));
      lo.push(c ? c.black / 255 : 0); hi.push(c ? c.white / 255 : 1);
      dep.push(p ? 1 : 0); for (let i = 0; i < 8; i++) pal.push(...(p ? p.stops[i] : [0, 0, 0]));
    }
    const inv = M.inv(vp), /** @type {[number, number]} */ slab = [S.z0 / vol.Z, (S.z1 + 1) / vol.Z], /** @type {Quad} */ clip = S.clip || [-half[0], -half[1], half[0], half[1]];
    const step = ((2 * half[0]) / vol.X) * (S.dragging ? 1.6 : 0.7);
    // the stack is drawn when what its picture is made from has changed: the picture stands through a redraw for
    // what lies over it alone (the ruler, a study's marks)
    const from = [loaded, ...inv, ...half, ...slab, ...clip, keepSide, S.mode, S.iso, step, ...on, ...col, ...lo, ...hi, ...dep, ...pal].join();
    if (from !== drawnFrom) {
      drawnFrom = from;
      gl.viewport(0, 0, w, h);
      gl.uniformMatrix4fv(U.uInvVP, false, new Float32Array(inv));
      gl.uniform3f(U.uHalf, ...half);
      gl.uniform2f(U.uZc, ...slab);
      gl.uniform4f(U.uClip, ...clip); gl.uniform1i(U.uKeep, keepSide);
      gl.uniform3f(U.uTexel, 1 / vol.X, 1 / vol.Y, 1 / vol.Z);
      gl.uniform1i(U.uMode, S.mode); gl.uniform1f(U.uIso, S.iso);
      gl.uniform1f(U.uStep, step);
      gl.uniform1fv(U.uDep, dep); gl.uniform3fv(U.uPal, pal);
      gl.uniform1fv(U.uOn, on); gl.uniform3fv(U.uCol, col); gl.uniform1fv(U.uLo, lo); gl.uniform1fv(U.uHi, hi);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    zoomText();
    hud(vp);
    rulerDraw(vp);
    for (const fn of drawers) fn();
    const shown = kindsShown(page);
    for (const k of KINDS) if (shown[k]) for (const fn of passes[k]) fn();
  }
  // the stack's box and its size, and its three axes through the pivot, the one point that stays put while it turns
  /** @param {Mat4} vp */
  function hud(vp) {
    const dpr = window.devicePixelRatio || 1, W = hudCv.clientWidth, H = hudCv.clientHeight;
    hudCv.width = W * dpr; hudCv.height = H * dpr;
    const c = /** @type {CanvasRenderingContext2D} */ (hudCv.getContext("2d")); c.scale(dpr, dpr);
    const P = (/** @type {readonly number[]} */ p) => { const v = M.xf(vp, p); return [((v[0] / v[3] + 1) / 2) * W, ((1 - v[1] / v[3]) / 2) * H, v[3]]; };
    const hz = half[2], za = hz * (1 - (2 * S.z0) / /** @type {Volume3d} */ (vol).Z), zb = hz * (1 - (2 * (S.z1 + 1)) / /** @type {Volume3d} */ (vol).Z);
    const [x0, y0, x1, y1] = S.clip || [-half[0], -half[1], half[0], half[1]];
    const corners = []; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [za, zb]) corners.push([x, y, z]);
    const pc = corners.map(P);
    if (pc.some((p) => p[2] <= 0)) return;
    c.strokeStyle = "rgba(79,209,217,.45)"; c.lineWidth = 1; c.beginPath();
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) { c.moveTo(pc[a][0], pc[a][1]); c.lineTo(pc[b][0], pc[b][1]); }
    c.stroke();
    const um = page.get("image")?.um;
    // the size beside the box is on the page's background, in its text colour
    c.font = "11px monospace"; c.fillStyle = getComputedStyle(stage).color;
    if (!S.clip) c.fillText(um ? `${Math.round(/** @type {Volume3d} */ (vol).X * /** @type {Volume3d} */ (vol).bin * um)} µm` : `${/** @type {Volume3d} */ (vol).X * /** @type {Volume3d} */ (vol).bin} px`, (pc[1][0] + pc[5][0]) / 2 + 4, (pc[1][1] + pc[5][1]) / 2 + 14);
    if (S.spot) {
      const x = S.spot.x * W, y = S.spot.y * H, r = S.spot.r * H, g = c.createRadialGradient(x, y, r * 0.8, x, y, r * 1.5);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.7)"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    axes(c, vp, W, H);
  }
  // the stack's three axes through the pivot, a fixed size on the screen, dark under light so they read over any signal
  /**
   * @param {CanvasRenderingContext2D} c
   * @param {Mat4} vp
   * @param {number} W
   * @param {number} H
   */
  function axes(c, vp, W, H) {
    const P = (/** @type {readonly number[]} */ p) => { const v = M.xf(vp, p); return [((v[0] / v[3] + 1) / 2) * W, ((1 - v[1] / v[3]) / 2) * H, v[3]]; };
    const L = 34 * perPx(H), o = S.pivot;
    c.save(); c.font = "10px monospace"; c.fillStyle = "rgba(225,232,238,.8)"; c.lineCap = "round";
    const ends = /** @type {[string, Vec3][]} */ ([["x", [L, 0, 0]], ["y", [0, -L, 0]], ["z", [0, 0, -L]]]).map(/** @returns {[string, number[], number[]]} */ ([t, d]) => [t, P(o.map((v, i) => v - d[i])), P(o.map((v, i) => v + d[i]))]);
    if (ends.some(([, a, b]) => a[2] <= 0 || b[2] <= 0)) { c.restore(); return; }
    for (const [w, s] of /** @type {[number, string][]} */ ([[3, "rgba(0,0,0,.55)"], [1.2, "rgba(225,232,238,.8)"]])) {
      c.lineWidth = w; c.strokeStyle = s; c.beginPath(); for (const [, a, b] of ends) { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); } c.stroke();
    }
    for (const [t, , b] of ends) c.fillText(t, b[0] + 3, b[1] - 3);
    c.restore();
  }
  // drawn on the next frame after a change, a run of changes drawn once, and no frame drawn with nothing changed
  const redraw = () => { frame ||= requestAnimationFrame(() => { frame = 0; render(); }); };
  redraw();
  new ResizeObserver(redraw).observe(stage);
  new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", redraw);
  flat.onDrawn(redraw);
  // the kinds shown follow the model turned on or off and the analysis's mode
  page.watch(["modelShown", "analysis"], redraw);
  // the shell's view over the stack (req/shell/image/views-2d): the model alone hides the stack, the study's layers over black
  function showView() {
    stage.classList.toggle("alone", page.get("imageView") === "alone");
    redraw();
  }
  page.watch("imageView", showView);

  // a stack in the 2D viewer while the page's flat is on (req/shell/image/views-2d), its 3D view kept as it was to come back to
  const showFlat = () => { if (vol) show3d(can3d && !page.get("flat"), true); };
  page.watch("flat", showFlat);
  /** @param {Partial<View3dState>} to */
  function aim(to) { Object.assign(S, to); redraw(); }

  // ---------- turning, zooming and panning: drag turns about the screen's axes, a sideways scroll about the line of
  // sight, a drag pans while panning is on (or shift is held), as a right-drag does, wheel or pinch zooms ----------
  // on any canvas that shows the stack's camera; an armed ruler takes each press first, then grab(e), when given, may take
  // it for that canvas's own drag by returning {move(e), up(e), cancel()}, then the study's own press listener may take it
  // by calling preventDefault(), as may its tool while capturesPointer(); a left press let go where it
  // began picks what pickAt found at the press (pick, and open on a double click), and a right one opens the study's menu
  // there (menuAt, req/shell/image/menu), as the 2D viewer's hooks are called (viewer2d.js)
  let /** @type {Partial<ViewerHooks>} */ hooks = {};
  /**
   * @param {HTMLElement} el
   * @param {(e: PointerEvent) => Grab | null | undefined} [grab]
   */
  function controls(el, grab) {
    const /** @type {Map<number, number[]>} */ pts = new Map(), /** @type {Map<number, { at: number[], it: unknown }>} */ down = new Map();
    // the camera as the gesture's first press found it, for a cancelled gesture to put back
    let /** @type {number | null} */ last = null, /** @type {Pick<View3dState, "rot" | "pivot" | "dist"> | null} */ was = null, /** @type {{ id: number, at: number[] } | null} */ right = null;
    el.addEventListener("pointerdown", (e) => {
      right = e.button === 2 ? { id: e.pointerId, at: [e.clientX, e.clientY] } : null;
      const g = pts.size ? null : rulerGrab(e, el) || grab?.(e);
      if (g) return drag(el, e, { move: g.move, drop: g.up, cancel: () => g.cancel?.() });
      if (e.defaultPrevented || hooks.capturesPointer?.()) return;
      if (e.button === 0 && !pts.size) down.set(e.pointerId, { at: [e.clientX, e.clientY], it: hooks.pickAt?.(e) ?? null }); else down.clear();
      if (!pts.size) was = { rot: S.rot, pivot: S.pivot, dist: S.dist };
      pts.set(e.pointerId, [e.clientX, e.clientY]); S.dragging = true; last = null;
      drag(el, e, { move, drop: end, cancel, view: true });
    });
    el.addEventListener("pointerup", (e) => {
      const r = right; right = null;
      if (r?.id === e.pointerId && e.button === 2 && Math.hypot(e.clientX - r.at[0], e.clientY - r.at[1]) < CLICK_PX) flat.openMenu(e);
    });
    el.addEventListener("dblclick", (e) => {
      if (R.armed || hooks.capturesPointer?.()) return;
      const it = hooks.pickAt?.(e);
      if (it != null) hooks.open?.(it);
    });
    /** @param {PointerEvent} e */
    function end(e) {
      const d = down.get(e.pointerId); down.delete(e.pointerId);
      pts.delete(e.pointerId); if (!pts.size) { S.dragging = false; redraw(); } last = null;
      if (d && Math.hypot(e.clientX - d.at[0], e.clientY - d.at[1]) < CLICK_PX) hooks.pick?.(d.it);
    }
    function cancel() {
      if (!pts.size) return;
      pts.clear(); down.clear(); last = null;
      Object.assign(S, was, { dragging: false }); redraw();
    }
    /** @param {PointerEvent} e */
    function move(e) {
      if (!pts.has(e.pointerId)) return;
      const prev = /** @type {number[]} */ (pts.get(e.pointerId)); pts.set(e.pointerId, [e.clientX, e.clientY]);
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1], k = 2.2 / el.clientHeight;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (last) zoomAt(el, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (S.dist * last) / d);
        last = d; pan((-dx * k * S.dist) / 6, (dy * k * S.dist) / 6);
      } else if (S.held || panning() || e.shiftKey || e.buttons === 2) pan((-dx * k * S.dist) / 3, (dy * k * S.dist) / 3);
      else { S.rot = turn(S.rot, 1, -dx * TURN_PER_PX); S.rot = turn(S.rot, 0, -dy * TURN_PER_PX); }
      redraw();
    }
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    el.addEventListener("wheel", (e) => {
      e.preventDefault();
      flat.closeMenu();
      const line = e.deltaMode === 1 ? WHEEL_LINE_PX : 1;
      if (e.deltaY) zoomAt(el, e.clientX, e.clientY, S.dist * Math.exp(e.deltaY * line * 0.001));
      if (e.deltaX && !S.held) S.rot = turn(S.rot, 2, e.deltaX * line * ROLL_PER_PX);
      redraw();
    }, { passive: false });
    new ResizeObserver(redraw).observe(el);
  }

  // ---------- the ruler, the 2D view's (req/shell/tools/ruler) on the plane of the top slice shown: its points in
  // world coordinates, and while dragging an orb of the reach around the first ----------
  const /** @type {Ruler3d} */ R = { armed: false, from: null, to: null, live: false }, rulerBtn = $("#ruler-btn");
  /** @param {boolean} on */
  function rulerSet(on) {
    Object.assign(R, { armed: on, from: null, to: null, live: false });
    rulerBtn.setAttribute("aria-pressed", String(on)); stage.classList.toggle("measuring", on); redraw();
  }
  // where the line of sight through a pointer on el meets the plane z of the world, [x, y, z]; null where the view looks along it
  /**
   * @param {Pick<MouseEvent, "clientX" | "clientY">} e
   * @param {number} z
   * @param {Element} [el]
   * @returns {Vec3 | null}
   */
  function atDepth(e, z, el = cv) {
    const r = el.getBoundingClientRect(), iv = M.inv(camera(r.width / r.height));
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = 1 - ((e.clientY - r.top) / r.height) * 2;
    const [a, b] = [-1, 1].map((d) => { const w = M.xf(iv, [nx, ny, d]); return w.slice(0, 3).map((v) => v / w[3]); });
    if (Math.abs(b[2] - a[2]) < 1e-9) return null;
    const t = (z - a[2]) / (b[2] - a[2]);
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), z];
  }
  const topSlice = () => half[2] * (1 - (2 * S.z0) / /** @type {Volume3d} */ (vol).Z);
  /** @param {Mat4} vp */
  function rulerDraw(vp) {
    if (!R.from) { rulerSvg.replaceChildren(); return; }
    const W = cv.clientWidth, H = cv.clientHeight;
    rulerSvg.setAttribute("width", String(W)); rulerSvg.setAttribute("height", String(H));
    const P = (/** @type {readonly number[]} */ p) => { const v = M.xf(vp, p); return v[3] > 0 ? [((v[0] / v[3] + 1) / 2) * W, ((1 - v[1] / v[3]) / 2) * H] : null; };
    const a = P(R.from), b = P(/** @type {Vec3} */ (R.to)), reach = Math.hypot(/** @type {Vec3} */ (R.to)[0] - R.from[0], /** @type {Vec3} */ (R.to)[1] - R.from[1]);
    if (!a || !b) { rulerSvg.replaceChildren(); return; }
    const rim = R.live && P(R.from.map((v, i) => v + reach * S.rot[0][i]));
    rulerMarks(rulerSvg, a, b, rulerText(reach * perWorld, page.get("image")?.um ? "µm" : "px"), (mk) => {
      if (!rim) return [];
      const fill = mk("radialGradient", { id: "v3-orb-fill", cx: 0.38, cy: 0.34, r: 0.7 });
      for (const [o, op] of [[0, 0.42], [0.65, 0.12], [1, 0.26]]) fill.append(mk("stop", { offset: o, "stop-color": "#fff", "stop-opacity": op }));
      const defs = mk("defs", {}); defs.append(fill);
      return [defs, mk("circle", { class: "orb", cx: a[0], cy: a[1], r: Math.hypot(rim[0] - a[0], rim[1] - a[1]), fill: "url(#v3-orb-fill)" })];
    });
  }
  // an armed ruler takes every left press for its drag, on the top slice shown; one let go within a few pixels, or where
  // the view looks along that slice, measures nothing
  /**
   * @param {PointerEvent} e
   * @param {Element} el
   * @returns {Grab | null}
   */
  function rulerGrab(e, el) {
    if (!R.armed || e.button !== 0 || !vol) return null;
    const p = atDepth(e, topSlice(), el);
    if (!p) return { move() {}, up() {} };
    Object.assign(R, { from: p, to: p, live: true, at: [e.clientX, e.clientY] }); redraw();
    const drop = (/** @type {PointerEvent | null} */ e) => {
      R.live = false;
      if (!e || Math.hypot(e.clientX - /** @type {number[]} */ (R.at)[0], e.clientY - /** @type {number[]} */ (R.at)[1]) < CLICK_PX) R.from = R.to = null;
      else { R.armed = false; stage.classList.remove("measuring"); }
      redraw();
    };
    return { move(e) { const q = atDepth(e, /** @type {Vec3} */ (R.from)[2], el); if (q) { R.to = q; redraw(); } }, up: drop, cancel: () => drop(null) };
  }
  controls(cv);

  // ---------- the tools ----------
  const ui = (/** @type {string} */ id) => /** @type {HTMLInputElement} */ (tools.querySelector("#" + id) || slicesRow.querySelector("#" + id));
  // zoom as the 2D view's: a share of the whole stack in view
  const zoomText = () => { if (mode3d) $("#zoom-label").textContent = Math.round((FIT_DIST / S.dist) * 100) + "%"; };
  function sync() {
    ui("v3-z0").value = String(S.z0); ui("v3-z1").value = String(S.z1); ui("v3-zs").value = umText(S.zs); ui("v3-zs").setAttribute("aria-valuenow", String(S.zs));
    if (vol) geometry();
    redraw();
  }
  const bubble = /** @type {HTMLElement} */ (slicesRow.querySelector(".bubble"));
  const tell = (/** @type {HTMLInputElement} */ i) => { bubble.textContent = String(+i.value + 1); bubble.style.setProperty("--v", String(vol && vol.Z > 1 ? +i.value / (vol.Z - 1) : 0)); bubble.hidden = false; };
  for (const i of [ui("v3-z0"), ui("v3-z1")]) {
    i.addEventListener("pointerdown", () => { tell(i); addEventListener("pointerup", () => { bubble.hidden = true; }, { once: true }); });
    i.addEventListener("blur", () => { bubble.hidden = true; });
  }
  ui("v3-z0").oninput = (e) => { S.z0 = Math.min(+/** @type {HTMLInputElement} */ (e.target).value, S.z1); tell(/** @type {HTMLInputElement} */ (e.target)); sync(); };
  ui("v3-z1").oninput = (e) => { S.z1 = Math.max(+/** @type {HTMLInputElement} */ (e.target).value, S.z0); tell(/** @type {HTMLInputElement} */ (e.target)); sync(); };
  const spacing = (/** @type {number} */ v) => {
    v = Math.min(Math.max(+v.toFixed(2), ZS.min), ZS.max);
    if (!(v > 0) || v === S.zs) return sync();
    S.zs = v; spacingNote("you"); sync(); spacingHeard.forEach((fn) => fn());
  };
  ui("v3-zs").onchange = (e) => spacing(parseFloat(/** @type {HTMLInputElement} */ (e.target).value) || S.zs);
  ui("v3-zs").onkeydown = (e) => {
    const by = /** @type {Record<string, number | undefined>} */ ({ ArrowUp: 1, ArrowDown: -1 })[e.key];
    if (by) { e.preventDefault(); spacing(S.zs + by * ZS.step); } else if (e.key === "Enter") spacing(parseFloat(/** @type {HTMLInputElement} */ (e.target).value) || S.zs);
  };
  ui("v3-zs-up").onclick = () => spacing(S.zs + ZS.step);
  ui("v3-zs-down").onclick = () => spacing(S.zs - ZS.step);
  /** @type {HTMLElement} */ (slicesRow.querySelector(".levels")).ondblclick = () => { if (vol) { S.z0 = 0; S.z1 = vol.Z - 1; sync(); } };
  // a study showing part of the stack may put it back to its own view instead
  const resetView = () => { if (resetHeard.some((fn) => fn())) return redraw(); Object.assign(S, { rot: facing(0, 0), pivot: [0, 0, 0], clip: null, dist: FIT_DIST }); redraw(); };
  ui("v3-reset").onclick = resetView;
  shell.actions.add({ id: "v3-reset-key", label: "Reset view", keys: ["KeyR"], kind: "press", legend: false, control: "#v3-reset" });
  // who stated the spacing between slices, S.zsFrom: "file", "you", the one the study names, or null for a guess; the
  // spacing's tooltip says so
  /** @param {string | null} from */
  function spacingNote(from) {
    S.zsFrom = from;
    ui("v3-zs").dataset.help = from === "file" ? `${S.zs} µm between slices, as the file records.`
      : from === "you" ? `${S.zs} µm between slices, as you set it.`
      : from ? `${S.zs} µm between slices, as ${from} stated; the file does not record it.`
      : `${S.zs} µm between slices is a guess: the file does not record it. Judge shapes, not depth in µm.`;
  }
  // the 3D parts on the page while this is the study's viewer, each as it was built when it comes back; none while not
  const asBuilt = asLoaded([tools, stage, palettes], actionsOwn);
  /** @param {boolean} on */
  function placed(on) {
    if (!on) { for (const el of [tools, stage, palettes]) el.remove(); return; }
    asBuilt(); panOn = false;
    if (tools.isConnected) return;
    bar.insertBefore(tools, zoom.parentElement === bar ? zoom : bar.firstChild);
    $("#scroller").after(stage);
    document.body.append(palettes);
  }
  placed(true);

  // the one place both viewers look at (req/shell/image/views-2d): the image point the 3D view turns about, at its scale
  // there, in the image's pixels. left: the 3D view as it was left for the 2D one and what the 2D view was given, to tell
  // on the way back whether either moved; "opening" while an image opens, its viewer chosen, nothing handed over
  let /** @type {Left | "opening" | null} */ left = null;
  const camOf = () => JSON.stringify([S.rot, S.pivot, S.dist, S.clip]);
  const pxPerWorld = () => (/** @type {Volume3d} */ (vol).X * /** @type {Volume3d} */ (vol).bin) / (2 * half[0]);
  /** @returns {Look | null} */
  function lookOf3d() {
    const h = cv.clientHeight;
    if (!h) return null;
    return { x: ((S.pivot[0] / half[0] + 1) / 2) * /** @type {Volume3d} */ (vol).X * /** @type {Volume3d} */ (vol).bin, y: ((1 - S.pivot[1] / half[1]) / 2) * /** @type {Volume3d} */ (vol).Y * /** @type {Volume3d} */ (vol).bin, zoom: 1 / (perPx(h) * pxPerWorld()) };
  }
  const sameLook = (/** @type {Look | null} */ a, /** @type {Look | null} */ b) => !!a && !!b && Math.abs(a.x - b.x) * a.zoom < 1 && Math.abs(a.y - b.y) * a.zoom < 1 && Math.abs(a.zoom / b.zoom - 1) < 1e-3;
  /** @param {Look | null} seen3d */
  function toFlat(seen3d) {
    if (seen3d) flat.lookAt(seen3d.x, seen3d.y, seen3d.zoom);
    left = { cam: camOf(), look: flat.look() };
  }
  // a 3D view a study aimed while the stack was flat stays as aimed; one the 2D view left where it was given comes back as
  // it was; any other looks straight down on what the 2D view showed, the area cut away kept
  /** @param {Look | null} seen2d */
  function to3d(seen2d) {
    const was = left; left = null;
    if (!was || !seen2d || !cv.clientHeight || /** @type {Left} */ (was).cam !== camOf() || sameLook(seen2d, /** @type {Left} */ (was).look)) return;
    const k = pxPerWorld();
    Object.assign(S, { rot: facing(0, 0), pivot: [half[0] * ((2 * seen2d.x) / (/** @type {Volume3d} */ (vol).X * /** @type {Volume3d} */ (vol).bin) - 1), half[1] * (1 - (2 * seen2d.y) / (/** @type {Volume3d} */ (vol).Y * /** @type {Volume3d} */ (vol).bin)), 0],
      dist: Math.min(Math.max(cv.clientHeight / (2 * TAN_HALF_FOV * seen2d.zoom * k), MIN_DIST), 12) });
    redraw();
  }
  // on: the stack in 3D; swap: the user switched viewers, which hand over the place they look at
  /**
   * @param {boolean} on
   * @param {boolean} [swap]
   */
  function show3d(on, swap = false) {
    const was3d = mode3d, is3d = on && !!vol;
    if (left === "opening") swap = false;
    const seen3d = swap && was3d && !is3d ? lookOf3d() : null, seen2d = swap && !was3d && is3d ? flat.look() : null;
    mode3d = is3d;
    if (!mode3d) flatten();
    stage.hidden = !mode3d; tools.hidden = !mode3d; $("#scroller").hidden = mode3d;
    flat.rowsAfter(mode3d ? [slicesRow] : []); flat.rowsWith(mode3d ? depthRow : null);
    flat.zoomWith(mode3d ? (k) => { S.dist = Math.min(Math.max(S.dist / k, MIN_DIST), 12); redraw(); } : null);
    rulerSet(false); flat.rulerWith(mode3d ? () => rulerSet(rulerBtn.getAttribute("aria-pressed") !== "true") : null);
    if (mode3d) $("#view").dataset.v3 = ""; else delete $("#view").dataset.v3;
    if (ringBox) { flat.ring(mode3d ? null : ringBox); placeRing(); }
    minimapPicture();
    if (swap && was3d && !is3d) toFlat(seen3d);
    if (swap && !was3d && is3d) to3d(seen2d);
  }

  // ---------- the image ----------
  // the 2D view's flattened planes from the slices the Slices range shows, each pixel the brightest of them
  // (req/shell/image/views-2d); flatOf, the range the 2D view was last given
  let /** @type {string | null} */ flatOf = null;
  function flatten() {
    const im = page.get("image"), key = `${S.z0},${S.z1}`;
    if (!vol || !im || key === flatOf) return;
    flatOf = key;
    if (S.z0 === 0 && S.z1 === im.Z - 1) return flat.flatPlanes(im.planes);
    const n = im.W * im.H, C = Math.floor(im.planes.length / (n * (1 + im.Z))), out = new Uint8Array(C * n);
    for (let c = 0; c < C; c++) {
      const top = out.subarray(c * n, (c + 1) * n);
      for (let z = S.z0; z <= S.z1; z++) {
        const s = im.planes.subarray(C * n + (c * im.Z + z) * n, C * n + (c * im.Z + z + 1) * n);
        for (let i = 0; i < n; i++) if (s[i] > top[i]) top[i] = s[i];
      }
    }
    flat.flatPlanes(out);
  }
  /** @param {PageImage | null} im */
  function take(im) {
    const C = im && im.Z > 1 ? Math.floor(im.planes.length / (im.W * im.H * (1 + im.Z))) : 0;
    if (!active || !C) { vol = null; can3d = false; show3d(false); return; }
    // the volume is the study's to read as well as the 3D view's to draw: made without WebGL2 too, which only the view needs
    const drawn = !!initGL();
    const bin = Math.max(1, Math.ceil(Math.max(/** @type {PageImage} */ (im).W, /** @type {PageImage} */ (im).H) / (drawn ? Math.min(MAX_SIDE, /** @type {WebGL2RenderingContext} */ (gl).getParameter(/** @type {WebGL2RenderingContext} */ (gl).MAX_3D_TEXTURE_SIZE)) : MAX_SIDE)));
    const { vols, X, Y } = binned(/** @type {PageImage} */ (im).planes, C * /** @type {PageImage} */ (im).W * /** @type {PageImage} */ (im).H, Math.min(C, CHANNELS), /** @type {PageImage} */ (im).Z, /** @type {PageImage} */ (im).W, /** @type {PageImage} */ (im).H, bin);
    vol = { vols, X, Y, Z: /** @type {PageImage} */ (im).Z, bin };
    const v = shell.study?.view || {};
    flatOf = `0,${/** @type {PageImage} */ (im).Z - 1}`;
    Object.assign(S, { mode: v.render === "surface" ? 1 : 0, z0: 0, z1: /** @type {PageImage} */ (im).Z - 1,
      rot: facing(0, 0), dist: FIT_DIST, pivot: [0, 0, 0], clip: null, spot: null, held: false });
    left = "opening"; requestAnimationFrame(() => { if (left === "opening") left = null; });
    ui("v3-z0").max = ui("v3-z1").max = String(/** @type {PageImage} */ (im).Z - 1);
    if (/** @type {PageImage} */ (im).spacing) { S.zs = /** @type {PageImage} */ (im).spacing; spacingNote("file"); }
    else if (shell.study?.spacing) { S.zs = shell.study.spacing.um; spacingNote(shell.study.spacing.by || "the study"); }
    else { S.zs = 1; spacingNote(null); }
    if (drawn) upload();
    can3d = drawn;
    sync(); show3d(can3d && !page.get("flat"));
  }
  page.watch("image", take);

  // ---------- what a study draws over the 3D view with: the camera, the stack's place in it, and the view's hooks ----------
  // World coordinates put the stack's middle at the origin, its longest side from -1 to 1; x right, y up the picture
  // (image rows run down), z towards the viewer (slice 0 nearest). shape is the volume drawn, [Z, Y, X], binned.
  /**
   * @template F
   * @param {F[]} list
   * @param {F} fn
   * @param {AbortSignal} [signal]
   */
  const hear = (list, fn, signal) => { list.push(fn); signal?.addEventListener("abort", () => list.splice(list.indexOf(fn), 1)); };
  const first = () => { const rows = flat.levels(); const k = rows.findIndex((c, i) => c.on && i < /** @type {Volume3d} */ (vol).vols.length); return k < 0 ? 0 : k; };
  const three = {
    M, S, FIT_DIST, facing,
    // the ruler on the view: its first and last point in world coordinates, while it is drawn
    get ruler() { return R.from ? { from: [...R.from], to: [.../** @type {Vec3} */ (R.to)] } : null; },
    get meta() { return vol ? { shape: [vol.Z, vol.Y, vol.X], um_per_px: (page.get("image")?.um || 1) * vol.bin } : null; },
    get half() { return half; },
    get stage() { return stage; },
    camera, redraw, axes,
    // a canvas of the study's in the stack's camera given the view's gestures and the study's hooks, as the stack's own
    controls,
    // whether a drag pans rather than turns just now, and whether the ruler takes the next press, for a study's own
    // drags to give way to them
    get panning() { return panning(); },
    get measuring() { return R.armed; },
    // the study's menu opened at an event's point, as a right-click opens it, or closed; whether it is open
    menu: (/** @type {MouseEvent} */ e) => flat.openMenu(e),
    closeMenu: () => flat.closeMenu(),
    get menuOpen() { return flat.menuOpen(); },
    // a listener for every frame drawn, or every change of the slice spacing, until signal (the study's) ends it
    /**
     * @param {() => void} fn
     * @param {AbortSignal} [signal]
     */
    onDraw: (fn, signal) => hear(drawers, fn, signal),
    // a pass of a canvas painter's, its kind named: "tools", "model" or "edit", drawn in that order, each only while the shell
    // shows its kind, until signal (the study's) ends it
    /**
     * @param {LayerKind} kind
     * @param {() => void} fn
     * @param {AbortSignal} [signal]
     */
    paint: (kind, fn, signal) => hear(passes[kindOf(kind)], fn, signal),
    /**
     * @param {() => void} fn
     * @param {AbortSignal} [signal]
     */
    onSpacing: (fn, signal) => hear(spacingHeard, fn, signal),
    // a listener for Reset View, which puts the view back itself when it returns true
    /**
     * @param {() => boolean | void} fn
     * @param {AbortSignal} [signal]
     */
    onReset: (fn, signal) => hear(resetHeard, fn, signal),
    // a box of the stack's field, [x0, y0, x1, y1] in µm from its top left, framed alone from straight above, filling that
    // much of the view, the rest of the stack cut away; fit() the whole stack again (req/shell/analysis/area-key), as the 2D
    // viewer's frame and fit
    /**
     * @param {Box} box
     * @param {number} fill
     */
    frame([x0, y0, x1, y1], fill) {
      if (!vol) return;
      const um = page.get("image")?.um || 1, W = vol.X * vol.bin * um, H = vol.Y * vol.bin * um;
      const lo = [half[0] * (2 * x0 / W - 1), half[1] * (1 - 2 * y1 / H)], hi = [half[0] * (2 * x1 / W - 1), half[1] * (1 - 2 * y0 / H)];
      const h = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2;
      aim({ rot: facing(0, 0), clip: [lo[0], lo[1], hi[0], hi[1]], pivot: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0],
        dist: Math.max(MIN_DIST, FIT_DIST * h / fill), held: false });
    },
    fit() { aim({ clip: null, held: false, rot: facing(0, 0), pivot: [0, 0, 0], dist: FIT_DIST }); },
    // a canvas of the study's in the stack's camera, its layers, over the stack; null for none
    /** @param {HTMLElement | null} el */
    place(el) {
      for (const o of stage.querySelectorAll(".v3-side")) if (o !== el) o.remove();
      if (el) { el.classList.add("v3-side"); stage.append(el); }
      showView();
    },
    // a mask over the volume's voxels, 255 inside, and which side of it to show: "inside", "outside", or all of it
    /**
     * @param {Uint8Array | null} m
     * @param {string} [side]
     */
    setMask(m, side) {
      mask = m && vol && m.length === vol.Z * vol.Y * vol.X ? m : null;
      keepSide = mask ? (/** @type {Record<string, number | undefined>} */ ({ inside: 1, outside: 2 })[String(side)] || 0) : 0;
      if (gl && vol) texture(CHANNELS, mask);
      redraw();
    },
    // a pointer's place on the shown image's pixels at the stack's middle depth, [x, y]; null where the view looks along
    // that plane. From straight above it is the pixel under the pointer, through every slice.
    /**
     * @param {Pick<MouseEvent, "clientX" | "clientY">} e
     * @returns {[x: number, y: number] | null}
     */
    toImage(e) {
      const w = vol && atDepth(e, 0);
      return w && [((w[0] / half[0] + 1) / 2) * /** @type {Volume3d} */ (vol).X * /** @type {Volume3d} */ (vol).bin, ((1 - w[1] / half[1]) / 2) * /** @type {Volume3d} */ (vol).Y * /** @type {Volume3d} */ (vol).bin];
    },
    // where a pixel of the shown image at the stack's middle depth lies on the view, [x, y] from its top left; null
    // behind the camera
    /**
     * @param {number} x
     * @param {number} y
     * @returns {[x: number, y: number] | null}
     */
    toScreen(x, y) {
      if (!vol) return null;
      const r = cv.getBoundingClientRect(), v = M.xf(camera(r.width / r.height), [half[0] * ((2 * x) / (vol.X * vol.bin) - 1), half[1] * (1 - (2 * y) / (vol.Y * vol.bin)), 0]);
      return v[3] > 0 ? [((v[0] / v[3] + 1) / 2) * r.width, ((1 - v[1] / v[3]) / 2) * r.height] : null;
    },
    inClip: (/** @type {readonly number[]} */ w) => !S.clip || (w[0] >= S.clip[0] && w[0] <= S.clip[2] && w[1] >= S.clip[1] && w[1] <= S.clip[3]),
    // a small box around a world point seen from the side, looking level across the direction `along` (radians in the
    // image plane), so what lies above or below the point in depth shows beside it
    /**
     * @param {readonly number[]} at
     * @param {number} halfWidth
     * @param {number} along
     */
    focus(at, halfWidth, along) {
      const h = Math.min(halfWidth, half[0], half[1]);
      let p = along + Math.PI / 2;
      p = Math.atan2(Math.sin(p), Math.cos(p)); if (p > Math.PI / 2) p -= Math.PI; if (p < -Math.PI / 2) p += Math.PI;
      p = Math.min(Math.max(p, -Math.PI / 2 + 0.001), Math.PI / 2 - 0.001);
      Object.assign(S, { rot: facing(Math.PI / 2, p), clip: [at[0] - h, at[1] - h, at[0] + h, at[1] + h], pivot: [...at], dist: Math.max(MIN_DIST, h * 5) });
      redraw();
    },
    // the brightest shown voxel of the first shown channel on the line of sight through a canvas point (ndc -1..1) of
    // aspect asp: the world point under the pointer in depth, or null
    /**
     * @param {number} nx
     * @param {number} ny
     * @param {number} asp
     * @returns {number[] | null}
     */
    brightestOnRay(nx, ny, asp) {
      if (!vol) return null;
      const iv = M.inv(camera(asp)), { X, Y, Z } = vol;
      const a = M.xf(iv, [nx, ny, -1]), b = M.xf(iv, [nx, ny, 1]);
      const ro = a.slice(0, 3).map((v) => v / a[3]), far = b.slice(0, 3).map((v) => v / b[3]);
      const rd = far.map((v, k) => v - ro[k]), l = Math.hypot(...rd); for (let k = 0; k < 3; k++) rd[k] = rd[k] / l || 1e-6;
      const c = S.clip || [-half[0], -half[1], half[0], half[1]];
      const lo = [c[0], c[1], half[2] * (1 - (2 * (S.z1 + 1)) / Z)], hi = [c[2], c[3], half[2] * (1 - (2 * S.z0) / Z)];
      let tN = 0, tF = Infinity;
      for (let k = 0; k < 3; k++) { const t0 = (lo[k] - ro[k]) / rd[k], t1 = (hi[k] - ro[k]) / rd[k]; tN = Math.max(tN, Math.min(t0, t1)); tF = Math.min(tF, Math.max(t0, t1)); }
      if (!(tF > tN)) return null;
      const A = vol.vols[first()], step = half[0] / X;
      const kept = (/** @type {number} */ i) => (!keepSide ? 1 : (/** @type {Uint8Array} */ (mask)[i] > 127) === (keepSide === 1) ? 1 : 0);
      let best = -1, /** @type {number[] | null} */ at = null;
      for (let t = tN; t <= tF; t += step) {
        const p = ro.map((v, k) => v + rd[k] * t);
        const x = Math.min(X - 1, Math.floor(((p[0] / half[0] + 1) / 2) * X)), y = Math.min(Y - 1, Math.floor(((1 - p[1] / half[1]) / 2) * Y));
        const z = Math.min(Z - 1, Math.floor(((1 - p[2] / half[2]) / 2) * Z));
        if (x < 0 || y < 0 || z < 0) continue;
        const i = (z * Y + y) * X + x, v = A[i] * kept(i);
        if (v > best) { best = v; at = p; }
      }
      return at;
    },
    // the first shown channel's volume, slices of Y rows of X, and its colour for a value at a depth (0..1 through the
    // slices shown), as the 3D view paints it: [r, g, b] of 0 to 255
    volume: () => vol && vol.vols[first()],
    // the same channel at the stack's own pixels, never binned: {X, Y, Z, data}, slices of Y rows of X, a view into the
    // page's image rather than a copy
    pixels() {
      const im = page.get("image");
      if (!vol || !im) return null;
      const n = im.W * im.H, C = Math.floor(im.planes.length / (n * (1 + im.Z))), c = first(), at = C * n + c * im.Z * n;
      return { X: im.W, Y: im.H, Z: im.Z, data: im.planes.subarray(at, at + im.Z * n) };
    },
    // the depth colours of the first shown channel coloured by depth, as the 3D view paints them: a depth (0..1
    // through the slices shown) to [r, g, b] of 0 to 1; null while no shown channel is coloured by depth
    depthPalette() {
      const key = this.depthKey();
      return key ? (/** @type {number} */ x) => paletteAt(key, x) : null;
    },
    // the key of that palette (depth_palettes.js), or null
    /** @returns {PaletteKey | null} */
    depthKey() {
      return /** @type {PaletteKey | null} */ ((vol && flat.levels().find((x, k) => k < /** @type {Volume3d} */ (vol).vols.length && x.on && PALETTES[String(x.depth)]))?.depth ?? null);
    },
    /**
     * @param {number} v
     * @param {number} z
     */
    lut2d(v, z) {
      const c = flat.levels()[first()], w = Math.min(Math.max((v - c.black) / Math.max(1, c.white - c.black), 0), 1);
      const col = PALETTES[String(c.depth)] ? paletteAt(/** @type {PaletteKey} */ (c.depth), z) : rgb(c.colour);
      return col.map((x) => Math.round(x * w * 255));
    },
  };

  // The minimap's picture while the stack is in 3D (req/shell/ground-truth/area-map): the stack from above, every slice
  // flattened, each pixel its brightest and coloured at that depth as the image box paints it. The pass through every slice
  // is kept per stack and size; only its colouring follows the channels' levels.
  var /** @type {{ of: Uint8Array, w: number, h: number, top: Float64Array, depth: Uint16Array, lut: string | null, canvas: HTMLCanvasElement, shown?: HTMLCanvasElement } | null} */ flatPic = null;
  /** @returns {HTMLCanvasElement | null} */
  function fromAbove() {
    const A = vol && vol.vols[first()];
    if (!A) return null;
    const { X, Y, Z } = /** @type {Volume3d} */ (vol), n = X * Y, w = Math.min(X, 400), h = Math.max(1, Math.round((w * Y) / X));
    if (flatPic?.of !== A || flatPic.w !== w) {
      const top = new Float64Array(w * h).fill(-1), depth = new Uint16Array(w * h);
      const span = (/** @type {number} */ c, /** @type {number} */ len, /** @type {number} */ of) => [Math.floor((c * of) / len), Math.max(Math.floor(((c + 1) * of) / len), Math.floor((c * of) / len) + 1)];
      for (let cy = 0; cy < h; cy++) {
        const [y0, y1] = span(cy, h, Y);
        for (let cx = 0; cx < w; cx++) {
          const [x0, x1] = span(cx, w, X), o = cy * w + cx;
          let mv = -1, mz = 0;
          for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let z = 0; z < Z; z++) { const v = A[z * n + y * X + x]; if (v > mv) { mv = v; mz = z; } }
          top[o] = mv; depth[o] = mz;
        }
      }
      flatPic = { of: A, w, h, top, depth, lut: null, canvas: document.createElement("canvas") };
    }
    // the colours the image box paints, told apart by a few of them
    const lut = [0, 64, 128, 255, 4095].flatMap((v) => [0, .5, 1].map((z) => three.lut2d(v, z).join())).join(";");
    if (flatPic.lut !== lut) {
      const cv = flatPic.canvas; cv.width = w; cv.height = h;
      const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")), img = c.createImageData(w, h), d = img.data;
      for (let i = 0; i < w * h; i++) {
        const [r, g, b] = three.lut2d(flatPic.top[i], flatPic.depth[i] / Math.max(Z - 1, 1));
        d[4 * i] = r; d[4 * i + 1] = g; d[4 * i + 2] = b; d[4 * i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
      // a new canvas each colouring, so the minimap sees it is another picture
      const kept = document.createElement("canvas"); kept.width = w; kept.height = h; /** @type {CanvasRenderingContext2D} */ (kept.getContext("2d")).drawImage(cv, 0, 0);
      flatPic.lut = lut; flatPic.shown = kept;
    }
    return /** @type {HTMLCanvasElement} */ (flatPic.shown);
  }
  function minimapPicture() { flat.minimapPicture(mode3d ? fromAbove() : null); }

  function placeRing() {
    const at = ringBox && mode3d ? three.toScreen((ringBox[0] + ringBox[2]) / 2, (ringBox[1] + ringBox[3]) / 2) : null;
    ringEl.hidden = !at;
    if (at) { ringEl.style.left = `${at[0]}px`; ringEl.style.top = `${at[1]}px`; }
  }
  drawers.push(placeRing);

  return {
    ...flat,
    // whether the image open is a stack the 3D view can draw
    get can3d() { return can3d; },
    three,
    /** @param {Partial<ViewerHooks> | null | undefined} h */
    use(h) { hooks = h || {}; flat.use(h); },
    // the walk's areas on the minimap, over the stack from above while it is in 3D
    /** @param {AreaMap | null} map */
    areaMap(map) { if (map) minimapPicture(); flat.areaMap(map); },
    // rings a box of the image (viewer2d.js's ring): at the stack's middle depth while the stack is shown in 3D, with no pan
    // the 3D view has no pan, so what it rings is always in view
    inView: (/** @type {readonly number[]} */ box) => (mode3d ? true : flat.inView(box)),
    /**
     * @param {Box | null} box
     * @param {{ pan?: boolean }} [opts]
     */
    ring(box, opts) {
      ringBox = box ? /** @type {Quad} */ (box.slice(0, 4)) : null;
      flat.ring(mode3d ? null : box, opts);
      placeRing();
    },
    // the shell says whether this is the viewer of the study on the page; the 3D parts go when it is not
    /** @param {boolean} on */
    active(on) { active = on; panKey(on); placed(on); take(on ? page.get("image") : null); },
    get overlay() { return flat.overlay; }, get scroller() { return flat.scroller; },
  };
}

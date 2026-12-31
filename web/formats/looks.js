// A study's looks (req/setup/settings/looks): each colour and line width it draws over the image, declared in its study.json with
// a default, beside the shell's own that every study draws, and what the owner changed of them, kept in the settings file's `looks`.
"use strict";
import shellLooks from "./shell_looks.json" with { type: "json" };

/**
 * A theme's colours, or one colour for both
 * @typedef {string | { dark: string, light: string }} LookColour
 */
/**
 * A look as study.json declares it
 * @typedef {{ key: string, part: LookPart, label: string, colour?: LookColour, width?: number }} DeclaredLook
 */
/**
 * The section of Study Setup that sets a look
 * @typedef {"view" | "view2d" | "edit" | "cards" | "areas"} LookPart
 */
/**
 * What the owner changed of the looks, by key
 * @typedef {Record<string, { colour?: string, width?: number }>} LookSet
 */
/**
 * A look as drawn: the declared one, its colour and width those set where the owner set them
 * @typedef {DeclaredLook & { set: { colour?: string, width?: number } }} Look
 */

export const PARTS = /** @type {const} */ (["view", "view2d", "edit", "cards", "areas"]);
// the looks of what the shell draws over every study's image, its areas
const SHELL = /** @type {readonly DeclaredLook[]} */ (shellLooks);
export const WIDTHS = /** @type {const} */ ({ min: 0.25, max: 8 });
const HEX = /^#[0-9a-f]{6}$/i;

/** @param {unknown} v @returns {v is string} */
export const isColour = (v) => typeof v === "string" && HEX.test(v);
/** @param {unknown} v @returns {v is number} */
export const isWidth = (v) => typeof v === "number" && Number.isFinite(v) && v >= WIDTHS.min && v <= WIDTHS.max;

// what a settings file's `looks` says, keeping a key's colour and width only where each is one the page can draw
/** @param {unknown} v @returns {LookSet} */
export function lookSetOf(v) {
  /** @type {LookSet} */
  const out = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [key, one] of Object.entries(v)) {
    if (!one || typeof one !== "object") continue;
    const { colour, width } = /** @type {{ colour?: unknown, width?: unknown }} */ (one);
    const kept = { ...(isColour(colour) ? { colour } : {}), ...(isWidth(width) ? { width } : {}) };
    if (Object.keys(kept).length) out[key] = kept;
  }
  return out;
}

// the shell's looks and the study's declared ones, with what the settings file set of each; what it sets of a look not declared, or a
// width of one drawn at no width, is left out
/** @param {readonly DeclaredLook[] | undefined} declared @param {LookSet | undefined} set @returns {Look[]} */
export function looksOf(declared, set) {
  return [...SHELL, ...(declared ?? [])].map((d) => {
    const s = set?.[d.key] ?? {};
    return { ...d, set: { ...(d.colour != null && s.colour ? { colour: s.colour } : {}), ...(d.width != null && s.width != null ? { width: s.width } : {}) } };
  });
}

// a look's colour in a theme: the one set, else the declared default for that theme
/** @param {Look} l @param {"dark" | "light"} theme @returns {string | null} */
export const colourIn = (l, theme) => l.set.colour ?? (l.colour == null ? null : typeof l.colour === "string" ? l.colour : l.colour[theme]);
/** @param {Look} l @returns {number | null} */
export const widthOf = (l) => l.set.width ?? l.width ?? null;

// a look's colour and width as the page draws it now, in the theme on show; null where the study declares none
/** @param {string} key @returns {{ colour: string | null, width: number | null }} */
export function lookNow(key) {
  const css = getComputedStyle(document.documentElement), w = parseFloat(css.getPropertyValue(`--look-${key}-w`));
  return { colour: css.getPropertyValue(`--look-${key}`).trim() || null, width: Number.isFinite(w) ? w : null };
}

// each look by its key, its colour and width in the theme on show, as a function that answers the same object until the
// theme turns
/** @param {readonly Look[]} looks */
export function looksNow(looks) {
  /** @type {{ theme: string, by: Readonly<Record<string, { readonly colour: string | null, readonly width: number | null }>> } | null} */
  let last = null;
  return () => {
    const set = document.documentElement.dataset.theme, theme = set === "light" || (set !== "dark" && matchMedia("(prefers-color-scheme: light)").matches) ? "light" : "dark";
    if (last?.theme !== theme) last = { theme, by: Object.freeze(Object.fromEntries(looks.map((l) => [l.key, Object.freeze({ colour: colourIn(l, theme), width: widthOf(l) })]))) };
    return last.by;
  };
}

// the style sheet that gives every look its CSS properties, --look-<key> and --look-<key>-w, in each theme as the page's tokens are
/** @param {readonly Look[]} looks */
export function looksSheet(looks) {
  /** @param {"dark" | "light"} theme */
  const props = (theme) => looks.flatMap((l) => {
    const c = colourIn(l, theme), w = widthOf(l);
    return [...(c ? [`--look-${l.key}: ${c};`] : []), ...(w != null ? [`--look-${l.key}-w: ${w}px;`] : [])];
  }).join(" ");
  const dark = props("dark"), light = props("light");
  if (!dark && !light) return "";
  return `:root, :root[data-theme=dark] { ${dark} }\n:root[data-theme=light] { ${light} }\n@media (prefers-color-scheme: light) { :root:not([data-theme]) { ${light} } }`;
}

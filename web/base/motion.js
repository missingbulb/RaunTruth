// The page's animations, on both pages: on unless the user turned them off, or asks the system for reduced motion. Off, the stylesheet
// stops every animation and transition but the spinners'; motion the page starts itself asks still().
"use strict";
import { MOTION } from "./follows.js";

// the page's own setting alone, as its checkbox shows it
/** @returns {boolean} */
export function motionOn() {
  try { return localStorage.getItem(MOTION) !== "false"; } catch { return true; }
}
// the stylesheet told, as the two settings now stand, and again whenever the system's changes
export function showMotion() {
  document.documentElement.dataset.motion = still() ? "off" : "on";
  asked().addEventListener("change", showMotion);
}
export function still() { return !motionOn() || asked().matches; }
// the system's own setting; one object, which hears showMotion once however often it runs
let /** @type {MediaQueryList | undefined} */ query;
const asked = () => (query ??= matchMedia("(prefers-reduced-motion: reduce)"));
// an animation out of view is paused: Chrome keeps drawing every frame for one scrolled out of sight. Returns the watch, which a page
// putting a class back asks again
export function pauseOffscreen() {
  const inView = new IntersectionObserver((seen) => { for (const e of seen) e.target.classList.toggle("offscreen", !e.isIntersecting); });
  document.addEventListener("animationstart", (e) => inView.observe(/** @type {Element} */ (e.target)));
  return inView;
}
// the timing animate() takes for a pace the tokens name as --name, a duration and an easing: a motion script plays
// keeps the stylesheet's pace
/**
 * @param {string} name
 * @returns {{duration: number, easing: string}}
 */
export function timing(name) {
  const [t, ...easing] = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim().split(/\s+/);
  return { duration: parseFloat(t) * (t.endsWith("ms") ? 1 : 1000), easing: easing.join(" ") };
}

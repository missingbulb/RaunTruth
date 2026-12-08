// The icons on the keys legend's tiles (req/shell/image/keys): a fixed drawing of what each numbered view shows, the
// same in every study; key 5's the view a click turns to.

// a few cells of an image, and the marks a model draws round them
const CELLS = [[11, 12, 6], [28, 10, 4.5], [22, 25, 7], [9, 31, 4.5], [32, 31, 5.5]];
const image = (dx = 0, k = 1) => CELLS.map(([x, y, r]) => `<circle cx="${dx + x * k}" cy="${y * k + (1 - k) * 20}" r="${r * k}" fill="#46d35a"/>`).join("");
const marks = (dx = 0, k = 1, fill = "none") => `<g fill="${fill}" stroke="#ff5a78" stroke-width="1.4">${CELLS.map(([x, y, r]) =>
  `<circle cx="${dx + x * k}" cy="${y * k + (1 - k) * 20}" r="${r * k * 0.8}"/>`).join("")}</g>`;
const BG = `<rect width="40" height="40" fill="#07090b"/>`;

const ICONS = {
  // 1 the model alone, over black
  "alone-key": () => marks(0, 1, "#ff5a7833"),
  // 2 the image with its markings over it
  "markings-key": () => `${image()}${marks()}`,
  // 3 the image with the model beside the image alone
  "side-key": () => `${image(0, 0.5)}${marks(0, 0.5)}${image(20, 0.5)}<path d="M20 4v32" stroke="#9aa0a8" stroke-width="1"/>`,
  // 4 the area framed, the rest dimmed
  "area-key": () => `${image()}${marks()}<path d="M0 0h40v40H0z M13 15h19v18H13z" fill="#000a" fill-rule="evenodd"/>
    <rect x="13" y="15" width="19" height="18" fill="none" stroke="#ffd166" stroke-width="1.6"/>`,
  // 5 the stack in 3D, a box of slices; or flat, from straight above
  "swap-3d": () => `<g fill="none" stroke="#8dff98" stroke-width="1.3" stroke-linejoin="round"><path d="M20 7 33 13.5v14L20 34 7 27.5v-14z" fill="#2fa83c33"/>
    <path d="M7 13.5l13 6.5 13-6.5M20 20v14"/></g>`,
  "swap-2d": () => `<rect x="8" y="8" width="24" height="24" fill="#2fa83c33" stroke="#8dff98" stroke-width="1.3"/>${image(0, 0.6)}`,
};

// the icon of the view key id names into its tile; key 5's by the view a click turns to
export function drawViewIcon(id, { flat = false } = {}) {
  const thumb = document.querySelector(`#${id} .key-thumb, #key-${id} .key-thumb`);
  const draw = ICONS[id === "swap-key" ? (flat ? "swap-3d" : "swap-2d") : id];
  if (!thumb || !draw) return;
  thumb.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">${BG}${draw()}</svg>`;
}

// the 3D view's Panning tile: what a drag does now, a hand while it pans, an orbit while it turns the view (Lucide's
// hand and rotate-3d, ISC licence)
const line = (name, d) => `<svg viewBox="-3 -3 30 30" data-icon="${name}" aria-hidden="true"><rect x="-3" y="-3" width="30" height="30" fill="#07090b"/><g fill="none"
  stroke="#d4d8dd" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d.map((p) => `<path d="${p}"/>`).join("")}</g></svg>`;
export const PAN_ICONS = {
  pan: line("pan", ["M18 11V6a2 2 0 0 0-4 0", "M14 10V4a2 2 0 0 0-4 0v2", "M10 10.5V6a2 2 0 0 0-4 0v8",
    "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"]),
  turn: line("turn", ["M16.466 7.5C15.643 4.237 13.952 2 12 2 9.239 2 7 6.477 7 12s2.239 10 5 10c.342 0 .677-.069 1-.2",
    "m15.194 13.707 3.814 1.86-1.86 3.814", "M19 15.57c-1.804.885-4.274 1.43-7 1.43-5.523 0-10-2.239-10-5s4.477-5 10-5c4.838 0 8.873 1.718 9.8 4"]),
};

// An open outline (model/masks.js) drawn as an image to lay over the image at its box, pixel for pixel: its edge
// pixels in a colour, its inside faintly in the same, nothing else. The view layer's, for the model and its preview alike.
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

export function outlineURL(o, colour, { edge = 1, fill = 0.12 } = {}) {
  if (!o || !o.w || !o.h) return null;
  const c = document.createElement("canvas");
  c.width = o.w; c.height = o.h;
  const ctx = c.getContext("2d"), im = ctx.createImageData(o.w, o.h), d = im.data, [R, G, B] = hex(colour);
  const on = (x, y) => x >= 0 && y >= 0 && x < o.w && y < o.h && o.on[y * o.w + x] === 1;
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    if (!on(x, y)) continue;
    const rim = !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1), j = (y * o.w + x) * 4;
    d[j] = R; d[j + 1] = G; d[j + 2] = B; d[j + 3] = Math.round(255 * (rim ? edge : fill));
  }
  ctx.putImageData(im, 0, 0);
  return c.toDataURL();
}

// an SVG image of the outline at its box, made with svg(tag, attrs)
export function outlineImage(svg, o, colour, opts) {
  const href = outlineURL(o, colour, opts);
  return href ? svg("image", { href, x: o.x0, y: o.y0, width: o.w, height: o.h, preserveAspectRatio: "none", class: "mg-outline" }) : null;
}

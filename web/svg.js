// An SVG element with its attributes, for whatever draws over the image: the shell's own layers and a study's (shell.svg).
export const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
};

// Each left-bar box's edge as the user sees it (req/shell/left-bar/edges): "green", "orange", "red" or "none" for each box
// on show, top to bottom, read off the drawn edge against the page's own colours.
//   const [image, analysis, summary] = await edgeColours(page);
export const edgeColours = (page) => page.evaluate(() => {
  const probe = document.createElement("i"); document.body.append(probe);
  const tone = (v) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const named = { [tone("--yes")]: "green", [tone("--orange")]: "orange", [tone("--no")]: "red" };
  probe.remove();
  return [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => {
    const sh = getComputedStyle(b).boxShadow;
    if (sh === "none") return "none";
    return named[sh.match(/rgba?\([^)]*\)/)?.[0]] || `other ${sh}`;
  });
});

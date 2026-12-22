// Drives the page (web/) in headless Chromium in a phone-sized window, 390 by 844, and records an unsupported case
// (#1099): phones are not supported (req/shell/browsers/supported), and there NoR Finder's header, toolbar and status
// bar, signed in, in Public, run past the window's right edge.
// Exits 1 on a failed check, 2 when it cannot run.
//   node studies/nor/web-tests/phone_width_driver.mjs
import { testWorld, check, idle, look } from "../../../web-tests/world.mjs";

// the controls the explorer's phone world finds cut off, each by its place on the page
const CONTROLS = ["#user-menu > summary", "#theme", "#ruler-btn", "#zoom-in", "#sb-net", "#sb-version"];

const w = await testWorld();
w.site.withGoogle();
const owner = w.user("owner@acme.example").named("Acme Owner");
// in Public, so the header carries the Article link as a published study's does
w.studies.atStage("nor", "Public");
// the study with its article and three channels, each a button of the toolbar
const page = await w.device().signedInAs(owner).with({ viewport: { width: 390, height: 844 } })
  .withStudy("nor", { article: "https://example.org/article", channels: ["A", "B", "C"].map((name) => ({ name, shown: true })) }).opens("nor", { until: "title" });
await idle(page);
const past = await look(page, (sels) => sels.flatMap((sel) => {
  const e = document.querySelector(sel);
  if (!e?.checkVisibility()) return [];
  const over = Math.round(e.getBoundingClientRect().right - innerWidth);
  return over > 1 ? [`${sel} ${over}px`] : [];
}), CONTROLS);
check(past.length === CONTROLS.length, "at 390px wide, the account, theme, Ruler, Zoom in, network and version controls run past the window's right edge", past);
await w.end();

// A call to the browser that Playwright itself never ends (a context or page opened, an evaluate on a page that
// stopped answering), bounded: past its bound it fails naming the call, with where the page stood then, said on stderr
// as it trips so a run whose close then hangs too still tells it.
//   const page = await bounded("device h's newPage", () => ctx.newPage(), { timeout: STEP });
//   const open = await bounded("the popup() evaluate", () => page.evaluate(...), { page });
import { STEP } from "./deadlines.mjs";
import { saidLately } from "./harness.mjs";

// how long the page is given to say where it stands (look), itself bounded: a page stuck in its own script answers
// nothing
const LOOK = 2000;
// the most of the page's text said
const TEXT = 1500;

export async function bounded(what, call, { page = null, timeout = STEP, look = LOOK } = {}) {
  let timer;
  const tripped = new Promise((_, fail) => { timer = setTimeout(() => fail(TRIPPED), timeout); }); // bounds a hang: a call Playwright never ends
  try {
    return await Promise.race([call(), tripped]);
  } catch (e) {
    if (e !== TRIPPED) throw e;
    const stood = await standing(page, look), message = `${what} gave no answer in ${timeout} ms` + (stood ? "\n" + stood : "");
    console.error(message);
    throw new Error(message);
  } finally {
    clearTimeout(timer);
  }
}
const TRIPPED = Symbol("tripped");

// where the page stood: its address and its context's other pages, what its document says of itself, its work under
// way and its outside calls, and what the page and the browser said lately
async function standing(page, look) {
  const lines = [];
  if (page) {
    lines.push(`  page: ${page.url()}${page.isClosed() ? " (closed)" : ""}`);
    const others = page.context().pages().filter((p) => p !== page).map((p) => p.url());
    if (others.length) lines.push(`  its context's other pages: ${others.join(", ")}`);
    let timer;
    const looked = await Promise.race([
      page.evaluate((most) => ({
        readyState: document.readyState, title: document.title,
        dialogs: [...document.querySelectorAll("dialog[open]")].map((d) => "#" + d.id),
        doing: window.shellForTests?.work?.doing ?? null, wire: [...(window.callsOnTheWire || [])],
        text: (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, most),
      }), TEXT).catch((e) => ({ failed: String(e?.message ?? e).split("\n")[0] })),
      new Promise((ok) => { timer = setTimeout(() => ok(null), look); }), // bounds a hang: the page stuck too
    ]);
    clearTimeout(timer);
    if (!looked) lines.push(`  the page answered nothing in ${look} ms`);
    else if (looked.failed) lines.push(`  the page could not be read: ${looked.failed}`);
    else {
      lines.push(`  readyState: ${looked.readyState}, title: ${JSON.stringify(looked.title)}, open dialogs: ${looked.dialogs.join(", ") || "none"}`);
      lines.push(`  work under way: ${looked.doing === null ? "no shell" : looked.doing.join(", ") || "none"}; outside calls: ${looked.wire.join(", ") || "none"}`);
      lines.push(`  text: ${looked.text}`);
    }
  }
  const lately = saidLately();
  if (lately.length) lines.push("  lately:", ...lately.map((l) => "    " + l));
  return lines.join("\n");
}

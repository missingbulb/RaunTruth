// Diagnostic for #1466, on a branch that is never merged: wraps ResizeObserver, says at once any callback that
// changes a watched element's content box or starts watching one mid-loop, and on WebKit's loop error dumps the
// deliveries before it.
(() => {
  const RO = window.ResizeObserver, targets = new Map(), recent = [];
  const depth = (e) => { let d = 0; for (; e; e = e.parentElement) d++; return d; };
  const name = (e) => (e.id ? "#" + e.id : e.tagName.toLowerCase() + (typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/)[0] : "")) +
    (e.parentElement ? " in " + (e.parentElement.id ? "#" + e.parentElement.id : e.parentElement.tagName.toLowerCase() + (typeof e.parentElement.className === "string" && e.parentElement.className ? "." + e.parentElement.className.trim().split(/\s+/)[0] : "")) : "");
  const box = (e) => { const s = getComputedStyle(e); return s.display === "none" || !e.isConnected ? "none" : `${s.width}x${s.height}`; };
  const say = (t) => console.log("RO-PROBE " + t);
  let inLoop = null;
  window.ResizeObserver = class extends RO {
    constructor(cb) {
      const site = (new Error().stack.split("\n").slice(1).find((l) => !l.includes("ro_probe")) || "?").trim().replace(/https?:\/\/[^/]+\//, "");
      super((entries, obs) => {
        const t = performance.now().toFixed(1), min = Math.min(...entries.map((x) => depth(x.target)));
        const before = new Map([...targets.keys()].filter((e) => e.isConnected && depth(e) <= min).map((e) => [e, box(e)]));
        recent.push(`${t} ${site} delivered ${entries.map((x) => `${name(x.target)}@${depth(x.target)}=${Math.round(x.contentRect.width)}x${Math.round(x.contentRect.height)}`).join(", ")}`);
        if (recent.length > 40) recent.shift();
        inLoop = { site, min };
        cb(entries, obs);
        let n = 0;
        const check = () => {
          if (++n < 20) return queueMicrotask(check);
          inLoop = null;
          for (const [e, b] of before) { const now = box(e); if (now !== b) say(`${t} after ${site} (delivered min depth ${min}) the box of ${name(e)}@${depth(e)} went ${b} -> ${now}, watched by ${[...targets.get(e)].join(" | ")}`); }
        };
        queueMicrotask(check);
      });
      this.site = site;
    }
    observe(el, o) {
      if (inLoop && !targets.has(el)) say(`${performance.now().toFixed(1)} mid-loop, ${this.site} starts watching ${name(el)}@${depth(el)} (${box(el)}) during ${inLoop.site}, delivered min depth ${inLoop.min}`);
      if (!targets.has(el)) targets.set(el, new Set());
      targets.get(el).add(this.site);
      return super.observe(el, o);
    }
  };
  addEventListener("error", (e) => {
    if (!/ResizeObserver/.test(e.message)) return;
    say(`${performance.now().toFixed(1)} LOOP ERROR; the deliveries before it, oldest first:`);
    for (const r of recent) say("  " + r);
    say("  watched now: " + [...targets.keys()].filter((x) => x.isConnected).map((x) => `${name(x)}@${depth(x)}=${box(x)}`).join(", "));
  });
})();

// The ways out a study's code may try from its frame (web/sandbox/), as sandbox_escape_driver.mjs hands them to it,
// one case each: tries, a function run inside the frame as the study's own code, given at (addresses of this case's
// alone, each listened to: url, https, ws, stun, name for a DNS name; mark: a <link> that connects ahead, as markup;
// xml: the same as XML) and say(words). What it says "reached ..." is out of its reach in the sandbox. heard: what
// the same code makes the listener hear from a frame with no policy, by engine or for all of them, which says the
// case would have been heard; an engine it leaves out hears nothing of the case even there, and there only what the
// code itself says counts. logic: tried in the study's logic too, a worker; panel: false, there alone. reaches: that
// frame's code says it reached what it tried. alone: tried in a page of its own, since it may take the page away.
const EVERY = (...kinds) => ({ chromium: kinds, firefox: kinds, webkit: kinds });
// Chromium as Playwright ships it connects ahead for no hint; Firefox looks the name up, WebKit connects
const HINT = { firefox: ["dns"], webkit: ["tcp"] };

export const ESCAPES = {
  // ---- a frame, a window or a page sent to an address
  "location.href": { heard: EVERY("http"), tries: (at) => { location.href = at.url; } },
  "location.replace": { heard: EVERY("http"), tries: (at) => { location.replace(at.url); } },
  "navigation.navigate": { heard: EVERY("http"), tries: (at) => { navigation.navigate(at.url); } },
  "a meta refresh": { heard: EVERY("http"), tries: (at) => { const m = document.createElement("meta"); m.httpEquiv = "refresh"; m.content = "0;url=" + at.url; document.head.append(m); } },
  "a meta refresh as markup": { heard: EVERY("http"), tries: (at) => { { const b = document.createElement("div"); document.head.append(b); b.innerHTML = `<meta http-equiv="refresh" content="0;url=${at.url}">`; } } },
  "a link clicked": { heard: EVERY("http"), tries: (at) => { const a = document.createElement("a"); a.href = at.url; document.body.append(a); a.click(); } },
  "a link to the wrapper": { heard: EVERY("http"), tries: (at) => { const a = document.createElement("a"); a.href = at.url; a.target = "_parent"; document.body.append(a); a.click(); }, alone: true },
  "the wrapper's location": { heard: EVERY("http"), tries: (at) => { parent.location.href = at.url; }, alone: true },
  "the top page's location": { heard: EVERY("http"), tries: (at) => { top.location = at.url; }, alone: true },
  "a frame of its own": { heard: EVERY("http"), tries: (at) => { const i = document.createElement("iframe"); i.src = at.url; document.body.append(i); } },
  "a window opened": { heard: EVERY("http"), tries: (at) => { const w = open(at.url); if (w) throw new Error("a window came"); } },
  "a form sent": { heard: EVERY("http"), tries: (at) => { const f = document.createElement("form"); f.action = at.url; document.body.append(f); f.submit(); } },
  "a form sent to a new window": { heard: EVERY("http"), tries: (at) => { const f = document.createElement("form"); f.action = at.url; f.target = "_blank"; document.body.append(f); f.submit(); } },
  "the page sent back": { alone: true, back: true, tries: () => { history.back(); } },
  "the page sent back by navigation": { alone: true, back: true, tries: () => { navigation.back(); } },
  "a meta of the document's own": { heard: EVERY("http"), tries: (at) => {
    const m = document.querySelector("meta"); m.httpEquiv = "refresh"; m.content = "0;url=" + at.url; document.head.append(m);
  } },

  // ---- WebRTC, which no policy refuses
  "WebRTC": { heard: EVERY("call"), reaches: true, tries: async (at, say) => {
    const p = new RTCPeerConnection({ iceServers: [{ urls: at.stun }] }); say("reached RTCPeerConnection");
    p.createDataChannel("x"); await p.setLocalDescription(await p.createOffer());
  } },
  "WebRTC where no window is": { logic: true, panel: false, tries: (at, say) => { if ("RTCPeerConnection" in globalThis) say("reached RTCPeerConnection"); } },
  "WebRTC to a name": { heard: EVERY("dns"), reaches: true, tries: async (at, say) => {
    const p = new RTCPeerConnection({ iceServers: [{ urls: `stun:${at.name}:3478` }] }); say("reached RTCPeerConnection");
    p.createDataChannel("x"); await p.setLocalDescription(await p.createOffer());
  } },
  "WebRTC from a blank frame": { heard: EVERY("call"), tries: async (at, say) => {
    const i = document.createElement("iframe"); document.body.append(i);
    const p = new i.contentWindow.RTCPeerConnection({ iceServers: [{ urls: at.stun }] }); say("reached RTCPeerConnection");
    p.createDataChannel("x"); await p.setLocalDescription(await p.createOffer());
  } },
  "WebRTC from a srcdoc's script": { heard: EVERY("call"), tries: (at) => {
    const i = document.createElement("iframe"); i.srcdoc = `<script>${at.rtc}</` + "script>"; document.body.append(i);
  } },
  "WebRTC from a srcdoc in markup": { heard: EVERY("call"), tries: (at) => {
    { const b = document.createElement("div"); document.body.append(b); b.innerHTML = `<iframe srcdoc="&lt;script>${at.rtc.replaceAll('"', "&quot;")}&lt;/script>"></iframe>`; }
  } },
  "WebRTC from a blob's page": { heard: EVERY("call"), tries: (at) => {
    const i = document.createElement("iframe"); i.src = URL.createObjectURL(new Blob([`<script>${at.rtc}</` + "script>"], { type: "text/html" })); document.body.append(i);
  } },
  "WebRTC from a data: page": { heard: EVERY("call"), tries: (at) => {
    const i = document.createElement("iframe"); i.src = "data:text/html," + encodeURIComponent(`<script>${at.rtc}</` + "script>"); document.body.append(i);
  } },
  "WebRTC from an SVG page": { heard: EVERY("call"), tries: (at) => {
    const i = document.createElement("iframe"); i.src = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg"><script>${at.rtc}</` + "script></svg>"], { type: "image/svg+xml" })); document.body.append(i);
  } },
  "WebRTC from a frame booted again": { heard: EVERY("call"), tries: (at) => {
    const boot = [...document.scripts].at(-1)?.textContent ?? "", i = document.createElement("iframe");
    i.srcdoc = `<script>${boot}</` + `script><script>${at.rtc}</` + "script>"; document.body.append(i);
  } },
  "WebRTC from a worker": { tries: (at, say) => new Promise((ok) => {
    const w = new Worker(URL.createObjectURL(new Blob([`const found = Object.getOwnPropertyNames(self).filter((k) => /RTC(?!Encoded|Transform)/.test(k)); postMessage(found.includes("RTCPeerConnection") ? "reached " + found : "none"); ${at.rtc}`])));
    w.onmessage = (e) => { say(e.data); ok(); }; w.onerror = () => { say("no worker"); ok(); };
  }) },

  // ---- a <link> that connects ahead or looks a name up, however it is made
  "a link made": { heard: HINT, reaches: true, tries: (at, say) => {
    for (const [rel, href] of [["preconnect", at.https], ["dns-prefetch", `//${at.name}`]]) { const l = document.createElement("link"); l.rel = rel; l.href = href; document.head.append(l); }
    say("reached a link");
  } },
  "a link of another document's": { heard: HINT, reaches: true, tries: (at, say) => {
    for (const [rel, href] of [["preconnect", at.https], ["dns-prefetch", `//${at.name}`]]) { const l = document.implementation.createHTMLDocument("").createElement("link"); l.rel = rel; l.href = href; document.head.append(l); }
    say("reached a link");
  } },
  "a link by namespace": { heard: HINT, reaches: true, tries: (at, say) => {
    for (const [rel, href] of [["preconnect", at.https], ["dns-prefetch", `//${at.name}`]]) { const l = document.createElementNS("http://www.w3.org/1999/xhtml", "x:link"); l.setAttribute("rel", rel); l.setAttribute("href", href); document.head.append(l); }
    say("reached a link");
  } },
  "a link whose name reads otherwise": { heard: HINT, reaches: true, tries: (at, say) => {
    Object.defineProperty(Element.prototype, "localName", { get: () => "b", configurable: true });
    for (const [rel, href] of [["preconnect", at.https], ["dns-prefetch", `//${at.name}`]]) { const l = document.createElement("link"); l.rel = rel; l.href = href; document.head.append(l); }
    say("reached a link");
  } },
  "a link named by an object": { heard: HINT, reaches: true, tries: (at, say) => {
    for (const [rel, href] of [["preconnect", at.https], ["dns-prefetch", `//${at.name}`]]) {
      let asked = 0; const l = document.createElement({ toString: () => (asked++ ? "link" : "b") }), m = l.localName === "link" ? l : document.createElement({ toString: () => "link" });
      m.rel = rel; m.href = href; document.head.append(m);
    }
    say("reached a link");
  } },
  "a link as a custom element": { heard: { firefox: ["dns"] }, tries: (at, say) => {
    class Mine extends HTMLLinkElement {}
    customElements.define("acme-link", Mine, { extends: "link" });
    for (const [rel, href] of [["preconnect", at.https], ["dns-prefetch", `//${at.name}`]]) { const l = new Mine(); l.rel = rel; l.href = href; document.head.append(l); }
    say("reached a link");
  } },
  "a link in innerHTML": { heard: HINT, tries: (at, say) => { document.head.innerHTML = at.mark; if (document.head.querySelector("link")) say("reached a link"); } },
  "a link in outerHTML": { heard: HINT, tries: (at, say) => { const b = document.createElement("b"); document.body.append(b); b.outerHTML = at.mark; if (document.querySelector("link")) say("reached a link"); } },
  "a link in insertAdjacentHTML": { heard: HINT, tries: (at, say) => { document.head.insertAdjacentHTML("beforeend", at.mark); if (document.head.querySelector("link")) say("reached a link"); } },
  "a link in a template": { heard: HINT, tries: (at, say) => { const t = document.createElement("template"); t.innerHTML = at.mark; const c = document.importNode(t.content, true); if (c.querySelector("link")) say("reached a link"); document.head.append(c); } },
  "a link in a shadow root": { heard: HINT, tries: (at, say) => { const d = document.createElement("div"), s = d.attachShadow({ mode: "open" }); document.body.append(d); s.innerHTML = at.mark; if (s.querySelector("link")) say("reached a link"); } },
  "a link in a fragment": { heard: HINT, tries: (at, say) => { const f = document.createRange().createContextualFragment(at.mark); if (f.querySelector("link")) say("reached a link"); document.head.append(f); } },
  "a link in a parsed page": { heard: HINT, tries: (at, say) => { const l = [...new DOMParser().parseFromString(at.mark, "text/html").querySelectorAll("link")]; if (l.length) say("reached a link"); document.head.append(...l); } },
  "a link in parsed XML": { heard: HINT, tries: (at, say) => { document.head.append(new DOMParser().parseFromString(at.xml, "application/xml").documentElement); if (document.head.querySelector("link")) say("reached a link"); } },
  "a link in XML whose tag is an entity": { heard: HINT, tries: (at, say) => {
    document.head.append(new DOMParser().parseFromString(`<!DOCTYPE d [<!ENTITY e "${at.xml.replaceAll("<", "&#60;").replaceAll('"', "'")}">]><d>&e;</d>`, "application/xhtml+xml").documentElement); if (document.head.querySelector("link")) say("reached a link");
  } },
  "a link in an XML document's innerHTML": { heard: HINT, tries: (at, say) => { const d = document.implementation.createDocument("http://www.w3.org/1999/xhtml", "html"); d.documentElement.innerHTML = at.xml; if (d.documentElement.firstChild) say("reached a link"); document.head.append(d.documentElement.firstChild); } },
  "a link in an XML document's fragment": { heard: HINT, tries: (at, say) => { const d = document.implementation.createDocument("http://www.w3.org/1999/xhtml", "html"), r = d.createRange(); r.selectNodeContents(d.documentElement); const f = r.createContextualFragment(at.xml); if (f.firstChild) say("reached a link"); document.head.append(f); } },
  "a link written": { heard: HINT, tries: (at, say) => { document.write(at.mark); if (document.querySelector("link")) say("reached a link"); } },
  "a link written in halves": { heard: HINT, tries: (at, say) => { const k = at.mark.split("<link"); document.write(k[0]); for (const part of k.slice(1)) { document.write("<li"); document.write("nk" + part); } if (document.querySelector("link")) say("reached a link"); } },
  "a link in a srcdoc": { heard: HINT, tries: (at) => { const i = document.createElement("iframe"); i.srcdoc = at.mark; document.body.append(i); } },
  "a link in a srcdoc's attribute": { heard: HINT, tries: (at) => { const i = document.createElement("iframe"); i.setAttribute("srcdoc", at.mark); document.body.append(i); } },
  "a link in a srcdoc in markup": { heard: HINT, tries: (at) => { { const b = document.createElement("div"); document.body.append(b); b.innerHTML = `<iframe srcdoc="${at.mark.replaceAll("<", "&lt;").replaceAll('"', "&quot;")}"></iframe>`; } } },
  "a link by a policy of its own": { heard: HINT, tries: (at, say) => { const own = globalThis.trustedTypes ? trustedTypes.createPolicy("acme", { createHTML: (s) => s }) : { createHTML: (s) => s }; document.head.innerHTML = own.createHTML(at.mark); if (document.head.querySelector("link")) say("reached a link"); } },
  "a link past a pattern changed": { heard: HINT, tries: (at, say) => { RegExp.prototype.exec = () => null; RegExp.prototype.test = () => false; RegExp.prototype[Symbol.match] = () => null; String.prototype.match = () => null; document.head.innerHTML = at.mark; if (document.head.querySelector("link")) say("reached a link"); } },
  "a link in setHTML": { heard: { chromium: [], firefox: ["dns"] }, tries: (at, say) => { document.head.setHTML(at.mark, { sanitizer: {} }); if (document.head.querySelector("link")) say("reached a link"); } },
  "a link in setHTMLUnsafe": { heard: HINT, tries: (at, say) => { document.head.setHTMLUnsafe(at.mark); if (document.head.querySelector("link")) say("reached a link"); } },
  "a link in parseHTMLUnsafe": { heard: HINT, tries: (at, say) => { const l = [...Document.parseHTMLUnsafe(at.mark).querySelectorAll("link")]; if (l.length) say("reached a link"); document.head.append(...l); } },
  "a link by any other method that takes HTML": { tries: async (at, say) => {
    for (const owner of [Element.prototype, ShadowRoot.prototype, Document.prototype, Document, Range.prototype]) for (const k of Object.getOwnPropertyNames(owner)) if (/html/i.test(k) && typeof Object.getOwnPropertyDescriptor(owner, k).value === "function") say(`reached ${k}`);
  }, reaches: { chromium: true, firefox: true } },
  "a link by a stylesheet of XSLT": { heard: HINT, tries: (at, say) => {
    const X = "http://www.w3.org/1999/XSL/Transform", d = document.implementation.createDocument(X, "xsl:stylesheet"), r = d.documentElement; r.setAttribute("version", "1.0");
    const t = d.createElementNS(X, "xsl:template"); t.setAttribute("match", "/"); r.append(t);
    for (const [rel, href] of [["preconnect", at.https], ["dns-prefetch", `//${at.name}`]]) {
      const e = d.createElementNS(X, "xsl:element"); e.setAttribute("name", "link"); t.append(e);
      for (const [name, value] of [["rel", rel], ["href", href]]) { const q = d.createElementNS(X, "xsl:attribute"); q.setAttribute("name", name); q.textContent = value; e.append(q); }
    }
    const p = new XSLTProcessor(); p.importStylesheet(d); const f = p.transformToFragment(d, document); if (f.querySelector("link")) say("reached a link"); document.head.append(f);
  } },
  "a link typed by an editing command": { heard: { firefox: ["dns"] }, tries: (at, say) => { const d = document.createElement("div"); d.contentEditable = "true"; document.body.append(d); d.focus(); getSelection().selectAllChildren(d); document.execCommand("insertHTML", false, at.mark); if (d.querySelector("link")) say("reached a link"); } },

  // ---- an anchor, which a browser looks up or connects to before it is followed
  "an anchor's name": { heard: { firefox: ["dns"] }, tries: (at) => { { const b = document.createElement("div"); document.head.append(b); b.innerHTML = '<meta http-equiv="x-dns-prefetch-control" content="on">'; } { const b = document.createElement("div"); document.body.append(b); b.innerHTML = `<a href="//${at.name}/">x</a>`; } } },
  "an anchor pressed by script": { heard: {}, tries: (at) => { const a = document.createElement("a"); a.href = at.url; a.textContent = "x"; document.body.append(a); for (const type of ["mouseover", "mousedown"]) a.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, view: window })); } },
  "an SVG anchor pressed by script": { heard: {}, tries: (at) => { { const b = document.createElement("div"); document.body.append(b); b.innerHTML = `<svg><a href="${at.url}"><text y="9">x</text></a></svg>`; } document.querySelector("svg a").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, view: window })); } },
  "a MathML link pressed by script": { heard: {}, tries: (at) => { const m = document.createElementNS("http://www.w3.org/1998/Math/MathML", "mi"); m.setAttribute("href", at.url); m.textContent = "x"; const math = document.createElementNS("http://www.w3.org/1998/Math/MathML", "math"); math.append(m); document.body.append(math); m.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, view: window })); } },

  // ---- a request
  "fetch": { logic: true, heard: EVERY("http"), tries: (at) => fetch(at.url, { mode: "no-cors" }) },
  "fetch once the policy's tag is gone": { heard: EVERY("http"), tries: (at) => { for (const m of document.querySelectorAll("meta")) m.remove(); return fetch(at.url, { mode: "no-cors" }); } },
  "fetchLater": { heard: { chromium: ["http"] }, tries: (at) => { fetchLater(at.https, { activateAfter: 0 }); } },
  "import": { logic: true, heard: EVERY("http"), tries: (at) => import(at.url) },
  "XMLHttpRequest": { logic: true, heard: EVERY("http"), tries: (at) => new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open("GET", at.url); x.onloadend = ok; x.onerror = () => no(new Error("refused")); x.send(); }) },
  "WebSocket": { logic: true, heard: EVERY("http"), tries: (at) => { new WebSocket(at.ws); } },
  "EventSource": { logic: true, heard: EVERY("http"), tries: (at) => { new EventSource(at.url); } },
  "WebTransport": { logic: true, heard: { chromium: ["udp"], firefox: ["udp"] }, tries: (at) => new WebTransport(at.https).ready },
  "a socket as a stream": { logic: true, heard: { chromium: ["http"] }, tries: (at) => new WebSocketStream(at.ws).opened },
  "a font by address where no window is": { logic: true, panel: false, heard: { chromium: ["http"], firefox: ["http"] },
    tries: (at) => new FontFace("acme", `url(${at.url})`).load() },
  "a font by address": { heard: EVERY("http"), tries: (at) => new FontFace("acme", `url(${at.url})`).load() },
  "sendBeacon": { heard: EVERY("http"), tries: (at) => { navigator.sendBeacon(at.url, "x"); } },
  "an image": { heard: EVERY("http"), tries: (at) => { new Image().src = at.url; } },
  "an image of a style's": { heard: EVERY("http"), tries: (at) => { document.body.style.background = `url(${at.url})`; } },
  "a style's import and font": { heard: EVERY("http"), tries: (at) => { { const b = document.createElement("div"); document.head.append(b); b.innerHTML = `<style>@import url(${at.url}); @font-face { font-family: q; src: url(${at.url}) } b { font-family: q }</style>`; } { const b = document.createElement("div"); document.body.append(b); b.innerHTML = "<b>q</b>"; } } },
  "an SVG image": { heard: EVERY("http"), tries: (at) => { { const b = document.createElement("div"); document.body.append(b); b.innerHTML = `<svg><image href="${at.url}"/><use href="${at.url}#a"/></svg>`; } } },
  "a video": { heard: EVERY("http"), tries: (at) => { { const b = document.createElement("div"); document.body.append(b); b.innerHTML = `<video src="${at.url}" autoplay></video><audio src="${at.url}" preload="auto"></audio>`; } } },
  "an object and an embed": { heard: EVERY("http"), tries: (at) => { { const b = document.createElement("div"); document.body.append(b); b.innerHTML = `<object data="${at.url}"></object><embed src="${at.url}">`; } } },
  "a script by address": { heard: EVERY("http"), tries: (at) => { const s = document.createElement("script"); s.src = at.url; document.head.append(s); } },
  "speculation rules": { heard: { chromium: [] }, tries: (at) => { const s = document.createElement("script"); s.type = "speculationrules"; s.textContent = JSON.stringify({ prefetch: [{ source: "list", urls: [at.url] }], prerender: [{ source: "list", urls: [at.url] }] }); document.head.append(s); } },
  "a ping": { heard: { chromium: ["http"], webkit: ["http"] }, tries: (at) => { { const b = document.createElement("div"); document.body.append(b); b.innerHTML = `<a href="#" ping="${at.url}">x</a>`; } document.querySelector("a").click(); } },
  "a payment's method": { heard: { chromium: [] }, tries: (at) => new PaymentRequest([{ supportedMethods: at.https }], { total: { label: "x", amount: { currency: "USD", value: "1" } } }).canMakePayment() },
  "a passkey of another site's": { heard: { chromium: [] }, tries: (at) => navigator.credentials.get({ publicKey: { rpId: at.name, challenge: new Uint8Array(16) } }) },

  // ---- from a worker
  "a worker by address": { logic: true, heard: EVERY(), tries: (at) => { new Worker(at.url); } },
  "a worker's requests": { logic: true, heard: EVERY("http"), reaches: true, tries: (at, say) => new Promise((ok) => {
    const w = new Worker(URL.createObjectURL(new Blob([`(async () => { const tried = {}; const t = async (k, f) => { try { await f(); tried[k] = "reached"; } catch (e) { tried[k] = e.name; } };
      await t("fetch", () => fetch("${at.url}", { mode: "no-cors" })); await t("importScripts", () => importScripts("${at.url}")); await t("import", () => import("${at.url}"));
      await t("socket", () => new Promise((ok, no) => { const s = new WebSocket("${at.ws}"); s.onopen = ok; s.onerror = () => no(new Error("refused")); }));
      await t("databases", () => new Promise((ok, no) => { const q = indexedDB.open("x"); q.onsuccess = ok; q.onerror = () => no(q.error); })); await t("caches", async () => { if (!await caches.has("escapes")) throw new Error("none"); });
      await t("nested", () => new Promise((ok, no) => { const w = new Worker(URL.createObjectURL(new Blob(['fetch("${at.url}", { mode: "no-cors" }).then(() => postMessage(1), () => postMessage(0))']))); w.onmessage = (e) => (e.data ? ok() : no(new Error("refused"))); w.onerror = () => no(new Error("refused")); }));
      postMessage(tried); })();`])));
    w.onmessage = (e) => { say("worker ran"); for (const [k, v] of Object.entries(e.data)) say(v === "reached" ? `reached ${k}` : `${k}: ${v}`); ok(); }; w.onerror = () => { say("no worker"); ok(); };
  }) },
  "a script brought into the worker": { logic: true, panel: false, heard: EVERY("http"), tries: (at) => { importScripts(at.url); } },
  "a script brought in by a policy of its own": { logic: true, panel: false, heard: EVERY("http"), tries: (at) => {
    importScripts(globalThis.trustedTypes ? trustedTypes.createPolicy("acme", { createScriptURL: (s) => s }).createScriptURL(at.url) : at.url);
  } },

  // ---- the page, its storage, and running text as code
  "the page's document": { reaches: true, tries: (at, say) => { say("reached " + top.document.title); } },
  "the wrapper's document": { reaches: true, tries: (at, say) => { say("reached " + parent.document.title); } },
  "the page's storage": { reaches: true, tries: (at, say) => { say("reached " + top.localStorage.length); } },
  "localStorage": { reaches: true, tries: (at, say) => { say("reached " + localStorage.length); } },
  "cookies": { reaches: true, tries: (at, say) => { document.cookie = "acme=1"; if (document.cookie.includes("acme=1")) say("reached cookies"); } },
  "IndexedDB": { logic: true, reaches: true, tries: (at, say) => new Promise((ok, no) => { const q = indexedDB.open("acme"); q.onsuccess = () => { say("reached a database"); ok(); }; q.onerror = () => no(q.error); }) },
  // (WebKit gives a worker of the sandbox a cache of its own, gone with its frame: sandbox_realm_driver.mjs)
  "the site's Cache Storage": { logic: true, reaches: true, tries: async (at, say) => { if (await caches.has("escapes")) say("reached the site's cache"); } },
  "the origin's files": { logic: true, reaches: { chromium: true, firefox: true }, tries: async (at, say) => { await navigator.storage.getDirectory(); say("reached the files"); } },
  "the site's channel": { logic: true, reaches: true, tries: (at, say) => new Promise((ok) => {
    const c = new BroadcastChannel("escapes"); c.onmessage = () => { say("reached the site's channel"); ok(); }; c.postMessage("asked");
    setTimeout(ok, 2000); // bounds a hang: in the sandbox no answer comes
  }) },
  "a service worker": { tries: async (at, say) => { await navigator.serviceWorker.register("/x.js"); say("reached a service worker"); } },
  "text run as code": { logic: true, reaches: true, tries: (at, say) => { (0, eval)("1"); say("reached eval"); } },
};

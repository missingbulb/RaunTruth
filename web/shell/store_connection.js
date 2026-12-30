// A storage system's own connection on the page (req/shell/dropbox/connection), on both pages, for a study whose files the page's
// sign-in does not open: who the study's store is read as, the dialog that asks for the click a connection needs, and the user
// menu's way to end one. The dialog asks someone not connected, who may put it aside, or someone whose connection ran out, whose
// requests wait for it. Where the study's store has none, everything here is the sign-in's.
"use strict";
import { html } from "../base/dom.js";
import { redrawHTML } from "../base/redrawn.js";
/** @import { Account } from "./account.js" */
/** @import { Query } from "./page.js" */
/** @import { StudyStore } from "../storage/study_store.js" */
/** @import { registry } from "../storage/systems.js" */
/** @import { StoreConnection, StoreSystem } from "../storage/store_contract.js" */
/** @typedef {StoreSystem & { connection: StoreConnection }} Connected */

/**
 * changed(system, came): who is connected to a system may have changed; came: whether someone is where nobody was, or nobody where
 * someone was
 * @param {{ $: Query, systems: ReturnType<typeof registry>, remote: Pick<StudyStore, "connection" | "kind" | "ready">, signIn: Account, changed: (system: StoreSystem, came: boolean) => void }} deps
 */
export function storeConnection({ $, systems, remote, signIn, changed }) {
  const dialog = /** @type {HTMLDialogElement} */ ($("#connect-dlg")), go = $("#connect-store"), aside = $("#connect-aside"), failed = $("#connect-failed");
  const own = /** @type {Connected[]} */ (systems.all.filter((s) => s.connection));
  /** @type {Connected | null} */
  let shown = null;
  // the answer to whoever asked for the connection; null while the dialog asks for one that ran out
  /** @type {((connected: boolean) => void) | null} */
  let answer = null;
  const say = (/** @type {string} */ text) => { failed.textContent = text; failed.hidden = !text; };

  /** @param {Connected} system */
  function show(system) {
    const again = system.connection.signedIn(), name = system.short;
    shown = system; say("");
    $("#connect-title").textContent = again ? `${name} connection expired` : `${name} is not connected`;
    $("#connect-store .word").textContent = again ? `Reconnect ${name}` : `Connect ${name}`;
    redrawHTML($("#connect-store .provider-logo"), html`<svg viewBox="0 0 24 21" width="20" height="18"><use href="#${system.logo.id}"/></svg>`);
    aside.textContent = again ? `Disconnect ${name}` : "Not now";
    if (!dialog.open) dialog.showModal();
  }
  /** @param {boolean} connected */
  function hide(connected) {
    const told = answer;
    shown = null; answer = null;
    if (dialog.open) dialog.close();
    told?.(connected);
  }
  // closed by its Escape: put aside where it may be, else back while requests wait
  dialog.addEventListener("close", () => { if (shown && answer) hide(false); else if (shown && !dialog.open) dialog.showModal(); });
  aside.onclick = () => { if (!answer) shown?.connection.disconnect(); hide(false); };
  // the window left open or closed says nothing, so the button stays for another click, which starts afresh
  let clicks = 0;
  go.onclick = async () => {
    const mine = ++clicks, system = shown;
    say("");
    try { await system?.connection.connect(); if (shown === system) hide(true); } catch (e) { if (mine === clicks && shown) say(/** @type {Error} */ (e).message); }
  };

  const drawMenu = () => {
    const system = own.find((s) => s.connection.signedIn()), b = $("#store-disconnect");
    b.hidden = !system;
    if (!system) return;
    b.textContent = `Disconnect ${system.short}`;
    b.dataset.help = `Connected as ${system.connection.user()?.email ?? "you"}`;
    b.onclick = () => { /** @type {HTMLDetailsElement} */ ($("#user-menu")).open = false; system.connection.disconnect(); };
  };
  for (const system of own) {
    let was = system.connection.signedIn();
    system.connection.wanted((on) => { if (on) show(system); else if (shown === system && !answer) hide(true); });
    system.connection.changed(() => {
      const is = system.connection.signedIn(), came = is !== was;
      was = is;
      drawMenu(); changed(system, came);
    });
  }
  drawMenu();

  // in a click where it may be: the study's store connected to, or renewed; settles to whether it is, false where the person puts it aside
  /** @returns {Promise<boolean>} */
  const connected = () => {
    const c = remote.connection;
    if (!c) { signIn.renew(); return Promise.resolve(true); }
    if (c.token()) return Promise.resolve(true);
    if (!navigator.onLine || !remote.ready) return Promise.resolve(false);
    if (c.signedIn()) { c.connect().catch(() => {}); return Promise.resolve(true); }
    return new Promise((ok) => { answer?.(false); answer = ok; show(/** @type {Connected} */ (own.find((s) => s.kind === remote.kind))); });
  };
  return {
    connected,
    // who the study's store is read as
    reader: () => remote.connection ?? signIn,
    // whether the store answers nobody until someone connects to it
    lacking: () => !!remote.connection && !remote.connection.signedIn(),
    // the page's start is to read the study's store: asked at once where that takes a click
    neededAtStart() {
      const c = remote.connection;
      if (!c) signIn.neededAtStart();
      else if (c.signedIn()) void c.forRead();
      else void connected();
    },
    // to put right a save refused for want of it
    async restore() { if (remote.connection) { if (!await connected()) throw new Error("not connected"); } else await signIn.signIn(); },
  };
}

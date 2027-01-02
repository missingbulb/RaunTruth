// Who is signed in (req/shell/account/sign-in), from the avatar's menu, with no server of the site's own: one person at a time, by an account at one
// of the companies the page offers (identity/list.js), whose window gives this page a token. It is who the user is, and nothing
// of where a study's files are; each storage system is handed the sign-in where its files are that company's to open, and
// nobody where they are not (of). The settings that follow the user are read and written in their own storage, whichever store
// a study uses, by the rules of settings_files.js.
"use strict";
import { CONNECTION } from "../base/connection.js";
import { APART, QUIET } from "../base/follows.js";
import { fetchOnline } from "../storage/fetch_online.js";
import { override } from "../formats/save_policy.js";
import { keyboardAfterReload } from "../base/focus_return.js";
import { settle as afterQuiet } from "../base/pacing.js";
import { work } from "../base/pending.js";
import { redraw } from "../base/redrawn.js";
import { signInAgain } from "./sign_in_again.js";
import { settingsFiles, keyOf } from "./settings_files.js";
/** @import { GuideDialog } from "./guide.js" */
/** @import { Identity, Renews, Send, SettingsFile, User } from "./identity/identity.js" */
/** @import { Person } from "./settings_files.js" */
/** @import { StoreKind } from "../base/log_codes.js" */
/** @import { Override } from "../formats/save_policy.js" */

// who is signed in on this device, kept under their company's key: what the page knows of them, the token, until (ms) and
// scopes (what it may do, as the company listed it), renews what has another with no window, fileId their settings file's, changed the keys whose settings this device changed since
// that file last had them, noted those of them the page wrote by itself, learned {name: what the page last learned from the store for this
// user under it}
/** @typedef {{ user: User, token: string | null, until: number, scopes: string, asked?: string, renews?: Renews | null, fileId?: string | null, changed?: string[], noted?: string[], learned?: Record<string, unknown> }} SignedIn */
/** @typedef {ReturnType<typeof account>} Account */
// what a store, and what the page does in it, holds of the sign-in: nobody where the store is not theirs
/** @typedef {ReturnType<Account["of"]>} StoreUser */

// a token this close to running out is renewed rather than used
const MARGIN_MS = 60 * 1000;
// a token this close to running out is renewed by a click that reads the store, while still used (req/shell/drive/renewal)
const EARLY_MS = 10 * 60 * 1000;
const SAVE_AFTER_MS = 400;
// what a page from before kept of a person's Dropbox beside who they were
const BEFORE = "rauntruth-dropbox-connection";

// with: the companies a person may sign in with; keys: the browser keys whose settings follow the user; applied(): runs once other
// settings have replaced those on the page; changed(): runs whenever who is signed in may have changed; guide: the guide to a company's windows
// (guide.js); watched(server, sending): told as each call in the user's name begins, it returns what ends it, with the error it failed
// with if it did; owed(what): told as a save of the settings is first asked for, it returns what ends it once the file has them or the save is
// given up; waits(server, what): told as work in the background begins to wait for the user to sign back in, it returns what ends the
// wait; whose(who, people): asks the person which of the people with settings here they are, null for none; tells(kind, v, server): told
// each request for the settings file, for the log
/**
 * @param {{ with: readonly Identity[], keys: string[], menu: HTMLDetailsElement, applied: () => void, changed?: () => void, renewed?: () => void, guide: GuideDialog, watched?: (server: string, sending: boolean) => (err?: unknown) => void, owed?: (what: string) => () => void, waits?: (server: string, what: string) => () => void, whose: (who: User & { company: string }, people: Person[]) => Promise<string | null>, tells: (kind: StoreKind, v: string, server: string) => void }} deps
 */
export function account({ with: all, keys, menu, applied, changed = () => {}, renewed = () => {}, guide, watched = () => () => {}, owed = () => () => {}, waits = () => () => {}, whose, tells }) {
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (menu.querySelector(s));
  const offered = all.filter((c) => c.offered);
  // who is signed in, and with which company; the company last one where nobody is
  let me = /** @type {SignedIn | null} */ (null), at = offered[0] ?? all[0];
  const read = () => {
    me = null;
    for (const c of offered) {
      try { const r = /** @type {SignedIn | null} */ (JSON.parse(localStorage.getItem(c.key) ?? "null")); if (r?.user) { me = r; at = c; return; } } catch { /* nothing kept that can be read */ }
    }
  };
  read();
  try { localStorage.removeItem(BEFORE); } catch { /* no storage */ }
  const keep = () => {
    try { for (const c of all) if (me && c === at) localStorage.setItem(c.key, JSON.stringify(me)); else localStorage.removeItem(c.key); } catch { /* private mode: this page only */ }
  };
  const files = settingsFiles({ keys, apart: APART, quiet: QUIET, storage: globalThis.localStorage });
  /** @param {SignedIn} who */
  const named = (who) => ({ kind: at.kind, id: who.user.id ?? null, email: who.user.email });
  const mine = () => (me ? named(me) : null);
  files.start(mine());
  // a save waits for a quiet spell, and is the page's work from the change that asked for it until it is in the file
  /** @type {(() => void) | null} */
  let settled = null;
  const paid = () => { const end = settled; settled = null; end?.(); };
  // the settings file is read and written one call at a time: a save begun while a sync reads it would send what this
  // device held before the file's settings came, over them
  let line = Promise.resolve();
  /** @param {() => Promise<void>} fn */
  const inTurn = (fn) => { const run = line.then(() => (me ? fn() : undefined)); line = run.catch(() => {}); return run; };
  // a save or a sync the user's signing out cut short leaves the settings on the device, and is no failure
  /** @param {string} what @returns {(e: Error) => void} */
  const failed = (what) => { const place = at.settings.place, who = me; return (e) => { if (me && me.user === who?.user) console.warn(`settings not ${what} ${place}:`, e.message); }; };
  // a sync that came first may have saved every change already
  const later = afterQuiet(SAVE_AFTER_MS, () => { const end = settled; settled = null; inTurn(async () => { if (me?.changed?.length) await save(); }).catch(failed("saved to")).finally(() => end?.()); });
  const saving = Object.assign(() => { settled ||= owed("your settings to save"); later(); }, { cancel() { later.cancel(); paid(); } });
  // renewal: the token the company's window is being asked for, null where it gave none
  /** @type {Promise<string | null> | null} */
  let renewal = null;
  // what went wrong the last time a token was asked for and none came, as the user is told it
  let /** @type {Error | ""} */ failure = "";
  const live = () => !!(me && me.token && Date.now() < me.until - MARGIN_MS);
  // whoever the page now shows the settings of; the page draws them again only where one differs
  const wear = () => { if (files.wear(mine())) applied(); };

  // the token was refused, or with none named the one held: forgotten, to be renewed on the next click. A refusal of an earlier
  // token says nothing of the one given since
  /** @param {string} [token] */
  const refused = (token) => { if (me && (token === undefined || me.token === token)) { me.token = null; keep(); } };

  // one request to a company with a token of the user's
  /** @param {Identity} c @param {string} token @param {Parameters<Send>} ask */
  async function sent(c, token, [url, init = {}, { writes = !!init.method && init.method !== "GET" } = {}]) {
    const end = watched(c.settings.server, writes);
    try {
      const r = await fetchOnline(url, { ...init, headers: { ...init.headers, authorization: "Bearer " + token } });
      end();
      return r;
    } catch (e) { end(e); throw e; }
  }
  /** @param {Identity} c @param {Response} r */
  async function fine(c, r) {
    if (r.status === 401) throw new Error(`${c.name} refused the token`);
    if (!r.ok) { const status = await c.status(r); throw Object.assign(new Error(`${c.name} answered ${status}`), { status }); }
    return r;
  }
  // a call in the user's name: with the token run out, or refused, it waits for the user to sign back in, and a refused call goes
  // once more (req/shell/drive/outcomes)
  /** @type {Send} */
  async function send(...ask) {
    const c = at, who = me?.user;
    const token = async () => {
      const t = live() ? /** @type {SignedIn} */ (me).token : me ? await wait(false, c.settings.waiting) : null;
      if (!t || me?.user !== who) throw new Error(`Signed out of ${c.name}`);
      return t;
    };
    let used = await token(), r = await sent(c, used, ask);
    if (r.status === 401) { refused(used); used = await token(); r = await sent(c, used, ask); }
    if (r.status === 401) refused(used);
    return fine(c, r);
  }
  /** @type {Map<Identity, SettingsFile>} */
  const kept = new Map(all.map((c) => [c, c.file({ send, tells: (kind, v) => tells(kind, v, c.settings.server) })]));
  const file = () => /** @type {SettingsFile} */ (kept.get(at));
  /** @returns {Promise<string | null>} */
  async function fileId() {
    if (me?.fileId) return me.fileId;
    const who = me, id = await file().find();
    if (me && me === who) me.fileId = id;
    return id;
  }
  // the user's file, looked up and, where there is none, made holding body: one lookup at a time, which a save begun
  // meanwhile waits on rather than making a file of its own; made says whether body went into a new file
  /** @type {{ who: SignedIn | null, answer: Promise<{ id: string, made: boolean }> } | null} */
  let finding = null;
  /**
   * @param {string} body
   * @param {boolean} none known just now to be none
   * @returns {Promise<{ id: string, made: boolean }>}
   */
  function fileFor(body, none) {
    const who = me;
    if (finding?.who === who) return finding.answer.then(({ id }) => ({ id, made: false }));
    const answer = (async () => {
      const found = none ? null : await fileId();
      if (found) return { id: found, made: false };
      const id = await file().make(body);
      if (me && me === who) me.fileId = id;
      return { id, made: true };
    })();
    finding = { who, answer };
    answer.finally(() => { if (finding?.answer === answer) finding = null; }).catch(() => {});
    return answer;
  }
  // the file deleted in their storage since its id was kept: the id forgotten, for the file to be looked up again, or made
  /**
   * @param {unknown} e
   * @param {SignedIn | null} who
   * @param {string} id
   */
  function gone(e, who, id) {
    if (/** @type {{ status?: number } | undefined} */ (e)?.status !== 404 || !me || me !== who || me.fileId !== id) return false;
    me.fileId = null; keep();
    return true;
  }
  /** @param {string} id @param {string} body @param {{ onEdited: Override }} _policy */
  const replaced = (id, body, _policy) => file().replace(id, body);
  // what is answered for a user who has since signed out, or been replaced, is theirs no more: nothing of it is kept
  /** @returns {Promise<void>} */
  async function save(again = true, none = false) {
    const who = me;
    if (!who) return;
    const was = files.worn(), body = files.body(named(who));
    const { id, made } = who.fileId ? { id: who.fileId, made: false } : await fileFor(body, none);
    if (!made) {
      try { await replaced(id, body, { onEdited: override("the same person's own settings, on another device of theirs") }); }
      catch (e) { if (again && gone(e, who, id)) return save(false); throw e; }
    }
    if (me !== who) return;
    // a setting changed again while this was on its way is still this device's to save
    const now = files.worn();
    for (const list of /** @type {const} */ (["changed", "noted"])) who[list] = (who[list] || []).filter((k) => now[k] !== was[k]);
    keep();
  }
  // the user's file met (settings_files.js), the person asked where only they can say whose settings are theirs, and what it lacks written
  /** @returns {Promise<void>} */
  async function sync(again = true) {
    const who = me;
    if (!who) return;
    const id = await fileId();
    let doc = null;
    if (id) try { doc = await file().read(id); } catch (e) { if (again && gone(e, who, id)) return sync(false); throw e; }
    if (me !== who) return;
    const { ask, writes } = files.met(named(who), doc, { changed: who.changed, noted: who.noted });
    if (ask) {
      const answer = await work.asking(whose({ ...who.user, company: at.name }, ask));
      if (me !== who) return;
      files.join(named(who), answer);
    }
    wear();
    if (ask || writes) return save(true, !id);
    keep();
  }
  // whether their file was met since the page opened
  let synced = false;
  const syncing = () => { synced = true; return work.during(inTurn(() => sync()).catch(failed("synced with")), "settings synced"); };

  // the avatar shown while no one with a picture is signed in, kept aside while a picture stands in its place
  /** @type {Element | null} */
  let anonymous = null;
  const show = () => {
    const user = me?.user;
    $("#who-name").textContent = user ? user.name : "You";
    $("#who-where").textContent = user ? user.email : "On this device, not signed in";
    $("#sign-in").hidden = !offered.length;
    $("#sign-in .word").textContent = user ? "Switch Account…" : "Sign In…";
    $("#sign-out").hidden = !user;
    const summary = /** @type {HTMLElement} */ (menu.querySelector("summary")), was = /** @type {Element} */ (summary.querySelector(".avatar"));
    const pic = user && user.picture;
    if (pic && was.tagName !== "IMG") {
      anonymous = was;
      was.replaceWith(Object.assign(document.createElement("img"), { className: "avatar", src: pic, alt: "", width: 32, height: 32, referrerPolicy: "no-referrer" }));
    } else if (!pic && was.tagName === "IMG" && anonymous) {
      was.replaceWith(anonymous);
    }
    redraw($("#who-avatar"), /** @type {Element} */ (summary.querySelector(".avatar")).cloneNode(true));
    summary.dataset.help = summary.ariaLabel = user ? `${user.name}, signed in` : "You, on this device";
    changed();
  };


  // whether the company's window is being opened right now: Firefox lets what waits go on within window.open, so a read
  // may ask for a token in the middle of another's asking
  let opening = false;
  // in the user's click: the company's window asked for a token, and what follows once it gave one. A first one says who they are, and
  // takes the place of whoever was signed in; nobody is signed out by a window that gives none
  /** @param {Identity} c @param {{ first?: boolean, anew?: boolean, another?: boolean }} how @returns {Promise<string>} */
  async function asked(c, { first = false, anew = false, another = false }) {
    const before = me;
    opening = true;
    let /** @type {ReturnType<Identity["ask"]>} */ answer;
    try { answer = c.ask({ first, anew, another, email: before?.user.email }); } finally { opening = false; }
    const { user: told, ...got } = await answer;
    if (!first && told && told.id !== before?.user.id) throw new Error(`That is another account, ${told.email}. Sign in as ${before?.user.email}, or use Switch Account.`);
    if (first) {
      const user = told ?? await work.during(c.who(async (...ask) => fine(c, await sent(c, got.token, ask))), "the account's details")
        .catch((e) => { console.warn(`${c.name} gave no account details:`, /** @type {Error} */ (e).message); throw e; });
      saving.cancel();
      // the same account chosen again keeps what waits to be saved
      const same = !!before && c === at && (user.id ?? user.email) === (before.user.id ?? before.user.email);
      me = { ...(same ? before : {}), user, ...got }; at = c;
    } else {
      if (!me || me.user !== before?.user) throw new Error(`Signed out of ${c.name}`);
      me = { ...me, ...got };
    }
    // the settings kept here for them shown before the page says who is signed in: read again in between, it would take another's for theirs
    if (first) wear();
    keep(); show(); void syncing(); resume(got.token);
    if (!first) renewed();
    return got.token;
  }
  // another token had with no window, where the company gives one so: null where it does not, and settling to null where it will not any more
  /** @type {Promise<string | null> | null} */
  let quiet = null;
  const quietly = () => {
    const who = me, renews = who?.renews, renew = at.renew;
    if (quiet) return quiet;
    if (!who || !renews || !renew || Date.now() > renews.until - MARGIN_MS || offline() || !at.enough(who)) return null;
    return quiet = work.during(renew(renews), "the sign-in renewed").then((got) => {
      if (me?.user !== who.user) return null;
      me = { ...me, ...got };
      keep();
      return got.token;
    }, (/** @type {Error & { status?: number }} */ e) => {
      // refused, not merely unanswered: only the window helps now
      if (e.status === 400 && me?.user === who.user) { me.renews = null; keep(); }
      console.warn(`${at.name} renewed no sign-in:`, e.message);
      return null;
    }).then((token) => {
      quiet = null;
      if (token) { if (!synced || me?.changed?.length) void syncing(); resume(token); } else drawOverlay();
      return token;
    });
  };
  const offline = () => !navigator.onLine || document.documentElement.classList.contains("offline");
  // a token can be asked for only in the user's own click or key press: the company's window opens, and closes by itself
  // while it still remembers their consent; the new token syncs at once. One lacking a permission the page asks for now is renewed
  // too, and one in its last minutes. It is asked for once until the window answers, but where one closed says nothing. Offline, it is
  // not asked: the window could show only the browser's offline page
  const fresh = () => !!(me && me.token && Date.now() < me.until - EARLY_MS) && at.enough(me);
  // byWindow: by the window even where another token may be had without it
  const renew = (byWindow = false) => {
    if (opening || (renewal && !at.silent)) return true;
    if (!byWindow && !fresh() && quietly()) return true;
    if (!me || fresh() || !at.loaded() || !navigator.userActivation?.isActive || document.documentElement.classList.contains("offline")) return false;
    failure = "";
    // there to be waited on before the window is asked for
    let /** @type {(token: Promise<string | null>) => void} */ settle = () => {};
    const mine = renewal = new Promise((ok) => { settle = ok; });
    settle(asked(at, {}).catch((e) => { if (!e.cancelled) failure = e; return null; }).finally(() => { if (renewal === mine) renewal = null; }));
    return true;
  };

  // in the user's click: the signed-in user goes on as themselves, asked nothing while their token lasts; anyone else
  // first goes through the guide to the company's screens, where it has one (req/shell/account/consent-guide), its window asked in its click;
  // settles once the window has answered, failing when it gave no token, with cancelled set when the guide was closed
  /**
   * @param {string} [kind] the company, by default the one signed in with, or the first offered
   * @param {{ another?: boolean }} [how] another: where it is the one signed in with, asked for another account of its
   */
  const signIn = async (kind = at?.kind, { another = false } = {}) => {
    const c = offered.find((x) => x.kind === kind);
    if (!c) throw new Error("nobody to sign in with");
    const switching = another && !!me && at === c, first = !me || at !== c || switching;
    if (!first && live()) return;
    const guided = first ? c.guide : null;
    if (guided) { void c.ready(); await guide.open(guided); }
    try { await asked(c, { first, another: switching }); } finally { if (guided) guide.done(); }
  };
  // in the user's click: a permission left out when they signed in asked for again, through the guide to the company's screens, whose
  // boxes it shows anew; settles as signIn does
  const allow = async () => {
    void at.ready();
    if (at.guide) await guide.open(at.guide);
    try { await asked(at, { anew: true }); if (!me || !at.writes(me)) throw new Error("the box was left unticked"); } finally { if (at.guide) guide.done(); }
  };
  const signOut = () => {
    saving.cancel();
    me = null; wear(); keep(); show(); menu.open = false;
    resume(null);
  };

  // Signing back in (req/shell/account/sign-in-again): the work waiting for a token, each told it once one comes, or
  // null once the user signed out; the overlay asks for the click while any the user waits on (shows) is there, online
  /** @type {{ ok: (token: string | null) => void, shows: boolean, end: () => void }[]} */
  let waiters = [];
  const overlay = signInAgain(/** @type {HTMLDialogElement} */ (document.getElementById("sign-in-again-dlg")), {
    logo: () => at.logo, repeats: () => at.silent,
    // in the overlay's click: the window asked, as a click that reads the store asks it
    async again() {
      if (live()) { resume(/** @type {SignedIn} */ (me).token); return ""; }
      if (!at.loaded()) { await at.ready(); return at.loaded() ? `${at.name}'s sign-in is ready now: click again.` : `${at.name}'s sign-in did not load: check the connection, then click again.`; }
      if (!renew(true)) return "";
      return await renewal ? "" : failure;
    },
    logOut() { signOut(); keyboardAfterReload("#user-menu > summary"); location.reload(); },
  });
  const drawOverlay = () => { if (me && !offline() && !quiet && waiters.some((w) => w.shows)) { void at.ready(); overlay.show(); } else overlay.hide(); };
  // a wait for the user to sign back in, the page idle meanwhile: it is the user's to end
  /**
   * @param {boolean} shows
   * @param {string} [what]
   * @returns {Promise<string | null>}
   */
  const wait = (shows, what = "") => work.asking(new Promise((ok) => {
    waiters.push({ ok, shows, end: what ? waits(at.settings.server, what) : () => {} });
    void quietly();
    drawOverlay();
  }));
  /** @param {string | null} token */
  function resume(token) {
    const all = waiters;
    waiters = [];
    for (const w of all) { w.end(); w.ok(token); }
    drawOverlay();
  }
  // the token for work the user waits on: one held, or renewed in the user's click; else, signed in and online, the one given
  // once the overlay's click has asked for it; null signed out, or offline, where no window can be asked
  /** @returns {Promise<string | null>} */
  async function whenSignedIn() {
    // while the overlay asks, the window is asked for by its button alone
    if (!waiters.some((w) => w.shows)) {
      if (me && !fresh() && !at.loaded() && !offline() && navigator.userActivation?.isActive) await at.ready();
      renew();
      // a window that says nothing as it is closed is not waited for: the overlay is, whose button asks again
      if (!live() && renewal && !at.silent) await renewal;
    }
    if (live()) return /** @type {SignedIn} */ (me).token;
    if (!me || offline()) return null;
    return wait(true);
  }
  $("#sign-out").onclick = signOut;

  show();
  if (live()) void syncing();
  else if (me && !quietly()) void at.ready(); // so a click that needs a token can ask at once
  // another tab signed in or out: this one follows, so its next save cannot undo that
  addEventListener("storage", (e) => {
    if (e.key !== null && !all.some((c) => c.key === e.key)) return;
    const was = me && keyOf(named(me));
    read();
    if (!me) saving.cancel();
    show();
    // the other tab has put the page's keys to whoever it is now
    if ((me && keyOf(named(me))) !== was) applied();
    if (!me) resume(null); else if (live()) resume(me.token);
  });
  // a change made offline waits for the network, then syncs while the token lasts; with none, what asking takes
  // loads so the next click can ask for one
  addEventListener(CONNECTION, (e) => {
    drawOverlay();
    if (!e.detail.online) return;
    if (live()) void syncing();
    else if (me && !quietly()) void at.ready();
  });

  const user = () => me?.user ?? null;
  // what the page last learned from the store for this user under name, kept until they sign out; null for nothing
  /** @type {(name: string) => unknown} */
  const learned = (name) => me?.learned?.[name] ?? null;
  /**
   * @param {string} name
   * @param {unknown} value
   */
  const learn = (name, value) => { if (me) { me.learned = { ...me.learned, [name]: value }; keep(); } };
  // the page's start is to read the store: with the token run out, the user is asked at once to sign back in
  const neededAtStart = () => { if (me && !live()) void wait(true); };
  // for work in the background, what it waits on named: the token once the user signs back in, asking nothing of them; null
  // once they sign out
  /**
   * @param {string} what
   * @returns {Promise<string | null>}
   */
  const signedBackIn = (what) => (live() ? Promise.resolve(/** @type {SignedIn} */ (me).token) : me ? wait(false, what) : Promise.resolve(null));
  // the picker on the files ids, after its guide: the ids the person picked, none where either was closed
  /** @param {string[]} ids */
  async function permit(ids) {
    try { await work.asking(guide.open({ ...at.access.pickGuide, logo: at.logo })); } catch { return []; }
    try { return await work.asking(at.permit(ids, me?.token ?? "")); }
    catch (e) { console.warn(`${at.name}'s picker:`, e); return []; } finally { guide.done(); }
  }
  // the settings put to what the person said of whose they are, and their file with them
  const regrouped = () => { wear(); if (me && live()) void work.during(inTurn(() => save()).catch(failed("saved to")), "settings saved"); };

  // the sign-in as a storage system, and what the page does in it, may hold it: nobody where the company's accounts do not open its files
  /** @param {string | (() => string)} store its kind, or what says which it is now */
  function of(store) {
    const on = () => !!me && at.store === (typeof store === "string" ? store : store());
    return {
      signedIn: on,
      user: () => (on() ? user() : null), email: () => (on() ? user()?.email ?? null : null),
      // one person of one company, for what is kept as theirs
      whose: () => (on() && me ? keyOf(named(me)) : null),
      // the token while it lasts, else null; renewing it needs the user's click (renew)
      token: () => (on() && live() ? /** @type {SignedIn} */ (me).token : null),
      // for a read of the store: in the user's click, a token run out or soon to is renewed (req/shell/drive/renewal); with none behind
      // it, a token run out waits for the user to sign back in (req/shell/account/sign-in-again); null signed out, or offline
      forRead: async () => (on() ? whenSignedIn() : null),
      /** @param {string} what */
      signedBackIn: (what) => (on() ? signedBackIn(what) : Promise.resolve(null)),
      neededAtStart() { if (on()) neededAtStart(); },
      /** @param {string} [token] */
      refused(token) { if (on()) refused(token); },
      renew: () => on() && renew(),
      // whether the token given lets the page add files to the store, as far as the last one said
      writes: () => on() && !!me && at.writes(me),
      /** @param {string[]} ids */
      permit: (ids) => (on() ? permit(ids) : Promise.resolve([])),
      /** @type {typeof learned} */
      learned: (name) => (on() ? learned(name) : null),
      /** @type {typeof learn} */
      learn(name, value) { if (on()) learn(name, value); },
    };
  }

  return {
    // a setting the shell just wrote: saved to their file now; with no token, a token is asked for when the user just
    // made the change, else it waits for the next sync
    /**
     * @param {string} key
     * @returns {void}
     */
    changed(key) {
      if (!keys.includes(key)) return;
      files.changed(mine(), key, true);
      if (!me || !files.known(named(me))) return;
      me.changed = [...new Set([...(me.changed || []), key])]; keep();
      if (!live()) return void renew();
      saving();
    },
    // a setting the page wrote by itself, not one the user changed (the version last seen, the images opened lately,
    // a tip closed by use): kept over the file's by a sync and saved with the next save, which it never starts
    /** @param {string} key */
    noted(key) {
      if (!keys.includes(key)) return;
      files.changed(mine(), key, false);
      if (!me || !files.known(named(me))) return;
      me.noted = [...new Set([...(me.noted || []), key])]; keep();
    },
    signedIn: () => !!me, user, email: () => user()?.email ?? null, whose: () => (me ? keyOf(named(me)) : null), learned, learn,
    // the companies the page offers, and the one signed in with, null for nobody: what the welcome popup keeps as the choice of
    // signing in
    offered, with: () => (me ? at : null), opens: (/** @type {string} */ store) => offered.find((c) => c.store === store) ?? null,
    // where the settings that follow the user are kept, as the Settings dialog says it
    kept: () => (me ? at.settings.kept : "Kept on this device only. Sign in to keep them with you."),
    // whose settings these are: the accounts and copies joined to this one, each to be taken out; the people here it may still be joined to;
    // and those whose settings this computer keeps, each to be forgotten
    settings: {
      joined: () => (me ? files.joinedTo(named(me)) : []),
      others: () => files.offered(mine()),
      /** @param {string} id */
      part(id) { if (me) { files.part(named(me), id); regrouped(); } },
      /** @param {string} id */
      join(id) { if (me) { files.join(named(me), id); regrouped(); } },
      forget: files.forget,
    },
    signIn, signOut, allow, of,
  };
}

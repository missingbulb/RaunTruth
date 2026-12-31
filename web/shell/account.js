// Signing in with Google (req/shell/account/sign-in), from the avatar's menu, with no server of the site's own: Google signs the user in
// in its own window and hands this page a token. It is who the user is, and nothing of where a study's files are: the
// permissions a store needs of the token come from the store, as access, and the settings that follow the user are
// read and written through google_settings.js, whichever store a study uses. The services it reaches itself: Google's
// sign-in script and window, and Google's account details (name, email, picture).
"use strict";
import { CONNECTION } from "../base/connection.js";
import { fetchOnline } from "../storage/fetch_online.js";
import { googleSettings, SETTINGS_SCOPE, SETTINGS_WORDS } from "./google_settings.js";
import { shot, IFUNPLAY } from "../base/guide_shots.js";
import { override } from "../formats/save_policy.js";
import { settle as afterQuiet } from "../base/pacing.js";
import { work } from "../base/pending.js";
import { redraw } from "../base/redrawn.js";
import { html } from "../base/dom.js";
import { signInAgain } from "./sign_in_again.js";
/** @import { Guide, GuideDialog, GuideStep } from "./guide.js" */
/** @import { StoreAccess } from "../storage/store_contract.js" */
/** @import { StoreKind } from "../base/log_codes.js" */
/** @import { Override } from "../formats/save_policy.js" */

// what the page knows of the user from Google
/** @typedef {{ name: string, email: string, picture: string | null }} GoogleUser */
/** @typedef {{ user?: GoogleUser, token: string | null, until: number, scopes: string, asked?: string, fileId?: string | null, changed?: string[], noted?: string[], learned?: Record<string, unknown> }} SignedIn */
// the little of Google's sign-in script the page uses (accounts.google.com/gsi/client)
/** @typedef {{ access_token: string, expires_in: number, scope?: string, error?: string }} TokenResponse */
/** @typedef {{ requestAccessToken(options?: { prompt?: string, login_hint?: string }): void }} TokenClient */
/** @typedef {{ client_id: string, scope: string, callback: (t: TokenResponse) => void, error_callback: (e: { type: string }) => void }} TokenClientConfig */
/** @typedef {{ accounts: { oauth2: { initTokenClient(config: TokenClientConfig): TokenClient } } }} GoogleIdentity */
/** @typedef {RequestInit & { headers?: Record<string, string> }} GoogleInit */
/** @typedef {ReturnType<typeof account>} Account */

const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";
const USER_INFO = "https://openidconnect.googleapis.com/v1/userinfo";
// a token this close to running out is renewed rather than used
const MARGIN_MS = 60 * 1000;
// a token this close to running out is renewed by a click that reads the store, while still used (req/shell/drive/renewal)
const EARLY_MS = 10 * 60 * 1000;
const SAVE_AFTER_MS = 400;
// Google's "G", on the button that signs back in (req/shell/account/sign-in-again)
const LOGO = html`<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
// Google's window giving no token, as the user is told it (req/shell/account/sign-in-again)
/** @type {Record<string, string>} */
const WINDOW = {
  popup_closed: "Google's window was closed before it answered.",
  popup_failed_to_open: "Google's window did not open: let this site open pop-ups, then click again.",
};
// The guide to Google's windows (req/shell/account/consent-guide, web/shell/guide.js): while the site is unverified Google
// hides the way in. The screenshots are other apps' screens on Google, published where each step's from says.
const UNVERIFIED = [
  { text: html`If Google says it hasn't verified this site, click <b>Advanced</b>.`, shot: shot("advanced"), from: IFUNPLAY },
  { text: html`Then click <b>Go to rauntruth.com (unsafe)</b> at the bottom.`, shot: shot("unsafe"), from: IFUNPLAY },
];
/** @param {GuideStep[]} permissions @returns {Guide} */
const signInGuide = (permissions) => ({
  title: "Signing in with Google", logo: LOGO, go: "Open Google's window", wait: "Waiting for Google: follow these steps in Google's window.",
  steps: [
    { text: "Choose your Google account." },
    ...UNVERIFIED,
    ...permissions,
  ],
});
// who is signed in on this device: {user: {name, email, picture}, token, until (ms), scopes (what the token may do,
// as Google listed it), fileId, changed, noted, learned}, changed the keys whose settings this device changed since their file last
// had them, noted those of them the page wrote by itself, learned {name: what the page last learned from Google for this user under it}
export const SIGNED_IN = "rauntruth-google-sign-in";
// what the Storage tab calls that key
export const SIGNED_IN_LABEL = "Who is signed in with Google, Google's token for the hour";

// keys: the browser keys whose settings follow the user; applied(): runs once the file's settings have replaced them;
// changed(): runs whenever who is signed in may have changed; guide: the guide to Google's windows (guide.js); watched(server, sending): told as
// each call to Google with the user's token begins, it returns what ends it, with the error it failed with if it did; owed(what): told
// as a save of the settings is first asked for, it returns what ends it once the file has them or the save is given up; waits(server, what): told
// as work in the background begins to wait for the user to sign back in, it returns what ends the wait; access: what the store
// needs of the token (its access); tells(kind, v): told each request for the settings file, for the log
/**
 * @param {{ keys: string[], menu: HTMLDetailsElement, clientId?: string, applied: () => void, changed?: () => void, renewed?: () => void, guide: GuideDialog, watched?: (server: string, sending: boolean) => (err?: unknown) => void, owed?: (what: string) => () => void, waits?: (server: string, what: string) => () => void, access: StoreAccess, tells: (kind: StoreKind, v: string) => void }} deps
 */
export function account({ keys, menu, clientId = ((window.RAUNTRUTH_CONFIG && window.RAUNTRUTH_CONFIG.google) || {}).clientId || "", applied, changed = () => {}, renewed = () => {}, guide, watched = () => () => {}, owed = () => () => {}, waits = () => () => {}, access, tells }) {
  const scopes = `openid email profile ${SETTINGS_SCOPE} ${access.read} ${access.write}`, signIns = signInGuide(access.steps);
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (menu.querySelector(s));
  // waiting: {ok, fail} of a sign-in the popup is waiting on (req/shell/account/welcome)
  let me = read(), /** @type {TokenClient | null} */ client = null, /** @type {Promise<void> | null} */ script = null,
    /** @type {{ ok: (value?: unknown) => void, fail: (why?: string) => void } | null} */ waiting = null;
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
  const failed = (what) => (e) => { if (me) console.warn(`settings not ${what} ${SETTINGS_WORDS.place}:`, e.message); };
  // a sync that came first may have saved every change already
  const later = afterQuiet(SAVE_AFTER_MS, () => { const end = settled; settled = null; inTurn(async () => { if (me?.changed?.length) await save(); }).catch(failed("saved to")).finally(() => end?.()); });
  const saving = Object.assign(() => { settled ||= owed("your settings to save"); later(); }, { cancel() { later.cancel(); paid(); } });
  // renewal: the token Google's window is being asked for, {promise, done(token or null)}
  /** @type {{ promise: Promise<string | null>, done: (token: string | null) => void } | null} */
  let renewal = null;
  // what went wrong the last time Google was asked for a token and gave none, as the user is told it
  let failure = "";
  /**
   * @param {string | null} token
   * @param {string} [why]
   */
  const settle = (token, why = "") => { failure = why; const r = renewal; renewal = null; r?.done(token); };
  /**
   * @param {"ok" | "fail"} how
   * @param {string} [why]
   */
  const answered = (how, why) => { const w = waiting; waiting = null; if (w) w[how](why); };

  /** @returns {SignedIn | null} */
  function read() { try { return JSON.parse(/** @type {string} */ (localStorage.getItem(SIGNED_IN))) || null; } catch { return null; } }
  const keep = () => { try { if (me) localStorage.setItem(SIGNED_IN, JSON.stringify(me)); else localStorage.removeItem(SIGNED_IN); } catch { /* private mode: this page only */ } };
  const live = () => !!(me && me.token && Date.now() < me.until - MARGIN_MS);

  const here = () => {
    /** @type {Record<string, string>} */
    const out = {};
    for (const k of keys) { try { const v = localStorage.getItem(k); if (v !== null) out[k] = v; } catch { /* no storage */ } }
    return out;
  };
  // the file's settings replace this device's: a key the file lacks is one the user never set; the page draws them again
  // only where one differs from what this device held
  /** @param {Record<string, unknown>} record */
  const apply = (record) => {
    const was = JSON.stringify(here());
    for (const k of keys) {
      try { if (typeof record[k] === "string") localStorage.setItem(k, record[k]); else localStorage.removeItem(k); } catch { /* no storage */ }
    }
    if (JSON.stringify(here()) !== was) applied();
  };

  // Google refused token, or with none named the one held: forgotten, to be renewed on the next click. A refusal of an earlier
  // token says nothing of the one given since
  /** @param {string} [token] */
  const refused = (token) => { if (me && (token === undefined || me.token === token)) { me.token = null; keep(); } };

  // a call to Google with the user's token: one run out, or refused, waits for the user to sign back in, and a refused call goes
  // once more (req/shell/drive/outcomes)
  /**
   * @param {string} url
   * @param {GoogleInit} [init]
   * @returns {Promise<Response>}
   */
  async function google(url, init = {}) {
    const token = async () => {
      const t = live() ? /** @type {SignedIn} */ (me).token : me?.user ? await wait(false, SETTINGS_WORDS.waiting) : null;
      if (!t) throw new Error("Signed out of Google");
      return t;
    };
    /** @param {string} t */
    const send = async (t) => {
      const end = watched(SETTINGS_WORDS.server, !!init.method && init.method !== "GET");
      try {
        const r = await fetchOnline(url, { ...init, headers: { ...init.headers, authorization: "Bearer " + t } });
        end();
        return r;
      } catch (e) { end(e); throw e; }
    };
    let used = await token(), r = await send(used);
    if (r.status === 401) { refused(used); used = await token(); r = await send(used); }
    if (r.status === 401) { refused(used); throw new Error("Google refused the token"); }
    if (!r.ok) throw Object.assign(new Error(`Google answered ${r.status}`), { status: r.status });
    return r;
  }
  const file = googleSettings({ send: google, tells });
  /** @returns {Promise<string | null>} */
  async function fileId() {
    if (/** @type {SignedIn} */ (me).fileId) return /** @type {SignedIn} */ (me).fileId;
    const who = me, id = await file.find();
    if (me === who) /** @type {SignedIn} */ (me).fileId = id;
    return id;
  }
  // the user's file, looked up and, where there is none, made holding body: one lookup at a time, which a save begun
  // meanwhile waits on rather than making a file of its own; made says whether body went into a new file
  /** @type {{ who: SignedIn | null, answer: Promise<{ id: string, made: boolean }> } | null} */
  let finding = null;
  /**
   * @param {string} body
   * @returns {Promise<{ id: string, made: boolean }>}
   */
  function fileFor(body) {
    const who = me;
    if (finding?.who === who) return finding.answer.then(({ id }) => ({ id, made: false }));
    const answer = (async () => {
      const found = await fileId();
      if (found) return { id: found, made: false };
      const id = await file.make(body);
      if (me === who) /** @type {SignedIn} */ (me).fileId = id;
      return { id, made: true };
    })();
    finding = { who, answer };
    answer.finally(() => { if (finding?.answer === answer) finding = null; }).catch(() => {});
    return answer;
  }
  // the file deleted at Google since its id was kept (the app's hidden data cleared): the id forgotten, for the file to be
  // looked up again, or made
  /**
   * @param {unknown} e
   * @param {SignedIn | null} who
   * @param {string} id
   */
  function gone(e, who, id) {
    if (/** @type {{ status?: number } | undefined} */ (e)?.status !== 404 || me !== who || /** @type {SignedIn} */ (me).fileId !== id) return false;
    /** @type {SignedIn} */ (me).fileId = null; keep();
    return true;
  }
  /** @param {string} id @param {string} body @param {{ onEdited: Override }} _policy */
  const replaced = (id, body, _policy) => file.replace(id, body);
  // what Google answers for a user who has since signed out, or been replaced, is theirs no more: nothing of it is kept
  /** @returns {Promise<void>} */
  async function save(again = true) {
    const who = me, sent = here(), body = JSON.stringify(sent);
    const { id, made } = /** @type {SignedIn} */ (me).fileId ? { id: /** @type {SignedIn} */ (me).fileId, made: false } : await fileFor(body);
    if (!made) {
      try { await replaced(/** @type {string} */ (id), body, { onEdited: override("the same person's own settings, on another device of theirs") }); }
      catch (e) { if (again && gone(e, who, id)) return save(false); throw e; }
    }
    if (me !== who) return;
    // a setting changed again while this was on its way is still this device's to save
    const now = here();
    for (const list of /** @type {const} */ (["changed", "noted"])) /** @type {SignedIn} */ (me)[list] = (/** @type {SignedIn} */ (me)[list] || []).filter((k) => now[k] !== sent[k]);
    keep();
  }
  // the user's file replaces this device's settings, but for those this device changed since, which are saved over it, and
  // those the page wrote by itself, which are kept and wait for the next save; with no file, this device's start it
  /** @returns {Promise<void>} */
  async function sync(again = true) {
    const who = me, id = await fileId();
    if (!id) return save();
    let record;
    try { record = await file.read(id); }
    catch (e) { if (again && gone(e, who, id)) return sync(false); throw e; }
    const mine = here(), changed = /** @type {SignedIn} */ (me).changed || [];
    for (const k of [...changed, .../** @type {SignedIn} */ (me).noted || []]) { if (k in mine) record[k] = mine[k]; else delete record[k]; }
    apply(record);
    if (changed.length) return save();
    keep();
  }
  const syncing = () => work.during(inTurn(() => sync()).catch(failed("synced with")), "settings synced");

  // the avatar shown while no one with a picture is signed in, kept aside while a picture stands in its place
  /** @type {Element | null} */
  let anonymous = null;
  const show = () => {
    const user = me && me.user;
    $("#who-name").textContent = user ? user.name : "You";
    $("#who-where").textContent = user ? user.email : "On this device, not signed in";
    $("#sign-in").hidden = !!user || !clientId;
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

  // Google's script, loaded only for someone signing in or signed in; its token client asks for the token
  const ready = () => (script ||= new Promise((ok, fail) => document.head.append(Object.assign(document.createElement("script"), { src: GOOGLE_SCRIPT, async: true, onload: ok, onerror: fail })))
    .then(() => {
      client = /** @type {typeof window & { google: GoogleIdentity }} */ (window).google.accounts.oauth2.initTokenClient({
        client_id: clientId, scope: scopes,
        callback: work.counting("the account's details", async (/** @type {TokenResponse} */ t) => {
          if (t.error) { console.warn("Google gave no token:", t.error); settle(null, `Google did not sign you back in (${t.error}).`); return answered("fail", t.error); }
          const first = !me || !me.user;
          me = { ...(me || {}), token: t.access_token, until: Date.now() + t.expires_in * 1000, scopes: t.scope || scopes, asked: scopes };
          if (first) {
            try {
              const u = await (await google(USER_INFO)).json();
              me.user = { name: u.name || u.email, email: u.email, picture: u.picture || null };
            } catch (e) { me = null; keep(); console.warn("Google gave no account details:", /** @type {Error} */ (e).message); settle(null); return answered("fail", /** @type {Error} */ (e).message); }
          }
          keep(); show(); syncing(); settle(me.token); answered("ok"); resume(me.token);
          if (!first) renewed();
        }),
        // Google's window did not open, or was closed before it answered
        error_callback: (e) => { console.warn("Google's sign-in window:", e.type); settle(null, WINDOW[e.type] || `Google's window: ${e.type}.`); answered("fail", e.type); },
      });
    })
    .catch((e) => { script = null; console.warn("Google sign-in did not load:", e); }));
  /** @param {string} scope */
  const holds = (scope) => (me?.scopes || "").split(" ").includes(scope);
  // a token can be asked for only in the user's own click or key press: Google's window opens, and closes by itself
  // while Google still remembers their consent; the new token syncs at once. A token from before the page read
  // the store is renewed too, Google then asking for that, and so is one from before it asked to add files there (a user
  // who then leaves that box unticked is not asked again), and one in its last minutes. Google is asked once until
  // it answers. Offline, it is not asked: its window could show only the browser's offline page
  const fresh = () => !!(me && me.token && Date.now() < me.until - EARLY_MS) && holds(access.read)
    && (holds(access.write) || (me.asked || "").split(" ").includes(access.write));
  const renew = () => {
    if (renewal) return true;
    if (!me || fresh() || !client || !navigator.userActivation?.isActive || document.documentElement.classList.contains("offline")) return false;
    /** @type {((token: string | null) => void) | undefined} */
    let done;
    renewal = { promise: new Promise((ok) => { done = ok; }), done: /** @type {(token: string | null) => void} */ (done) };
    client.requestAccessToken({ prompt: "", login_hint: /** @type {GoogleUser} */ (me.user).email });
    return true;
  };

  // in the user's click: the signed-in user goes on as themselves, asked nothing while their token lasts; anyone else
  // first goes through the guide to Google's screens (req/shell/account/consent-guide), Google asked in its click;
  // settles once Google has answered, failing when it gave no token, or with cancelled set when the guide was closed
  const signIn = async () => {
    if (!clientId) throw new Error("no Google client");
    if (live()) return;
    const first = !me?.user;
    if (first) { ready(); await guide.open(signIns); }
    try {
      await new Promise((ok, fail) => {
        answered("fail", "asked again");
        waiting = { ok, fail: (/** @type {string | undefined} */ why) => fail(new Error(why)) };
        ready().then(() => {
          if (!client) return answered("fail", "Google's sign-in did not load");
          client.requestAccessToken(first ? undefined : { prompt: "", login_hint: /** @type {GoogleUser} */ (/** @type {SignedIn} */ (me).user).email });
        });
      });
    } finally { if (first) guide.done(); }
  };
  // in the user's click: a permission left out when they signed in asked for again, through the guide to Google's screens, whose
  // boxes Google shows anew; settles as signIn does
  const allow = async () => {
    ready();
    await guide.open(signIns);
    try {
      await new Promise((ok, fail) => {
        answered("fail", "asked again");
        waiting = { ok: () => (holds(access.write) ? ok(undefined) : fail(new Error("the box was left unticked"))), fail: (/** @type {string | undefined} */ why) => fail(new Error(why)) };
        ready().then(() => {
          if (!client) return answered("fail", "Google's sign-in did not load");
          client.requestAccessToken({ prompt: "consent", login_hint: me?.user?.email });
        });
      });
    } finally { guide.done(); }
  };
  const signOut = () => {
    saving.cancel();
    me = null; keep(); show(); menu.open = false;
    resume(null);
  };

  // Signing back in (req/shell/account/sign-in-again): the work waiting for a token, each told it once Google gives one, or
  // null once the user signed out; the overlay asks for the click while any the user waits on (shows) is there, online
  /** @type {{ ok: (token: string | null) => void, shows: boolean, end: () => void }[]} */
  let waiters = [];
  const offline = () => !navigator.onLine || document.documentElement.classList.contains("offline");
  const overlay = signInAgain(/** @type {HTMLDialogElement} */ (document.getElementById("sign-in-again-dlg")), { logo: LOGO,
    // in the overlay's click: Google asked, as a click that reads the store asks it
    async again() {
      if (live()) { resume(/** @type {SignedIn} */ (me).token); return ""; }
      if (!client) { await ready(); return client ? "Google's sign-in is ready now: click again." : "Google's sign-in did not load: check the connection, then click again."; }
      if (!renew()) return "";
      const token = await /** @type {{ promise: Promise<string | null> }} */ (renewal).promise;
      return token ? "" : failure;
    },
    logOut() { signOut(); location.reload(); },
  });
  const drawOverlay = () => { if (me?.user && !offline() && waiters.some((w) => w.shows)) { ready(); overlay.show(); } else overlay.hide(); };
  // a wait for the user to sign back in, the page idle meanwhile: it is the user's to end
  /**
   * @param {boolean} shows
   * @param {string} [what]
   * @returns {Promise<string | null>}
   */
  const wait = (shows, what = "") => work.asking(new Promise((ok) => {
    waiters.push({ ok, shows, end: what ? waits(SETTINGS_WORDS.server, what) : () => {} });
    drawOverlay();
  }));
  /** @param {string | null} token */
  function resume(token) {
    const all = waiters;
    waiters = [];
    for (const w of all) { w.end(); w.ok(token); }
    drawOverlay();
  }
  // the token for work the user waits on: one held, or renewed in the user's click; else, signed in and online, the one Google
  // gives once the overlay's click has asked for it; null signed out, or offline, where Google cannot be asked
  /** @returns {Promise<string | null>} */
  async function whenSignedIn() {
    // while the overlay asks, Google is asked by its button alone
    if (!waiters.some((w) => w.shows)) {
      if (me && !fresh() && !client && !offline() && navigator.userActivation?.isActive) await ready().catch(() => {});
      renew();
      if (!live() && renewal) await renewal.promise;
    }
    if (live()) return /** @type {SignedIn} */ (me).token;
    if (!me?.user || offline()) return null;
    return wait(true);
  }
  // its words written once, beside the offline mark a held control may already carry
  $("#sign-in").append("Sign in with Google…");
  $("#sign-in").onclick = () => { signIn().catch(() => {}); };
  menu.addEventListener("toggle", () => { if (menu.open && clientId && !me) ready(); });
  $("#sign-out").onclick = signOut;

  if (!clientId) me = null;
  show();
  if (live()) syncing();
  else if (me) ready(); // so a click that needs Google can ask at once
  // another tab signed in or out: this one follows, so its next save cannot undo that
  addEventListener("storage", (e) => {
    if (e.key !== SIGNED_IN && e.key !== null) return;
    me = clientId ? read() : null;
    if (!me) saving.cancel();
    show();
    if (!me?.user) resume(null); else if (live()) resume(me.token);
  });
  // a change made offline waits for the network, then syncs while the token lasts; with none, Google's script
  // loads so the next click can ask for one
  addEventListener(CONNECTION, (e) => {
    drawOverlay();
    if (!e.detail.online) return;
    if (live()) syncing();
    else if (me) ready();
  });

  return {
    // a setting the shell just wrote: saved to their file now; with no token, a token is asked for when the user just
    // made the change, else it waits for the next sync
    /**
     * @param {string} key
     * @returns {void}
     */
    changed(key) {
      if (!me || !keys.includes(key)) return;
      me.changed = [...new Set([...(me.changed || []), key])]; keep();
      if (!live()) return void renew();
      saving();
    },
    // a setting the page wrote by itself, not one the user changed (the version last seen, the images opened lately,
    // a tip closed by use): kept over the file's by a sync and saved with the next save, which it never starts
    /** @param {string} key */
    noted(key) {
      if (!me || !keys.includes(key)) return;
      me.noted = [...new Set([...(me.noted || []), key])]; keep();
    },
    signedIn: () => !!(me && me.user),
    // what the welcome popup keeps as the choice of signing in
    kind: "google",
    // the words the page shows about signing in
    words: {
      signIn: "Sign in with Google",
      tip: "Sign in with Google to keep your settings on every device and reach your data files as yourself.",
      failed: "Google sign-in did not finish. Try again, or continue anonymously.",
      offline: "You are offline. You can sign in with Google once you are back online, from your avatar's menu at the top right.",
    },
    // where the settings that follow the user are kept, as the Settings dialog says it
    kept: () => (me && me.user ? SETTINGS_WORDS.kept : "Kept on this device only. Sign in with Google to keep them with you."),
    user: () => (me && me.user) || null,
    offered: !!clientId,
    // the user is reaching for Sign in: Google's script, so their click can ask at once
    preload() { if (clientId) ready(); },
    signIn, signOut, allow,
    // the picker on the files ids, after its guide: the ids the person picked, none where either was closed
    /** @param {string[]} ids */
    async permit(ids) {
      try { await work.asking(guide.open({ ...access.pickGuide, logo: LOGO })); } catch { return []; }
      try { return await work.asking(access.pick({ ids, token: me?.token ?? "", key: ((window.RAUNTRUTH_CONFIG && window.RAUNTRUTH_CONFIG.google) || {}).apiKey || "", client: clientId })); }
      catch (e) { console.warn("Google's picker:", e); return []; } finally { guide.done(); }
    },
    email: () => (me && me.user && me.user.email) || null,
    // the token while it lasts, else null; renewing it needs the user's click (renew)
    token: () => (live() ? /** @type {SignedIn} */ (me).token : null),
    // for a read of the store: in the user's click, a token run out or soon to is renewed (req/shell/drive/renewal); with none behind
    // it, a token run out waits for the user to sign back in (req/shell/account/sign-in-again); null signed out, or offline
    forRead: whenSignedIn,
    // the page's start is to read the store: with the token run out, the user is asked at once to sign back in
    neededAtStart() { if (me?.user && !live()) void wait(true); },
    // for work in the background, what it waits on named: the token once the user signs back in, asking nothing of them; null
    // once they sign out
    /**
     * @param {string} what
     * @returns {Promise<string | null>}
     */
    signedBackIn: (what) => (live() ? Promise.resolve(/** @type {SignedIn} */ (me).token) : me?.user ? wait(false, what) : Promise.resolve(null)),
    refused,
    renew,
    // what the page last learned from Google for this user under name, kept until they sign out; null for nothing
    /** @type {(name: string) => unknown} */
    learned: (name) => me?.learned?.[name] ?? null,
    /**
     * @param {string} name
     * @param {unknown} value
     */
    learn(name, value) { if (me) { me.learned = { ...me.learned, [name]: value }; keep(); } },
    // whether the token Google gave lets the page add files to the store, as far as the last one said
    writes: () => holds(access.write),
  };
}

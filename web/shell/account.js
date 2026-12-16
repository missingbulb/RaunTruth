// Signing in with Google (req/shell/account/sign-in), from the avatar's menu, with no server of the site's own: Google signs the user in
// in its own window and hands this page a token, and the page keeps the user's settings in their own Google Drive,
// in the app's hidden folder, as one file it reads whole and replaces whole: {browser key: the string this device
// keeps under it}, for the keys whose settings follow the user. The services it reaches: Google's sign-in script
// and window, Google's account details (name, email, picture), and the Drive API for that one file. The token also
// reads the user's Drive (DRIVE_READ), the only credential the page's Drive reads carry while they are signed in
// (req/shell/drive/credentials), and holds Google's per-file Drive permission (DRIVE_FILE), with which the page adds
// files to a study's folders (req/shell/data/drive-access).
"use strict";
import { CONNECTION } from "../base/connection.js";
import { everyPage, multipart } from "../storage/drive.js";
import { settle as afterQuiet } from "../base/pacing.js";
import { work } from "../base/pending.js";
import { redraw } from "../base/redrawn.js";
import { signInAgain } from "./sign_in_again.js";
/** @import { Guide, GuideDialog } from "./guide.js" */

// what the page knows of the user from Google
/** @typedef {{ name: string, email: string, picture: string | null }} GoogleUser */
/** @typedef {{ user?: GoogleUser, token: string | null, until: number, scopes: string, asked?: string, fileId?: string | null, changed?: string[], learned?: Record<string, unknown> }} SignedIn */
// the little of Google's sign-in script the page uses (accounts.google.com/gsi/client)
/** @typedef {{ access_token: string, expires_in: number, scope?: string, error?: string }} TokenResponse */
/** @typedef {{ requestAccessToken(options?: { prompt?: string, login_hint?: string }): void }} TokenClient */
/** @typedef {{ client_id: string, scope: string, callback: (t: TokenResponse) => void, error_callback: (e: { type: string }) => void }} TokenClientConfig */
/** @typedef {{ accounts: { oauth2: { initTokenClient(config: TokenClientConfig): TokenClient } } }} GoogleIdentity */
/** @typedef {RequestInit & { headers?: Record<string, string> }} GoogleInit */
/** @typedef {ReturnType<typeof account>} Account */

const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";
export const DRIVE_READ = "https://www.googleapis.com/auth/drive.readonly";
const DRIVE_FILE = "https://www.googleapis.com/auth/drive.file";
const SCOPES = `openid email profile https://www.googleapis.com/auth/drive.appdata ${DRIVE_READ} ${DRIVE_FILE}`;
const USER_INFO = "https://openidconnect.googleapis.com/v1/userinfo";
const FILES = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FILE_NAME = "rauntruth-settings.json";
// a token this close to running out is renewed rather than used
const MARGIN_MS = 60 * 1000;
// a token this close to running out is renewed by a click that reads Drive, while still used (req/shell/drive/renewal)
const EARLY_MS = 10 * 60 * 1000;
const SAVE_AFTER_MS = 400;
// Google's window renewing a sign-in, kept this far from the screen's right and bottom edges, the bottom allowing for
// the window's own title bar, which the size Google's script asks for leaves out (req/shell/drive/renewal-corner)
const CORNER_GAP = 8, TITLE_BAR = 60;
// Google's "G", on the button that signs back in (req/shell/account/sign-in-again)
const LOGO = '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
// Google's window giving no token, as the user is told it (req/shell/account/sign-in-again)
/** @type {Record<string, string>} */
const WINDOW = {
  popup_closed: "Google's window was closed before it answered.",
  popup_failed_to_open: "Google's window did not open: let this site open pop-ups, then click again.",
};
// The guide to Google's windows (req/shell/account/consent-guide, web/shell/guide.js): while the site is unverified Google
// hides the way in. The screenshots are other apps' screens on Google, published where each step's from says.
/** @param {string} name */
const shot = (name) => new URL(`../guide-shots/${name}.webp`, import.meta.url).href;
const IFUNPLAY = "another app's screen, from ifunplay's help centre";
const UNVERIFIED = [
  { text: "If Google says it hasn't verified this site, click <b>Advanced</b>.", shot: shot("advanced"), from: IFUNPLAY },
  { text: "Then click <b>Go to rauntruth.com (unsafe)</b> at the bottom.", shot: shot("unsafe"), from: IFUNPLAY },
];
/** @type {Guide} */
const SIGN_IN_GUIDE = {
  title: "Signing in with Google", go: "Open Google's window", wait: "Waiting for Google: follow these steps in Google's window.",
  steps: [
    { text: "Choose your Google account." },
    ...UNVERIFIED,
    { text: "Tick every box, both Google Drive ones too, then click <b>Continue</b>. Without them, your Drive files do not open as you, and the site adds no files for you.",
      shot: shot("consent-read"), from: "Google's example screen, from developers.google.com, CC BY 4.0" },
    { text: "One of them lets the site <b>see, edit, create and delete only the specific Google Drive files you use with this app</b>.",
      shot: shot("consent-file"), from: IFUNPLAY },
  ],
};
// Google's picker (req/shell/data/drive-access), opened on exactly the files a save writes, so the person may give the site's
// per-file permission over files someone else's page made; its script is loaded the first time it is needed
const PICKER = "https://apis.google.com/js/api.js";
/**
 * @typedef {{ action: string, docs?: { id: string }[] }} PickerAnswer
 * @typedef {{ setFileIds(ids: string): PickerView }} PickerView
 * @typedef {{ addView(v: PickerView): PickerBuilder, enableFeature(f: string): PickerBuilder, setOAuthToken(t: string): PickerBuilder,
 *   setDeveloperKey(k: string): PickerBuilder, setAppId(id: string): PickerBuilder, setCallback(c: (d: PickerAnswer) => void): PickerBuilder,
 *   build(): { setVisible(v: boolean): void } }} PickerBuilder
 * @typedef {{ DocsView: new (view: string) => PickerView, PickerBuilder: new () => PickerBuilder, ViewId: { DOCS: string },
 *   Feature: { MULTISELECT_ENABLED: string }, Action: { PICKED: string, CANCEL: string } }} GooglePicker
 * @typedef {typeof window & { gapi: { load(lib: string, o: { callback: () => void, onerror: () => void }): void }, google: { picker: GooglePicker } }} PickerWindow
 */
/** @type {Promise<void> | null} */
let pickerLoaded = null;
const loadPicker = () => (pickerLoaded ||= /** @type {Promise<void>} */ (new Promise((ok, fail) => {
  const s = document.createElement("script");
  s.src = PICKER; s.async = true;
  s.onload = () => /** @type {PickerWindow} */ (window).gapi.load("picker", { callback: ok, onerror: () => fail(new Error("Google's picker did not load")) });
  s.onerror = () => { pickerLoaded = null; fail(new Error("Google's picker did not load")); };
  document.head.append(s);
})));
// the picker on the files ids, for token: the ids the person picked, none where they closed it. key: the site's API key;
// client: its Google client, whose number is the app the files are granted to
/**
 * @param {{ ids: string[], token: string, key: string, client: string }} o
 * @returns {Promise<string[]>}
 */
async function pick({ ids, token, key, client }) {
  await loadPicker();
  const p = /** @type {PickerWindow} */ (window).google.picker;
  return new Promise((ok) => {
    const view = new p.DocsView(p.ViewId.DOCS).setFileIds(ids.join(","));
    new p.PickerBuilder().addView(view).enableFeature(p.Feature.MULTISELECT_ENABLED).setOAuthToken(token).setDeveloperKey(key)
      .setAppId(String(client).split("-")[0]).setCallback((d) => {
        if (d.action === p.Action.PICKED) ok((d.docs || []).map((x) => x.id));
        else if (d.action === p.Action.CANCEL) ok([]);
      }).build().setVisible(true);
  });
}
// the guide to Google's picker, on the files a save writes that someone else's page made (req/shell/data/drive-access)
const PICK_GUIDE = {
  title: "Saving over someone else's file", go: "Open Google's window", wait: "Waiting for Google: follow the step in Google's window.",
  steps: [{ text: "Google needs your OK to let this site save over a file someone else in the study made. Select the files shown, then click <b>Select</b>." }],
};
// who is signed in on this device: {user: {name, email, picture}, token, until (ms), scopes (what the token may do,
// as Google listed it), fileId, changed, learned}, changed the keys whose settings this device changed since Drive last
// had them, learned {name: what the page last learned from Google for this user under it}
// why renewing a sign-in flashes Google's window, as "Why the flicker?" says it (req/shell/account/flicker)
export const FLICKER_WHY = [
  "This site has no server: your Drive is reached only from your own browser, so your files and your Google access never pass through anyone else.",
  "Without a server, Google gives the site only a short-lived key to your Drive, good for one hour.",
  "A new key can only come from Google's own window, opened by one of your clicks, so it flashes open in a corner and closes by itself.",
];
export const SIGNED_IN = "nor-google-sign-in";
// what the Storage tab calls that key
export const SIGNED_IN_LABEL = "Who is signed in with Google, Google's token for the hour, and what was last read from Drive as them: the studies they may open, their roles, each study's stage, settings and file ids";

// keys: the browser keys whose settings follow the user; applied(): runs once Drive's settings have replaced them;
// changed(): runs whenever who is signed in may have changed; guide: the guide to Google's windows (guide.js); watched(sending): told as
// Google's window, opened by its script within ask() for the user already signed in, placed in the bottom-right corner of
// the screen the page is on, at the size the script asks for (req/shell/drive/renewal-corner). Where the script names
// no size, or opens no window within the call, it opens where the script puts it
/** @param {() => void} ask */
function cornered(ask) {
  const open = window.open;
  /** @type {typeof window.open} */
  const placing = (url, name, features) => {
    window.open = open;
    return open.call(window, url, name, /^g_auth_token_window/.test(String(name)) ? corner(String(features ?? "")) : features);
  };
  window.open = placing;
  try { ask(); } finally { if (window.open === placing) window.open = open; }
}
// a window's features, its left and top moved to the screen's bottom-right corner
/** @param {string} features */
export function corner(features) {
  /** @param {string} k */
  const n = (k) => Number(features.match(new RegExp(`(?:^|,)\\s*${k}\\s*=\\s*(\\d+)`))?.[1]);
  const width = n("width"), height = n("height");
  if (!width || !height) return features;
  const s = /** @type {Screen & { availLeft?: number, availTop?: number }} */ (screen);
  const left = (s.availLeft ?? 0) + Math.max(0, s.availWidth - width - CORNER_GAP), top = (s.availTop ?? 0) + Math.max(0, s.availHeight - height - TITLE_BAR - CORNER_GAP);
  return [...features.split(",").filter((f) => !/^\s*(left|top)\s*=/.test(f)), `left=${left}`, `top=${top}`].join();
}

// each call to Google with the user's token begins, it returns what ends it, with the error it failed with if it did; owed(what): told
// as a save of the settings is first asked for, it returns what ends it once Drive has them or the save is given up; waits(what): told
// as work in the background begins to wait for the user to sign back in, it returns what ends the wait
/**
 * @param {{ keys: string[], menu: HTMLDetailsElement, clientId?: string, applied: () => void, changed?: () => void, renewed?: () => void, guide: GuideDialog, watched?: (sending: boolean) => (err?: unknown) => void, owed?: (what: string) => () => void, waits?: (what: string) => () => void }} deps
 */
export function account({ keys, menu, clientId = ((window.NOR_CONFIG && window.NOR_CONFIG.google) || {}).clientId || "", applied, changed = () => {}, renewed = () => {}, guide, watched = () => () => {}, owed = () => () => {}, waits = () => () => {} }) {
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (menu.querySelector(s));
  // waiting: {ok, fail} of a sign-in the popup is waiting on (req/shell/account/welcome)
  let me = read(), /** @type {TokenClient | null} */ client = null, /** @type {Promise<void> | null} */ script = null,
    /** @type {{ ok: (value?: unknown) => void, fail: (why?: string) => void } | null} */ waiting = null;
  // a save waits for a quiet spell, and is the page's work from the change that asked for it until it is in Drive
  /** @type {(() => void) | null} */
  let settled = null;
  const paid = () => { const end = settled; settled = null; end?.(); };
  // the sync under way, true once it has taken Drive's file: a save waits for it, as one sent before would replace the file
  // with this device's settings alone; after a sync that failed, the changes wait in changed for the next
  /** @type {Promise<boolean> | null} */
  let syncs = null;
  const later = afterQuiet(SAVE_AFTER_MS, () => {
    const end = settled; settled = null;
    (syncs ?? Promise.resolve(true)).then((synced) => (synced && me?.changed?.length ? save() : undefined))
      .catch((e) => console.warn("settings not saved to Google Drive:", e.message)).finally(() => end?.());
  });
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
  // Drive's settings replace this device's: a key the file lacks is one the user never set; the page draws them again
  // only where one differs from what this device held
  /** @param {Record<string, unknown>} record */
  const apply = (record) => {
    const was = JSON.stringify(here());
    for (const k of keys) {
      try { if (typeof record[k] === "string") localStorage.setItem(k, record[k]); else localStorage.removeItem(k); } catch { /* no storage */ }
    }
    if (JSON.stringify(here()) !== was) applied();
  };

  // a call to Google with the user's token; a refused token is forgotten, to be renewed on the next click
  /**
   * @param {string} url
   * @param {GoogleInit} [init]
   * @returns {Promise<Response>}
   */
  async function google(url, init = {}) {
    const end = watched(!!init.method && init.method !== "GET");
    let r;
    try { r = await fetch(url, { ...init, headers: { ...init.headers, authorization: "Bearer " + /** @type {SignedIn} */ (me).token } }); } catch (e) { end(e); throw e; }
    end();
    if (r.status === 401) { /** @type {SignedIn} */ (me).token = null; keep(); throw new Error("Google refused the token"); }
    if (!r.ok) throw Object.assign(new Error(`Google answered ${r.status}`), { status: r.status });
    return r;
  }
  /** @returns {Promise<string | null>} */
  async function fileId() {
    if (/** @type {SignedIn} */ (me).fileId) return /** @type {SignedIn} */ (me).fileId;
    const who = me, q = encodeURIComponent(`name = '${FILE_NAME}'`);
    const found = /** @type {{ id: string }[]} */ (await everyPage(async (u) => (await google(u)).json(), `${FILES}?spaces=appDataFolder&q=${q}&fields=nextPageToken,files(id)`));
    const id = found.length ? found[0].id : null;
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
      const upload = await multipart({ name: FILE_NAME, parents: ["appDataFolder"] }, body, "application/json");
      const id = (await (await google(`${UPLOAD}?uploadType=multipart&fields=id`, { method: "POST", ...upload })).json()).id;
      if (me === who) /** @type {SignedIn} */ (me).fileId = id;
      return { id, made: true };
    })();
    finding = { who, answer };
    answer.finally(() => { if (finding?.answer === answer) finding = null; }).catch(() => {});
    return answer;
  }
  // the file deleted in Drive since its id was kept (the app's hidden data cleared): the id forgotten, for the file to be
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
  // what Drive answers for a user who has since signed out, or been replaced, is theirs no more: nothing of it is kept
  /** @returns {Promise<void>} */
  async function save(again = true) {
    const who = me, sent = here(), body = JSON.stringify(sent);
    const { id, made } = /** @type {SignedIn} */ (me).fileId ? { id: /** @type {SignedIn} */ (me).fileId, made: false } : await fileFor(body);
    if (!made) {
      try { await google(`${UPLOAD}/${id}?uploadType=media`, { method: "PATCH", headers: { "content-type": "application/json" }, body }); }
      catch (e) { if (again && gone(e, who, id)) return save(false); throw e; }
    }
    if (me !== who) return;
    // a setting changed again while this was on its way is still this device's to save
    const now = here();
    /** @type {SignedIn} */ (me).changed = (/** @type {SignedIn} */ (me).changed || []).filter((k) => now[k] !== sent[k]); keep();
  }
  // Drive's file replaces this device's settings, but for those this device changed since, which are saved over it;
  // with no file, this device's start it
  /** @returns {Promise<void>} */
  async function sync(again = true) {
    const who = me, id = await fileId();
    if (!id) return save();
    let record;
    try { record = await (await google(`${FILES}/${id}?alt=media`)).json(); }
    catch (e) { if (again && gone(e, who, id)) return sync(false); throw e; }
    const mine = here(), changed = /** @type {SignedIn} */ (me).changed || [];
    for (const k of changed) { if (k in mine) record[k] = mine[k]; else delete record[k]; }
    apply(record);
    if (changed.length) return save();
    keep();
  }
  const syncing = () => {
    const now = syncs = sync().then(() => true, (e) => { console.warn("settings not synced with Google Drive:", e.message); return false; });
    now.finally(() => { if (syncs === now) syncs = null; });
    return work.during(now, "settings synced");
  };

  const show = () => {
    const user = me && me.user;
    $("#who-name").textContent = user ? user.name : "You";
    $("#who-where").textContent = user ? user.email : "On this device, not signed in";
    $("#sign-in").hidden = !!user || !clientId;
    $("#sign-in").textContent = "Sign in with Google…";
    $("#sign-out").hidden = !user;
    const summary = /** @type {HTMLElement} */ (menu.querySelector("summary")), was = /** @type {Element} */ (summary.querySelector(".avatar"));
    const pic = user && user.picture;
    if (pic && was.tagName !== "IMG") {
      summary.dataset.anonymous = was.outerHTML;
      was.replaceWith(Object.assign(document.createElement("img"), { className: "avatar", src: pic, alt: "", width: 32, height: 32, referrerPolicy: "no-referrer" }));
    } else if (!pic && was.tagName === "IMG" && summary.dataset.anonymous) {
      was.outerHTML = summary.dataset.anonymous;
    }
    redraw($("#who-avatar"), /** @type {Element} */ (summary.querySelector(".avatar")).cloneNode(true));
    summary.dataset.help = summary.ariaLabel = user ? `${user.name}, signed in` : "You, on this device";
    changed();
  };

  // Google's script, loaded only for someone signing in or signed in; its token client asks for the token
  const ready = () => (script ||= new Promise((ok, fail) => document.head.append(Object.assign(document.createElement("script"), { src: GOOGLE_SCRIPT, async: true, onload: ok, onerror: fail })))
    .then(() => {
      client = /** @type {typeof window & { google: GoogleIdentity }} */ (window).google.accounts.oauth2.initTokenClient({
        client_id: clientId, scope: SCOPES,
        callback: work.counting("the account's details", async (/** @type {TokenResponse} */ t) => {
          if (t.error) { console.warn("Google gave no token:", t.error); settle(null, `Google did not sign you back in (${t.error}).`); return answered("fail", t.error); }
          const first = !me || !me.user;
          me = { ...(me || {}), token: t.access_token, until: Date.now() + t.expires_in * 1000, scopes: t.scope || SCOPES, asked: SCOPES };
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
  // Drive is renewed too, Google then asking for that, and so is one from before it asked to add files there (a user
  // who then leaves that box unticked is not asked again), and one in its last minutes. Google is asked once until
  // it answers. Offline, it is not asked: its window could show only the browser's offline page
  const fresh = () => !!(me && me.token && Date.now() < me.until - EARLY_MS) && holds(DRIVE_READ)
    && (holds(DRIVE_FILE) || (me.asked || "").split(" ").includes(DRIVE_FILE));
  const renew = () => {
    if (renewal) return true;
    if (!me || fresh() || !client || !navigator.userActivation?.isActive || document.documentElement.classList.contains("offline")) return false;
    /** @type {((token: string | null) => void) | undefined} */
    let done;
    renewal = { promise: new Promise((ok) => { done = ok; }), done: /** @type {(token: string | null) => void} */ (done) };
    const c = client, email = /** @type {GoogleUser} */ (me.user).email;
    cornered(() => c.requestAccessToken({ prompt: "", login_hint: email }));
    return true;
  };

  // in the user's click: the signed-in user goes on as themselves, asked nothing while their token lasts; anyone else
  // first goes through the guide to Google's screens (req/shell/account/consent-guide), Google asked in its click;
  // settles once Google has answered, failing when it gave no token, or with cancelled set when the guide was closed
  const signIn = async () => {
    if (!clientId) throw new Error("no Google client");
    if (live()) return;
    const first = !me?.user;
    if (first) { ready(); await guide.open(SIGN_IN_GUIDE); }
    try {
      await new Promise((ok, fail) => {
        answered("fail", "asked again");
        waiting = { ok, fail: (/** @type {string | undefined} */ why) => fail(new Error(why)) };
        ready().then(() => {
          if (!client) return answered("fail", "Google's sign-in did not load");
          const c = client;
          if (first) c.requestAccessToken();
          else { const email = /** @type {GoogleUser} */ (/** @type {SignedIn} */ (me).user).email; cornered(() => c.requestAccessToken({ prompt: "", login_hint: email })); }
        });
      });
    } finally { if (first) guide.done(); }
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
    // in the overlay's click: Google asked, as a click that reads Drive asks it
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
    waiters.push({ ok, shows, end: what ? waits(what) : () => {} });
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
  $("#sign-in").onclick = () => { signIn().catch(() => {}); };
  menu.addEventListener("toggle", () => { if (menu.open && clientId && !me) ready(); });
  $("#sign-out").onclick = signOut;

  if (!clientId) me = null;
  show();
  if (live()) syncing();
  else if (me) ready(); // so a click that needs Google can ask at once
  // the page's start needs Drive: with the token run out, the user is asked at once to sign back in
  if (me?.user && !live()) void wait(true);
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
    // a setting the shell just wrote: saved to Drive now; with no token, a token is asked for when the user just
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
    kept: () => (me && me.user ? "Kept in your Google Drive, so they follow you to every device." : "Kept on this device only. Sign in with Google to keep them with you."),
    user: () => (me && me.user) || null,
    offered: !!clientId,
    // the user is reaching for Sign in: Google's script, so their click can ask at once
    preload() { if (clientId) ready(); },
    signIn, signOut,
    // the picker on the files ids, after its guide: the ids the person picked, none where either was closed
    /** @param {string[]} ids */
    async permit(ids) {
      try { await work.asking(guide.open(PICK_GUIDE)); } catch { return []; }
      try { return await work.asking(pick({ ids, token: me?.token ?? "", key: ((window.NOR_CONFIG && window.NOR_CONFIG.google) || {}).apiKey || "", client: clientId })); }
      catch (e) { console.warn("Google's picker:", e); return []; } finally { guide.done(); }
    },
    email: () => (me && me.user && me.user.email) || null,
    // the token while it lasts, else null; renewing it needs the user's click (renew)
    token: () => (live() ? /** @type {SignedIn} */ (me).token : null),
    // for a Drive read: in the user's click, a token run out or soon to is renewed (req/shell/drive/renewal); with none behind
    // it, a token run out waits for the user to sign back in (req/shell/account/sign-in-again); null signed out, or offline
    forRead: whenSignedIn,
    // for work in the background, what it waits on named: the token once the user signs back in, asking nothing of them; null
    // once they sign out
    /**
     * @param {string} what
     * @returns {Promise<string | null>}
     */
    signedBackIn: (what) => (live() ? Promise.resolve(/** @type {SignedIn} */ (me).token) : me?.user ? wait(false, what) : Promise.resolve(null)),
    // Google refused the token: forgotten, to be renewed on the next click
    refused() { if (me) { me.token = null; keep(); } },
    renew,
    // what the page last learned from Google for this user under name, kept until they sign out; null for nothing
    /** @type {(name: string) => unknown} */
    learned: (name) => me?.learned?.[name] ?? null,
    /**
     * @param {string} name
     * @param {unknown} value
     */
    learn(name, value) { if (me) { me.learned = { ...me.learned, [name]: value }; keep(); } },
    // whether the token Google gave lets the page add files to Drive, as far as the last one said
    writes: () => holds(DRIVE_FILE),
  };
}

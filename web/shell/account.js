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
import { everyPage, fetchOnline, multipart, touches } from "../storage/drive.js";
import { override } from "../formats/save_policy.js";
import { settle as afterQuiet } from "../base/pacing.js";
import { work } from "../base/pending.js";
import { redraw } from "../base/redrawn.js";
import { html } from "../base/dom.js";
import { signInAgain } from "./sign_in_again.js";
import { addTips } from "../base/tips.js";
/** @import { Guide, GuideDialog } from "./guide.js" */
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
/** @param {string} name */
const shot = (name) => new URL(`../guide-shots/${name}.webp`, import.meta.url).href;
const IFUNPLAY = "another app's screen, from ifunplay's help centre";
const UNVERIFIED = [
  { text: html`If Google says it hasn't verified this site, click <b>Advanced</b>.`, shot: shot("advanced"), from: IFUNPLAY },
  { text: html`Then click <b>Go to rauntruth.com (unsafe)</b> at the bottom.`, shot: shot("unsafe"), from: IFUNPLAY },
];
// a (?) saying where the log shows what the site asked of Drive (req/shell/report/drive-log)
const driveLogged = (/** @type {string} */ words) => html`<span class="help" tabindex="0" data-help="${words}">?</span>`;
/** @type {Guide} */
const SIGN_IN_GUIDE = {
  title: "Signing in with Google", logo: LOGO, go: "Open Google's window", wait: "Waiting for Google: follow these steps in Google's window.",
  steps: [
    { text: "Choose your Google account." },
    ...UNVERIFIED,
    { text: html`Tick every box, both Google Drive ones too, then click <b>Continue</b>. Without them, your Drive files do not open as you, and the site adds no files for you.${driveLogged("Every file and folder this site reads or changes in your Drive is listed by name in Log & usage, in the avatar menu: Timeline, Drive only.")}`,
      shot: shot("consent-read"), from: "Google's example screen, from developers.google.com, CC BY 4.0" },
    { text: html`One of them lets the site <b>see, edit, create and delete only the specific Google Drive files you use with this app</b>.`,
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
  title: "Saving over someone else's file", logo: LOGO, go: "Open Google's window", wait: "Waiting for Google: follow the step in Google's window.",
  steps: [{ text: html`Google needs your OK to let this site save over a file someone else in the study made. Select the files shown, then click <b>Select</b>.${driveLogged("Each file this site saves over is listed by name in Log & usage, in the avatar menu: Timeline, Drive only, with everything else it reads or changes in your Drive.")}` }],
};
// who is signed in on this device: {user: {name, email, picture}, token, until (ms), scopes (what the token may do,
// as Google listed it), fileId, changed, noted, learned}, changed the keys whose settings this device changed since Drive last
// had them, noted those of them the page wrote by itself, learned {name: what the page last learned from Google for this user under it}
// why renewing a sign-in flashes Google's window, as "Why the flicker?" says it (req/shell/account/flicker)
export const FLICKER_WHY = [
  "This site has no server: your Drive is reached only from your own browser, so your files and your Google access never pass through anyone else.",
  "Without a server, Google gives the site only a short-lived key to your Drive, good for one hour.",
  "A new key can only come from Google's own window, opened by one of your clicks, so it flashes open and closes by itself.",
];
export const SIGNED_IN = "rauntruth-google-sign-in";
// what the Storage tab calls that key
export const SIGNED_IN_LABEL = "Who is signed in with Google, Google's token for the hour, and what was last read from Drive as them: the studies they may open, their roles, each study's stage, settings and file ids";

// keys: the browser keys whose settings follow the user; applied(): runs once Drive's settings have replaced them;
// changed(): runs whenever who is signed in may have changed; guide: the guide to Google's windows (guide.js); watched(sending): told as
// each call to Google with the user's token begins, it returns what ends it, with the error it failed with if it did; owed(what): told
// as a save of the settings is first asked for, it returns what ends it once Drive has them or the save is given up; waits(what): told
// as work in the background begins to wait for the user to sign back in, it returns what ends the wait
/**
 * @param {{ keys: string[], menu: HTMLDetailsElement, clientId?: string, applied: () => void, changed?: () => void, renewed?: () => void, guide: GuideDialog, watched?: (sending: boolean) => (err?: unknown) => void, owed?: (what: string) => () => void, waits?: (what: string) => () => void }} deps
 */
export function account({ keys, menu, clientId = ((window.RAUNTRUTH_CONFIG && window.RAUNTRUTH_CONFIG.google) || {}).clientId || "", applied, changed = () => {}, renewed = () => {}, guide, watched = () => () => {}, owed = () => () => {}, waits = () => () => {} }) {
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (menu.querySelector(s));
  // waiting: {ok, fail} of a sign-in the popup is waiting on (req/shell/account/welcome)
  let me = read(), /** @type {TokenClient | null} */ client = null, /** @type {Promise<void> | null} */ script = null,
    /** @type {{ ok: (value?: unknown) => void, fail: (why?: string) => void } | null} */ waiting = null;
  // a save waits for a quiet spell, and is the page's work from the change that asked for it until it is in Drive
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
  const failed = (what) => (e) => { if (me) console.warn(`settings not ${what} Google Drive:`, e.message); };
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

  // a call to Google with the user's token: one run out, or refused, waits for the user to sign back in, and a refused call goes
  // once more (req/shell/drive/outcomes)
  /**
   * @param {string} url
   * @param {GoogleInit} [init]
   * @returns {Promise<Response>}
   */
  async function google(url, init = {}) {
    const token = async () => {
      const t = live() ? /** @type {SignedIn} */ (me).token : me?.user ? await wait(false, "your settings, kept in Drive") : null;
      if (!t) throw new Error("Signed out of Google");
      return t;
    };
    /** @param {string} t */
    const send = async (t) => {
      const end = watched(!!init.method && init.method !== "GET");
      try {
        const r = await fetchOnline(url, { ...init, headers: { ...init.headers, authorization: "Bearer " + t } });
        end(); touches.answered(url, init, r, FILE_NAME);
        return r;
      } catch (e) { end(e); throw e; }
    };
    let r = await send(await token());
    if (r.status === 401) { /** @type {SignedIn} */ (me).token = null; keep(); r = await send(await token()); }
    if (r.status === 401) { if (me) { me.token = null; keep(); } throw new Error("Google refused the token"); }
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
  /** @param {string} id @param {string} body @param {{ onEdited: Override }} _policy */
  const replaced = (id, body, _policy) => google(`${UPLOAD}/${id}?uploadType=media`, { method: "PATCH", headers: { "content-type": "application/json" }, body });
  // what Drive answers for a user who has since signed out, or been replaced, is theirs no more: nothing of it is kept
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
  // Drive's file replaces this device's settings, but for those this device changed since, which are saved over it, and
  // those the page wrote by itself, which are kept and wait for the next save; with no file, this device's start it
  /** @returns {Promise<void>} */
  async function sync(again = true) {
    const who = me, id = await fileId();
    if (!id) return save();
    let record;
    try { record = await (await google(`${FILES}/${id}?alt=media`)).json(); }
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
    if (first) { ready(); await guide.open(SIGN_IN_GUIDE); }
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
    await guide.open(SIGN_IN_GUIDE);
    try {
      await new Promise((ok, fail) => {
        answered("fail", "asked again");
        waiting = { ok: () => (holds(DRIVE_FILE) ? ok(undefined) : fail(new Error("the box was left unticked"))), fail: (/** @type {string | undefined} */ why) => fail(new Error(why)) };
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
  // its words written once, beside the offline mark a held control may already carry
  $("#sign-in").append("Sign in with Google…");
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
    kept: () => (me && me.user ? "Kept in your Google Drive, so they follow you to every device." : "Kept on this device only. Sign in with Google to keep them with you."),
    user: () => (me && me.user) || null,
    offered: !!clientId,
    // the user is reaching for Sign in: Google's script, so their click can ask at once
    preload() { if (clientId) ready(); },
    signIn, signOut, allow,
    // the picker on the files ids, after its guide: the ids the person picked, none where either was closed
    /** @param {string[]} ids */
    async permit(ids) {
      try { await work.asking(guide.open(PICK_GUIDE)); } catch { return []; }
      try { return await work.asking(pick({ ids, token: me?.token ?? "", key: ((window.RAUNTRUTH_CONFIG && window.RAUNTRUTH_CONFIG.google) || {}).apiKey || "", client: clientId })); }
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

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 24, title: "Settings that travel", text: "Sign in with Google and your settings follow you to any computer, kept in your own Google Drive.", needs: ["signed-out"], show: "#user-menu > summary", demo: "travel" },
  { n: 29, for: "owners", title: "Who is in a study", text: "Who sees a study, updates its images' common models or manages it is decided by sharing its Google Drive folder, shown in Study Setup under People & sharing; there is no other list.", link: { words: "Study Setup", opens: "#open-setup" }, demo: "sharing" },
]);

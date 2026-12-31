// What the store of a study's files needs of a Google sign-in, which hands it a token and knows no more of it: the permissions
// Google is asked for, the steps of the sign-in's guide that explain them, why renewing them flashes a window, and
// Google's picker, which gives the site its per-file permission. The sign-in takes all of it as its access (web/shell/account.js).
"use strict";
import { html } from "../../base/dom.js";
import { shot, IFUNPLAY } from "../../base/guide_shots.js";
/** @import { StoreAccess } from "../store_contract.js" */

// reads the user's Drive (req/shell/drive/credentials), and Google's per-file permission (req/shell/data/drive-access)
const READ = "https://www.googleapis.com/auth/drive.readonly";
const WRITE = "https://www.googleapis.com/auth/drive.file";
// a (?) saying where the log shows what the site asked of Drive (req/shell/report/drive-log)
const driveLogged = (/** @type {string} */ words) => html`<span class="help" tabindex="0" data-help="${words}">?</span>`;
const STEPS = [
  { text: html`Tick every box, both Google Drive ones too, then click <b>Continue</b>. Without them, your Drive files do not open as you, and the site adds no files for you.${driveLogged("Every file and folder this site reads or changes in your Drive is listed by name in Log & usage, in the avatar menu: Timeline, Drive only.")}`,
    shot: shot("consent-read"), from: "Google's example screen, from developers.google.com, CC BY 4.0" },
  { text: html`One of them lets the site <b>see, edit, create and delete only the specific Google Drive files you use with this app</b>.`,
    shot: shot("consent-file"), from: IFUNPLAY },
];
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
  steps: [{ text: html`Google needs your OK to let this site save over a file someone else in the study made. Select the files shown, then click <b>Select</b>.${driveLogged("Each file this site saves over is listed by name in Log & usage, in the avatar menu: Timeline, Drive only, with everything else it reads or changes in your Drive.")}` }],
};
// why renewing a sign-in flashes Google's window, as "Why the flicker?" says it (req/shell/account/flicker)
const FLICKER_WHY = [
  "This site has no server: your Drive is reached only from your own browser, so your files and your Google access never pass through anyone else.",
  "Without a server, Google gives the site only a short-lived key to your Drive, good for one hour.",
  "A new key can only come from Google's own window, opened by one of your clicks, so it flashes open and closes by itself.",
];

/** @type {StoreAccess} */
export const driveAccess = {
  read: READ, write: WRITE, steps: STEPS, why: FLICKER_WHY, pickGuide: PICK_GUIDE, pick,
  // what this device keeps of it beside the sign-in, as the Storage tab says it
  kept: "what was last read from Drive as them: the studies they may open, their roles, each study's stage, settings and file ids",
};

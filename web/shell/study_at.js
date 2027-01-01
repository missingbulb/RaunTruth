// The study an address names (req/shell/study/key-and-address), for both pages: one the site ships, by its id, or the one the
// settings file of any other root says it is (req/shell/study/code-entry), running the code of a study the site ships.
// A page finds it, asks whether it may be opened here, then opens it: until then the root's store is asked nothing.
// Where there is none to open the answer says which way, and the page has the words.
"use strict";
import { isListed, keyOf, rootOf } from "./study_key.js";
import { kept, keep, usable, valuesOf } from "./study_directory.js";
import { SETTINGS, codeOf } from "../storage/study_root.js";
import { complete } from "../storage/study_layout.js";
import { ok, refusalOf } from "../storage/outcomes.js";
/** @import { registry } from "../storage/systems.js" */
/** @import { Ok, Refusal } from "../storage/outcomes.js" */
/** @import { StudyJson } from "../study/study_contract.js" */
/** @import { Account } from "./account.js" */
/** @import { ListedStudy } from "./study_directory.js" */
/** @import { NetworkCalls } from "./network_calls.js" */

// a study found and not opened: id its key, root its root folder's link, none for a study with none, stage what its study.json says;
// shipped its study.json, for one the site ships, whose code is then its own
/** @typedef {{ id: string, root?: string, stage?: StudyJson["stage"], shipped?: StudyJson }} FoundStudy */
// the study as it comes in: the study.json of its code with what its folder fixes, under its own key and root
/** @typedef {ReturnType<typeof complete<StudyJson>> & { code: string }} OpenedStudy */
// the address names no study
/** @typedef {{ kind: "none" }} NoStudy */
// the root holds no study this site can run: it has no settings file, or one naming no code, or code the site does not ship
/** @typedef {{ kind: "unrunnable", why: "no-file" | "no-code" | "not-shipped" }} Unrunnable */
/** @typedef {Ok<FoundStudy> | NoStudy | Refusal} Found */
/** @typedef {Ok<OpenedStudy> | Unrunnable | Refusal} Opened */
// the code a root's settings file names, its id as the file has it
/** @typedef {Ok<string> | Unrunnable | Refusal} NamedCode */

/** @type {(why: Unrunnable["why"]) => Unrunnable} */
const unrunnable = (why) => ({ kind: "unrunnable", why });

/**
 * listed: the studies the site ships, once its list is read, empty where it could not be
 * @param {{ systems: ReturnType<typeof registry>, listed: () => Promise<readonly ListedStudy[]>, signIn: { of: (kind: string) => Pick<ReturnType<Account["of"]>, "signedIn"> }, calls: Pick<NetworkCalls, "during"> }} page
 */
export function studyFinder({ systems, listed, signIn, calls }) {
  // the study.json of a study the site ships, null where it ships none of that id. An id read from a store's file is looked for in
  // the site's list before it comes here, as it goes into the address asked for
  /** @param {string} id @returns {Promise<StudyJson | null>} */
  const described = async (id) => {
    const r = await calls.during("site", "the study", () => fetch(`../studies/${id}/study.json`));
    return r.ok ? r.json() : null;
  };
  /** @param {string} key whether the store of a root's key knows who asks */
  const known = (key) => { const at = rootOf(key, systems); return !!at && signIn.of(at.system.kind).signedIn(); };
  const unlisted = () => refusalOf(new Error("the list of the site's studies was not read"));

  // The study an address gives, by its id, its root's key or a link of its root, which costs a shipped study's study.json and
  // nothing else. Its id is the study's one key, which the address given may not be.
  /** @param {string} given @returns {Promise<Found>} */
  async function find(given) {
    if (isListed(given)) {
      try {
        const shipped = await described(given);
        return shipped ? ok({ id: given, root: shipped.root, stage: shipped.stage, shipped }) : { kind: "none" };
      } catch (e) { return refusalOf(e); }
    }
    const at = rootOf(given, systems);
    if (!at) return { kind: "none" };
    const all = await listed(), key = keyOf(at.system, at.id);
    // a shipped study's root taken for another would keep what is done there under a second key
    if (!all.length) return unlisted();
    const own = all.find((s) => { const of = systems.ofLink(s.root); return !!of && keyOf(of.system, of.link.id) === key; });
    return own ? find(own.id) : ok({ id: key, root: at.link });
  }

  // the code a root's settings file names, as the root's store says it now or has said it this visit
  /** @param {string} key @returns {Promise<NamedCode>} */
  async function codeIn(key) {
    const at = /** @type {NonNullable<ReturnType<typeof rootOf>>} */ (rootOf(key, systems)), store = systems.store(at.system);
    const inRoot = (/** @type {Ok<string | null> | Refusal} */ o) => o, answer = (/** @type {NamedCode} */ o) => o;
    // holds: id
    const file = await store.all(at.id).settle("study-at.root", {
      ok: (o) => inRoot(ok(o.value.find((f) => !f.folder && f.name === SETTINGS)?.id ?? null)),
      missing: (o) => inRoot(o),
      denied: (o) => inRoot(o),
      unknown: (o) => inRoot(o),
    });
    if (file.kind !== "ok") return file;
    if (file.value === null) return unrunnable("no-file");
    return store.file(file.value, SETTINGS).settle("study-at.settings", {
      ok: (o) => {
        try {
          const code = codeOf(JSON.parse(new TextDecoder().decode(o.value.bytes)));
          return answer(code === null ? unrunnable("no-code") : ok(code));
        } catch (e) { return answer(refusalOf(e)); }
      },
      // the root was there to list it
      missing: () => answer(unrunnable("no-file")),
      denied: (o) => answer(o),
      unknown: (o) => answer(o),
    });
  }

  // A study found, once it may be opened here: the code of any other root from this device's copy of its settings file, which moved()
  // holds to the file, or else from the file
  /** @param {FoundStudy} study @returns {Promise<Opened>} */
  async function open({ id, root, shipped }) {
    if (shipped) return ok({ ...complete(shipped, id), code: id });
    const all = await listed(), ships = (/** @type {string | undefined} */ code) => all.some((s) => s.id === code);
    if (!all.length) return unlisted();
    // what the copy says of it stands until its settings file is read, as the code's study.json speaks of another root
    let { code, signedIn: _, ...said } = usable(kept(), known)[id] ?? {};
    if (!code || !ships(code)) {
      const named = await codeIn(id);
      if (named.kind !== "ok") return named;
      code = named.value;
      if (!ships(code)) return unrunnable("not-shipped");
    }
    try {
      const json = await described(code);
      return json ? ok({ ...complete(json, code), ...said, id, code, root }) : refusalOf(new Error(`the site did not give its study "${code}"`));
    } catch (e) { return refusalOf(e); }
  }

  // Whether the settings file of the study on show, as the page has now read it (doc, null where it did not), names other code than
  // the study came in with; the device's copy is then put right, for the page to find and open the study again. A shipped study's
  // code is its own.
  /** @param {Pick<OpenedStudy, "id" | "code">} study @param {unknown} doc */
  function moved({ id, code }, doc) {
    if (!doc || isListed(id)) return false;
    const values = valuesOf(doc);
    if (values.code === code) return false;
    keep({ ...kept(), [id]: { ...values, signedIn: known(id) } });
    return true;
  }
  return { find, open, moved };
}

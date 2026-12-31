// The places a person's settings are at, for tests that carry them from one to another with no page: the clouds of the accounts,
// one file each, and the computers, each with a browser's store and a clock of its own. A computer does with the page's own rules
// (web/shell/settings_files.js) what the page's sign-in does with them: reads the account's file, puts the question where one is
// owed, writes the file, and shows the settings.
//   const w = places();                       w.clouds: account key -> its file's text
//   const c = w.computer({ clock });          clock: how far its clock is off (ms)
//   c.signsIn(who, answer);                   answer: "none", or the email of the one of those asked about to join, "" for this computer's own,
//                                         "anyone" for the first with an account
//   c.asked                                   what the last sign-in asked: null, or the emails of each person offered
//   c.sets(key, value); c.signsOut(); c.sees(key); c.parts(who); c.joins(answer); c.offline = true
import { FOLLOWS, APART, QUIET } from "../web/base/follows.js";
import { settingsFiles, keyOf } from "../web/shell/settings_files.js";

export const account = (kind, email) => ({ kind, id: kind === "google" ? null : "id-" + email, email });

export function places() {
  const clouds = new Map();
  let time = Date.parse("2027-01-01T08:00:00Z");
  return {
    clouds,
    passes: (ms) => { time += ms; },
    computer({ clock = 0, holds = {} } = {}) {
      const kept = new Map(Object.entries(holds));
      const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) };
      const files = settingsFiles({ keys: FOLLOWS, apart: APART, quiet: QUIET, storage, now: () => (time += 1000) + clock });
      let me = null, changed = [];
      files.start(null);
      const pick = (offered, answer) => {
        if (answer === "none" || answer === undefined) return null;
        if (answer === "anyone") return offered.find((o) => o.accounts.length)?.id ?? null;
        const p = offered.find((o) => (answer === "" ? !o.accounts.length : o.accounts.some((a) => a.email === answer)));
        if (!p) throw new Error(`nobody offered is ${answer || "this computer"}: ${JSON.stringify(offered)}`);
        return p.id;
      };
      const save = () => { if (c.offline || !me) return; clouds.set(keyOf(me), files.body(me)); changed = []; };
      const sync = (answer) => {
        if (c.offline) return;
        const text = clouds.get(keyOf(me)), met = files.met(me, text ? JSON.parse(text) : null, { changed });
        c.asked = met.ask && met.ask.map((p) => p.accounts.map((a) => a.email));
        if (met.ask) files.join(me, pick(met.ask, answer));
        if (met.ask || met.writes) save();
        files.wear(me);
      };
      const c = {
        kept, files, asked: null, offline: false,
        signsIn(who, answer) { me = who; changed = []; sync(answer); files.wear(me); return c; },
        syncs() { sync(); return c; },
        signsOut() { me = null; files.wear(null); return c; },
        sets(k, v) { storage.setItem(k, v); files.changed(me, k, true); if (me) { changed = [...new Set([...changed, k])]; save(); } return c; },
        sees: (k) => storage.getItem(k),
        parts(who) { files.part(me, files.joinedTo(me).find((p) => (who ? p.accounts[0]?.email === who.email : !p.accounts.length)).id); save(); files.wear(me); return c; },
        joins(answer) { files.join(me, pick(files.offered(me), answer)); save(); files.wear(me); return c; },
        with: () => files.joinedTo(me).map((p) => p.accounts[0]?.email ?? ""),
      };
      return c;
    },
  };
}

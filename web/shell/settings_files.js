// The settings of everyone who uses this computer, and which of their accounts are one person's (req/shell/account/settings-carried). What
// each account changed is kept apart, in a layer of its own, with the time of each change; accounts joined as one person's read the newest
// change of any of them, or for a key whose copies merge, all of their changes. Joining so mixes nothing: parting two accounts gives each
// back what it had, whatever was changed since. The file in an account's cloud holds the layers of the accounts joined to it, so the next
// computer knows them as joined. Here is every rule of it, with no page and no network: who is signed in and how their file is reached is the caller's (account.js).
"use strict";

// an account, as its settings name it: its company, its id there, and the email to show
/** @typedef {{ kind: string, id?: string | null, email: string }} Who */
// what one account changed: each setting's value, none where it was unset, and when it was changed (ms), none where that is
// not known; person: when the person last changed one themselves; here: whether they signed in on this computer;
// out: taken out of an account's settings here; taken: of this computer's own settings, the copy an account took last
/** @typedef {{ who: Who | null, values: Record<string, string>, at: Record<string, number>, person?: number, here?: boolean, out?: boolean, taken?: string }} Layer */
// two accounts said to be one person's, or no longer, and when
/** @typedef {{ on: boolean, at: number }} Link */
/** @typedef {{ layers: Record<string, Layer>, links: Record<string, Link> }} Files */
// one person's settings, as they are offered or listed: whose, none for this computer's own; at: when they last changed
// them, null where that is not known
/** @typedef {{ id: string, accounts: Who[], at: number | null }} Person */
/** @typedef {{ getItem(k: string): string | null, setItem(k: string, v: string): void, removeItem(k: string): void }} Keeps */
// How the copies of a setting are put together where each of its changes is to be kept, not the newest copy alone; it says itself when each
// part of it changed. of: two copies as one, the same whatever the order; own: what a copy says that none of the others does; settled: a
// copy without what it need not remember, given the others at hand
/** @typedef {{ of: (a: string | undefined, b: string | undefined) => string, own: (v: string | undefined, others: (string | undefined)[]) => string, settled: (v: string | undefined, others: (string | undefined)[], now: number) => string }} Copies */

export const SETTINGS_FILES = "rauntruth-settings-files";
// where a file in a cloud says whose settings it holds, beside the settings themselves, which a page from before this reads
export const WHOSE = "rauntruth-settings";
// the layer of whoever uses this computer signed out, and of a copy of it that an account took
const HERE = "here", COPY = "copy:";

/** @param {Who} who */
export const keyOf = (who) => `${who.kind}:${who.id || who.email.toLowerCase()}`;
const pair = (/** @type {string} */ a, /** @type {string} */ b) => [a, b].sort().join("|");

/**
 * keys: the settings that follow a person; apart: those of them that are one account's, never another's it is joined to; quiet: those
 * the page writes by itself, which make nobody's settings worth offering; merged: those whose copies merge, and how
 * @param {{ keys: readonly string[], apart: readonly string[], quiet: readonly string[], merged?: Partial<Record<string, Copies>>, storage: Keeps, now?: () => number }} deps
 */
export function settingsFiles({ keys, apart, quiet, merged = {}, storage, now = Date.now }) {
  /** @returns {Files | null} */
  const kept = () => { try { const f = JSON.parse(storage.getItem(SETTINGS_FILES) ?? "null"); return f?.layers ? { links: {}, ...f } : null; } catch { return null; } };
  // private mode keeps them for this page alone
  /** @type {Files} */
  let last = { layers: {}, links: {} };
  const read = () => (last = kept() ?? last);
  /** @param {Files} files */
  const keep = (files) => { last = files; try { storage.setItem(SETTINGS_FILES, JSON.stringify(files)); } catch { /* no storage */ } };
  const worn = () => {
    /** @type {Record<string, string>} */
    const out = {};
    for (const k of keys) { try { const v = storage.getItem(k); if (v !== null) out[k] = v; } catch { /* no storage */ } }
    return out;
  };

  // the accounts joined to one, itself among them
  /** @param {Files} files @param {string} me */
  function joined({ links }, me) {
    const all = [me];
    for (const a of all) for (const [p, l] of Object.entries(links)) {
      const ends = p.split("|");
      if (l.on && ends.includes(a)) for (const b of ends) if (!all.includes(b)) all.push(b);
    }
    return all.sort();
  }
  // when a setting was last changed by any of the accounts, 0 for never
  /** @param {Files} files @param {readonly string[]} of @param {string} k */
  const newest = (files, of, k) => Math.max(0, ...of.map((a) => files.layers[a]?.at[k] ?? 0));
  // what the layers of the other accounts joined to one hold of a setting
  /** @param {Files} files @param {string} id @param {string} k */
  const beside = (files, id, k) => joined(files, id).flatMap((a) => (a !== id && files.layers[a] ? [files.layers[a].values[k]] : []));
  // the settings an account reads
  /** @param {Files} files @param {string} me */
  function seen(files, me) {
    const all = joined(files, me);
    /** @type {Record<string, string>} */
    const out = {};
    for (const k of keys) {
      const copies = merged[k];
      if (copies) {
        const have = all.flatMap((a) => files.layers[a]?.values[k] ?? []);
        if (have.length) out[k] = have.reduce((/** @type {string | undefined} */ a, b) => copies.of(a, b), undefined) ?? "";
        continue;
      }
      const of = (apart.includes(k) ? [me] : all).map((a) => files.layers[a]).filter((l) => l && (k in l.values || k in l.at));
      const at = Math.max(...of.map((l) => l.at[k] ?? 0)), v = of.find((l) => (l.at[k] ?? 0) === at)?.values[k];
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  // whether a person changed any of it, so that it is worth offering
  /** @param {Layer} l */
  const touched = (l) => !!l.person || Object.keys(l.values).some((k) => !quiet.includes(k));
  /** @param {Files} files @param {string} id @returns {Person} */
  function person(files, id) {
    const all = joined(files, id).map((a) => files.layers[a]).filter((l) => !!l);
    return { id, accounts: all.flatMap((l) => l.who ?? []), at: Math.max(0, ...all.map((l) => l.person ?? 0)) || null };
  }
  // everyone with settings here an account is not joined to, once each: whoever signed in here, and whoever was taken out here
  /** @param {Files} files @param {string} me */
  function others(files, me) {
    const with_ = joined(files, me), done = new Set(with_);
    /** @type {string[]} */
    const out = [];
    for (const [id, l] of Object.entries(files.layers)) {
      if (done.has(id) || (!l.here && !l.out)) continue;
      const all = joined(files, id);
      for (const a of all) done.add(a);
      // this computer's own, once taken as theirs, is not offered them again
      if (id === HERE && l.taken && with_.includes(l.taken)) continue;
      if (all.some((a) => files.layers[a] && touched(files.layers[a]))) out.push(id);
    }
    return out.sort((a, b) => Number(a === HERE) - Number(b === HERE) || (person(files, b).at ?? 0) - (person(files, a).at ?? 0));
  }
  const empty = (/** @type {Who | null} */ who = null) => /** @type {Layer} */ ({ who, values: {}, at: {} });
  /** @param {Files} files @param {string} id @param {Who | null} [who] */
  const layerOf = (files, id, who = null) => (files.layers[id] ??= empty(who));
  // whose settings the page shows: the account's once it is known here, else this computer's own
  /** @param {Files} files @param {Who | null} who */
  const shown = (files, who) => (who && files.layers[keyOf(who)]?.here ? keyOf(who) : HERE);
  /** @param {Files} files @param {string} id @param {string} k @param {string | undefined} v @param {number} at */
  function put(files, id, k, v, at) {
    const l = layerOf(files, id), copies = merged[k];
    // the page shows every joined account's: the layer keeps what is its own, so that parting them gives each back what it had
    if (copies) { l.values[k] = copies.of(l.values[k], copies.own(v, beside(files, id, k))); return; }
    if (v === undefined) delete l.values[k]; else l.values[k] = v;
    // after every change known of, so a clock behind another computer's does not lose it
    l.at[k] = Math.max(at, newest(files, joined(files, id), k) + 1);
  }
  // what an account's layer need not remember any more, forgotten; whether there was any
  /** @param {Files} files @param {string} id */
  function settle(files, id) {
    let any = false;
    for (const [k, copies] of Object.entries(merged)) {
      const l = files.layers[id], was = l?.values[k];
      if (!copies || was === undefined) continue;
      l.values[k] = copies.settled(was, beside(files, id, k), now());
      any ||= l.values[k] !== was;
    }
    return any;
  }
  // two people's accounts, all of them, said to be one's or not
  /** @param {Files} files @param {string[]} as @param {string[]} bs @param {boolean} on */
  function link(files, as, bs, on) {
    for (const a of as) for (const b of bs) if (a !== b) { const p = pair(a, b); files.links[p] = { on, at: Math.max(now(), (files.links[p]?.at ?? 0) + 1) }; }
  }
  // the layers of nobody who signed in here, nor joined to anybody who did, are not this computer's to keep; one taken out here is, to be put back
  /** @param {Files} files */
  function tidy(files) {
    for (const id of Object.keys(files.layers)) if (!joined(files, id).some((a) => files.layers[a]?.here || files.layers[a]?.out)) delete files.layers[id];
  }

  // a file's own say of whose settings it holds, its account's old name put right (an email changed at its company)
  /** @param {Record<string, unknown>} doc @param {string} me @returns {Files | null} */
  function said(doc, me) {
    const f = /** @type {(Partial<Files> & { of?: string }) | undefined} */ (doc[WHOSE]);
    if (!f?.layers || typeof f.layers !== "object") return null;
    const name = (/** @type {string} */ a) => (a === f.of ? me : a);
    return {
      layers: Object.fromEntries(Object.entries(f.layers).map(([a, l]) => [name(a), { who: l.who ?? null, values: { ...l.values }, at: { ...l.at }, ...(l.person ? { person: l.person } : {}) }])),
      links: Object.fromEntries(Object.entries(f.links ?? {}).map(([p, l]) => { const [a, b] = p.split("|"); return [pair(name(a), name(b)), l]; })),
    };
  }

  // the settings on the page's keys, put to the ones of whoever it shows; whether any differs
  /** @param {Files} files @param {Who | null} who */
  function wear(files, who) {
    const was = worn(), is = seen(files, shown(files, who));
    for (const k of keys) { try { if (k in is) storage.setItem(k, is[k]); else storage.removeItem(k); } catch { /* no storage */ } }
    return keys.some((k) => was[k] !== is[k]);
  }

  return {
    // the page's start: a computer from before this keeps what it held as whoever's it was, and a setting written past this is taken as
    // theirs too
    /** @param {Who | null} who */
    start(who) {
      const files = kept();
      if (!files) {
        const id = who ? keyOf(who) : HERE;
        keep({ layers: { [HERE]: { ...empty(), here: true }, [id]: { who, values: worn(), at: {}, here: true } }, links: {} });
        return;
      }
      const id = shown(files, who), is = seen(files, id), on = worn(), odd = keys.filter((k) => is[k] !== on[k]);
      for (const k of odd) put(files, id, k, on[k], now());
      // an account's waits for its file to be met, which may hold more
      const forgot = id === HERE && settle(files, id);
      if (!odd.length && !forgot) return;
      keep(files);
      // a setting whose copies merge may now hold more than the page wrote of it, or less
      wear(files, who);
    },
    /** @param {Who} who */
    known: (who) => !!read().layers[keyOf(who)]?.here,
    // settings the page just wrote, by the person's hand or by itself
    /** @param {Who | null} who @param {string} k @param {boolean} byHand */
    changed(who, k, byHand) {
      const files = read(), id = shown(files, who);
      let v; try { v = storage.getItem(k) ?? undefined; } catch { /* no storage */ }
      put(files, id, k, v, now());
      const l = files.layers[id];
      l.here = true;
      if (byHand) l.person = Math.max(now(), l.person ?? 0);
      keep(files);
    },
    // The account's file read, null where it has none: what is newer there taken. changed and noted: the settings this computer has not
    // saved yet, by the person's hand and by the page's, kept over the file's. ask: the people here one of whom this may be, for them to say, nothing
    // of theirs shown or to be written till then; null where it is known. writes: whether the file lacks something it is to have.
    /** @param {Who} who @param {Record<string, unknown> | null} doc @param {{ changed?: readonly string[], noted?: readonly string[] }} [unsaved] @returns {{ ask: Person[] | null, writes: boolean }} */
    met(who, doc, { changed = [], noted = [] } = {}) {
      const files = read(), me = keyOf(who), was = !!files.layers[me]?.here, on = worn(), unsaved = was ? [...changed, ...noted] : [];
      const mine = layerOf(files, me, who);
      mine.who = who;
      const there = doc && said(doc, me);
      if (there) {
        for (const [p, l] of Object.entries(there.links)) { const o = files.links[p]; if (!o || l.at > o.at || (l.at === o.at && !l.on)) files.links[p] = l; }
        for (const [id, l] of Object.entries(there.layers)) {
          const o = layerOf(files, id, l.who);
          for (const k of keys) {
            const copies = merged[k];
            if (copies) { if (k in l.values) o.values[k] = copies.of(o.values[k], l.values[k]); continue; }
            const a = l.at[k], b = o.at[k];
            // of two whose time is not known, the account's own file says
            if (a !== undefined ? b === undefined || a > b : b === undefined && (id === me || !(k in o.values))) {
              if (k in l.values) o.values[k] = l.values[k]; else delete o.values[k];
              if (a !== undefined) o.at[k] = a;
            }
          }
          if (l.person) o.person = Math.max(l.person, o.person ?? 0);
        }
      } else if (doc) {
        // a file from before this, or written since by a page from before this, which names nobody: it is the account's, and as new as any
        const is = was ? seen(files, me) : {};
        for (const k of keys) {
          const v = typeof doc[k] === "string" ? /** @type {string} */ (doc[k]) : undefined, copies = merged[k];
          if (copies) { if (v !== undefined) mine.values[k] = copies.of(mine.values[k], v); continue; }
          if (unsaved.includes(k) || v === is[k]) continue;
          if (newest(files, joined(files, me), k)) put(files, me, k, v, now()); else if (v === undefined) delete mine.values[k]; else mine.values[k] = v;
        }
      }
      // where copies merge, the change is in the account's layer already, and nothing of the file's took its place
      for (const k of unsaved) if (!merged[k]) put(files, me, k, on[k], mine.at[k] ?? now());
      const all = joined(files, me);
      if (!was && !all.some((a) => a !== me && files.layers[a]?.here)) {
        const offered = others(files, me).filter((id) => !joined(files, id).some((a) => files.links[pair(a, me)]?.on === false));
        if (offered.length) { keep(files); return { ask: offered.map((id) => person(files, id)), writes: false }; }
        // a new account starts with what the page had written by itself here
        if (!doc) { const h = files.layers[HERE]; if (h) { mine.values = { ...h.values }; mine.at = { ...h.at }; } }
      }
      mine.here = true;
      for (const a of all) settle(files, a);
      tidy(files);
      keep(files);
      const old = /** @type {Files} */ (there ?? { layers: {}, links: {} });
      // of a setting whose copies merge, whether the file lacks anything of an account's: not where it only remembers longer than it need
      const lacks = (/** @type {string} */ id) => Object.entries(merged).some(([k, copies]) => {
        const has = old.layers[id]?.values[k], is = files.layers[id]?.values[k];
        return copies && is !== undefined && copies.settled(is, beside(files, id, k), now()) !== copies.settled(has, beside(files, id, k), now());
      });
      const newer = all.some((id) => files.layers[id] && Object.entries(files.layers[id].at).some(([k, at]) => at > (old.layers[id]?.at[k] ?? 0)
        && !(id === me ? noted.includes(k) && !changed.includes(k) : quiet.includes(k) || apart.includes(k))))
        || Object.entries(files.links).some(([p, l]) => p.split("|").some((a) => all.includes(a)) && l.at > (old.links[p]?.at ?? 0));
      return { ask: null, writes: !doc || !!changed.length || newer || all.some(lacks) };
    },
    // the person's answer: the one of those offered they are, or null for none, the account then on its own
    /** @param {Who} who @param {string | null} id */
    join(who, id) {
      const files = read(), me = keyOf(who), mine = layerOf(files, me, who);
      mine.here = true;
      if (id !== null && files.layers[id]) {
        let from = joined(files, id);
        if (id === HERE) {
          // whoever is next here signed out goes on changing this computer's own, so the account takes it as it is now
          const copy = COPY + now().toString(36), h = files.layers[HERE];
          files.layers[copy] = { who: null, values: { ...h.values }, at: { ...h.at }, ...(h.person ? { person: h.person } : {}) };
          h.taken = copy;
          for (const k of apart) { const c = files.layers[copy]; if (!(k in mine.values) && k in c.values) mine.values[k] = c.values[k]; delete c.values[k]; delete c.at[k]; }
          from = [copy];
        }
        const to = joined(files, me);
        // of two whose time is not known, the one the person chose
        for (const a of from) for (const k of Object.keys(files.layers[a]?.values ?? {})) {
          if (!merged[k] && !(k in files.layers[a].at) && !apart.includes(k) && !newest(files, to, k)) files.layers[a].at[k] = now();
        }
        link(files, to, from, true);
      }
      keep(files);
    },
    // one of those joined to the account taken out: each has again what it changed itself
    /** @param {Who} who @param {string} id */
    part(who, id) {
      const files = read(), all = joined(files, keyOf(who));
      link(files, [id], all, false);
      if (files.layers[id]) files.layers[id].out = true;
      tidy(files);
      keep(files);
    },
    // those joined to the account, each apart; at: for a copy of this computer's own settings, when it was taken
    /** @param {Who} who @returns {Person[]} */
    joinedTo(who) {
      const files = read(), me = keyOf(who);
      return joined(files, me).filter((a) => a !== me && files.layers[a]).map((id) => ({ id, accounts: files.layers[id].who ? [/** @type {Who} */ (files.layers[id].who)] : [],
        at: id.startsWith(COPY) ? parseInt(id.slice(COPY.length), 36) : files.layers[id].person ?? null }));
    },
    // everyone here the account may still be joined to
    /** @param {Who | null} who @returns {Person[]} */
    offered(who) { const files = read(); return others(files, who ? keyOf(who) : "").filter((id) => who || id !== HERE).map((id) => person(files, id)); },
    // one person's settings gone from this computer; those in their cloud stay
    /** @param {string} id */
    forget(id) {
      const files = read();
      for (const a of joined(files, id)) delete files.layers[a];
      layerOf(files, HERE).here = true;
      keep(files);
    },
    // what the account's file is to hold: the settings it reads, and whose they are
    /** @param {Who} who */
    body(who) {
      const files = read(), me = keyOf(who), all = joined(files, me);
      const layers = Object.fromEntries(all.filter((a) => files.layers[a]).map((a) => {
        const { here: _, out: __, ...l } = files.layers[a], leave = (/** @type {Record<string, unknown>} */ o) => Object.fromEntries(Object.entries(o).filter(([k]) => a === me || !apart.includes(k)));
        return [a, { ...l, values: leave(l.values), at: leave(l.at) }];
      }));
      const links = Object.fromEntries(Object.entries(files.links).filter(([p]) => p.split("|").some((a) => all.includes(a))));
      return JSON.stringify({ ...seen(files, me), [WHOSE]: { of: me, layers, links } });
    },
    // the page's keys put to whoever is signed in, or to this computer's own; whether any setting differs
    /** @param {Who | null} who */
    wear: (who) => wear(read(), who),
    worn,
  };
}

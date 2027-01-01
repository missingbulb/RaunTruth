// Every way a person's settings are carried between computers and clouds (req/shell/account/settings-carried), under Node: which
// settings are seen, and what is asked, whatever computers, companies, accounts and people there are, and in whatever order they sign
// in. The grids go through every order there is and hold each sign-in against a model that knows only who has heard of which change.
// So too the list of studies, whose copies merge (req/shell/study/own-list), and when the page's sign-in saves it.
//   node web-tests/settings_carried_cases.mjs [GROUP]    the groups whose name begins so; none: all but the list's and the unsupported ones
import { check } from "./checks.mjs";
import { places, account } from "./settings_places.mjs";
import { WHOSE, SETTINGS_FILES, keyOf, settingsFiles } from "../web/shell/settings_files.js";
import { FOLLOWS, APART, QUIET, THEME, MOTION, KEYS_SIZE, RECENT, SEEN_VERSION, STUDIES } from "../web/base/follows.js";
import { COPIES, added, listed, removed } from "../web/shell/study_list.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const is = (was, want, what) => check(same(was, want), what, { was, want });
const dana = { g: account("google", "dana@gmail.example"), d: account("dropbox", "dana@home.example"), m: account("microsoft", "dana@lab.example"), g2: account("google", "dana@old.example") };
const eli = { g: account("google", "eli@gmail.example"), d: account("dropbox", "eli@home.example") };
const every = (of, n) => (n ? every(of, n - 1).flatMap((v) => of.map((x) => [...v, x])) : [[]]);

// who has heard of what: a change and a joining each reach a place only by a sign-in there
class Model {
  heard = new Map(); used = new Map(); all = [];
  at(place) { if (!this.heard.has(place)) this.heard.set(place, { ops: new Set(), links: new Set() }); return this.heard.get(place); }
  here(c) { if (!this.used.has(c)) this.used.set(c, new Set()); return this.used.get(c); }
  joined(k, a) { const all = [a]; for (const x of all) for (const l of k.links) { const [p, q] = l.split("|"); for (const y of p === x ? [q] : q === x ? [p] : []) if (!all.includes(y)) all.push(y); } return all; }
  // one person's sign-in, who says yes to whatever is asked: whether anything is
  signsIn(c, a) {
    const k = this.at(c), cloud = this.at("cloud " + a), here = this.here(c);
    for (const o of cloud.ops) k.ops.add(o);
    for (const l of cloud.links) k.links.add(l);
    const known = [...here].filter((x) => this.joined(k, a).includes(x)).length;
    const asked = !known && [...here].some((x) => [...k.ops].some((o) => this.joined(k, x).includes(o.by)));
    if (asked) for (const x of here) k.links.add([a, x].join("|"));
    here.add(a);
    this.saves(c, a);
    return asked;
  }
  saves(c, a) {
    const k = this.at(c), mine = this.joined(k, a), cloud = this.at("cloud " + a);
    cloud.ops = new Set([...k.ops].filter((o) => mine.includes(o.by)));
    cloud.links = new Set([...k.links].filter((l) => l.split("|").some((x) => mine.includes(x))));
  }
  sets(c, a, key, value) { const o = { by: a, key, value, n: this.all.length }; this.all.push(o); this.at(c).ops.add(o); this.saves(c, a); }
  sees(c, a, key) { const k = this.at(c), mine = this.joined(k, a); return [...k.ops].filter((o) => o.key === key && mine.includes(o.by)).sort((x, y) => y.n - x.n)[0]?.value ?? null; }
  newest(key) { return this.all.filter((o) => o.key === key).at(-1)?.value ?? null; }
}

// one person's every order of sign-ins over the computers and accounts, a setting changed at each: what each sign-in shows and asks
function onePerson(accounts, computers, visits) {
  let orders = 0, wrong = null, behind = 0, seen = 0;
  for (const order of every(computers.flatMap((c) => accounts.map((a) => [c, a])), visits)) {
    const w = places(), at = new Map(computers.map((c) => [c, w.computer()])), model = new Model();
    orders++;
    order.forEach(([c, a], n) => {
      const pc = at.get(c), key = n % 2 ? MOTION : THEME, here = pc.files.offered(null).flatMap((p) => p.accounts.map((x) => x.email));
      const asked = model.signsIn(c, keyOf(a));
      pc.signsIn(a, here[0]);
      for (const k of [THEME, MOTION]) {
        const was = pc.sees(k), want = model.sees(c, keyOf(a), k);
        seen++;
        if (want !== model.newest(k)) behind++;
        if (was !== want || !!pc.asked !== asked) wrong ??= { order: order.slice(0, n + 1).map(([x, y]) => `${x} ${y.kind}`), k, was, want, asked: pc.asked, wanted: asked };
      }
      pc.sets(key, `${key} ${n}`); model.sets(c, keyOf(a), key, `${key} ${n}`);
      pc.signsOut();
    });
  }
  return { orders, wrong, behind, seen };
}

const DAY = 24 * 3600e3;
// places whose computers merge the copies of the list of studies, as the page has it, all on one clock but for a computer's own error;
// saves: how many times a file was written. A computer besides opens(study), removes(study), lists()
function listPlaces() {
  const w = places();
  let time = Date.parse("2027-01-01T08:00:00Z");
  const all = { ...w, saves: 0, now: () => (time += 1000), passes(ms) { time += ms; }, computer({ clock = 0 } = {}) {
    const c = w.computer(), k = c.kept, now = () => all.now() + clock;
    const storage = { getItem: (key) => k.get(key) ?? null, setItem: (key, v) => void k.set(key, String(v)), removeItem: (key) => void k.delete(key) };
    const files = settingsFiles({ keys: FOLLOWS, apart: APART, quiet: QUIET, merged: { [STUDIES]: COPIES }, storage, now });
    // the page writes the list by itself, whoever set it off
    Object.assign(c.files, files, { changed: (who, key, byHand) => files.changed(who, key, byHand && key !== STUDIES) });
    const lists = () => listed(c.sees(STUDIES)), write = (v) => { if (v !== c.sees(STUDIES)) c.sets(STUDIES, v); return c; };
    return Object.assign(c, { lists, opens: (study) => write(added(c.sees(STUDIES), study, now())), removes: (study) => write(removed(c.sees(STUDIES), study, now())) });
  } };
  const set = w.clouds.set.bind(w.clouds);
  w.clouds.set = (a, text) => { all.saves++; return set(a, text); };
  return all;
}
// what an account's own layer says of the list, in its file
const listIn = (w, who) => JSON.parse(fileOf(w, who)[WHOSE].layers[keyOf(who)].values[STUDIES] ?? "{}");

// one of the settings the page reads, as a file from before the settings named anyone holds it
const older = (w, who, doc) => w.clouds.set(keyOf(who), JSON.stringify(doc));
const fileOf = (w, who) => JSON.parse(w.clouds.get(keyOf(who)));

const GROUPS = {
  "one person, every order": () => {
    for (const [what, accounts, computers, visits, most] of [
      ["one account on three computers", [dana.g], ["home", "lab", "laptop"], 6, 729],
      ["two companies on one computer", [dana.g, dana.d], ["home"], 7, 128],
      ["two companies on two computers", [dana.g, dana.d], ["home", "lab"], 5, 1024],
      ["two accounts of one company on two computers", [dana.g, dana.g2], ["home", "lab"], 5, 1024],
      ["three companies on two computers", [dana.g, dana.d, dana.m], ["home", "lab"], 4, 1296],
      ["two companies on three computers", [dana.g, dana.d], ["home", "lab", "laptop"], 4, 1296],
    ]) {
      const { orders, wrong } = onePerson(accounts, computers, visits);
      check(orders === most && !wrong, `${what}: in each of ${orders} orders of ${visits} sign-ins, each shows the newest change that has reached it and asks only of an account not known there`, { orders, wrong });
    }
    const alone = onePerson([dana.g], ["home", "lab"], 6), pair = onePerson([dana.g, dana.d], ["home"], 6);
    check(!alone.behind && !pair.behind, "one account on any computers, or any accounts on one computer, always show the newest change of all", { alone, pair });
  },

  "several people on one computer": () => {
    const people = [dana.g, eli.g, account("dropbox", "fay@home.example"), account("dropbox", "gil@home.example")];
    let orders = 0, wrong = null;
    for (const n of [2, 3, 4]) for (const order of every(people.slice(0, n), n === 4 ? 4 : 5)) {
      const w = places(), pc = w.computer(), mine = new Map(), met = new Set();
      orders++;
      pc.sets(THEME, "whoever is here");
      order.forEach((a, k) => {
        pc.signsIn(a, "none");
        const want = mine.get(a) ?? null, others = met.has(a) ? null : 1 + met.size;
        if (pc.sees(THEME) !== want || (pc.asked?.length ?? null) !== others) wrong ??= { order: order.map((x) => x.email), k, was: pc.sees(THEME), want, asked: pc.asked };
        met.add(a);
        pc.sets(THEME, `${a.email} ${k}`); mine.set(a, `${a.email} ${k}`);
        if (w.clouds.get(keyOf(a)).includes("whoever") || order.some((x) => x !== a && w.clouds.get(keyOf(a)).includes(x.email))) wrong ??= { order, k, leaked: w.clouds.get(keyOf(a)) };
        pc.signsOut();
        if (pc.sees(THEME) !== "whoever is here") wrong ??= { order, k, out: pc.sees(THEME) };
      });
    }
    check(orders > 500 && !wrong, `${orders} orders of up to four people who say they are nobody else: each sees their own settings alone, is asked once, and their file names no other`, { orders, wrong });
  },

  "what is asked": () => {
    // each: what this computer holds, whether the account has a file, and the answer; then who is offered, and the theme seen
    const HERE = "", own = "own", there = "cloud";
    for (const [what, { signedOut, other, cloud, answer }, asked, theme] of [
      ["an untouched computer, no file", {}, null, null],
      ["an untouched computer, a file", { cloud: 1 }, null, there],
      ["settings of nobody signed in, no file, taken", { signedOut: 1, answer: HERE }, [[]], own],
      ["settings of nobody signed in, no file, not taken", { signedOut: 1, answer: "none" }, [[]], null],
      ["settings of nobody signed in, a file, taken: they are the newer", { signedOut: 1, cloud: 1, answer: HERE }, [[]], own],
      ["settings of nobody signed in, a file, not taken", { signedOut: 1, cloud: 1, answer: "none" }, [[]], there],
      ["another account's, no file, joined", { other: 1, answer: dana.g.email }, [[dana.g.email]], "other"],
      ["another account's, no file, not joined", { other: 1, answer: "none" }, [[dana.g.email]], null],
      ["another account's, a file, joined: they are the newer", { other: 1, cloud: 1, answer: dana.g.email }, [[dana.g.email]], "other"],
      ["another account's, a file, not joined", { other: 1, cloud: 1, answer: "none" }, [[dana.g.email]], there],
      ["both, the newest first, no file, the other account's joined", { signedOut: 1, other: 1, answer: dana.g.email }, [[dana.g.email], []], "other"],
      ["both, a file, neither", { signedOut: 1, other: 1, cloud: 1, answer: "none" }, [[dana.g.email], []], there],
    ]) {
      const w = places(), pc = w.computer();
      if (cloud) w.computer().signsIn(dana.d).sets(THEME, there);
      if (signedOut) pc.sets(THEME, own);
      if (other) pc.signsIn(dana.g, "none").sets(THEME, "other").signsOut();
      pc.signsIn(dana.d, answer);
      is([pc.asked, pc.sees(THEME)], [asked, theme], what);
      pc.signsOut().signsIn(dana.d);
      is([pc.asked, pc.sees(THEME)], [null, theme], `${what}: not asked again, and the same is seen`);
      check(w.clouds.has(keyOf(dana.d)), `${what}: the account has a file from then on`);
    }
    // left unanswered, as where the tab is closed: nothing is written nor shown, and it is asked again
    const w = places(), pc = w.computer();
    pc.sets(THEME, "own");
    const met = [1, 2].map(() => pc.files.met(dana.d, null));
    check(met.every((m) => m.ask?.length === 1 && !m.writes) && !pc.files.known(dana.d) && !pc.files.wear(dana.d), "left unanswered, it is asked again, with nothing written or changed on the page", met);
  },

  "one account's own": () => {
    const w = places(), pc = w.computer();
    pc.signsIn(dana.g).sets(RECENT, "in Drive").sets(THEME, "dark").signsOut();
    pc.signsIn(dana.d, dana.g.email);
    is([pc.sees(THEME), pc.sees(RECENT)], ["dark", null], "the images opened lately stay with the account whose storage they are in, though the rest is shared");
    check(!w.clouds.get(keyOf(dana.d)).includes("in Drive"), "and are not in the other account's file");
    pc.sets(RECENT, "in Dropbox").signsOut().signsIn(dana.g);
    is(pc.sees(RECENT), "in Drive", "each has its own again");
    // the page's own notes make nobody worth asking about
    const quiet = places().computer();
    quiet.sets(THEME, "x"); quiet.files.forget("here"); quiet.kept.clear(); quiet.files.start(null);
    quiet.kept.set(SEEN_VERSION, "1.2"); quiet.files.changed(null, SEEN_VERSION, false);
    is(quiet.files.offered(dana.g), [], "what the page wrote by itself is nobody's settings");
    quiet.signsIn(dana.g);
    is([quiet.asked, quiet.sees(SEEN_VERSION)], [null, "1.2"], "and a new account goes on from it, unasked");
  },

  "from before": () => {
    // a computer someone was signed in on as the site changed: what it held is theirs, and is not asked about
    const w = places(), pc = w.computer();
    pc.kept.clear(); pc.kept.set(THEME, "light"); pc.files.start(dana.g);
    older(w, dana.g, { [THEME]: "dark", [MOTION]: "false" });
    pc.signsIn(dana.g);
    is([pc.asked, pc.sees(THEME), pc.sees(MOTION)], [null, "dark", "false"], "an account's file from before is taken as it was: over what this computer held, unasked");
    pc.sets(THEME, "light");
    // a page from before this, still open elsewhere, writes the file with no word of whose it is
    older(w, dana.g, { [THEME]: "light", [KEYS_SIZE]: "120" });
    pc.syncs();
    is([pc.sees(THEME), pc.sees(MOTION), pc.sees(KEYS_SIZE)], ["light", null, "120"], "a file such a page wrote since is as new as any");
    const f = fileOf(w, dana.g);
    is([f[THEME], f[KEYS_SIZE]], ["light", "120"], "and a file still holds each setting where a page from before this reads it");
    // two files from before, neither saying when: the one the person chose
    const v = places(), old = v.computer();
    old.kept.clear(); old.kept.set(THEME, "chosen"); old.files.start(null);
    older(v, dana.g, { [THEME]: "other" });
    old.signsIn(dana.g, "");
    is(old.sees(THEME), "chosen", "of two whose time nobody knows, the one the person chose is used");
    old.signsOut().signsIn(eli.g, "none").signsOut().signsIn(eli.d, dana.g.email);
    is(old.asked, [[dana.g.email], []], "and it is offered to the next as any other is, but nobody who changed nothing");
  },

  "a computer offline": () => {
    const w = places(), home = w.computer(), lab = w.computer();
    home.signsIn(dana.g).sets(THEME, "dark");
    lab.signsIn(dana.g);
    lab.offline = true; lab.sets(THEME, "light"); lab.sets(KEYS_SIZE, "90");
    home.sets(MOTION, "false").sets(KEYS_SIZE, "150");
    lab.offline = false; lab.syncs();
    is([lab.sees(THEME), lab.sees(MOTION), lab.sees(KEYS_SIZE)], ["light", "false", "90"], "changes made offline are kept over the account's file, each by itself, with the rest of the file taken");
    // signed out before it could be saved
    lab.offline = true; lab.sets(THEME, "grey").signsOut();
    lab.offline = false; lab.signsIn(dana.g);
    home.syncs();
    is(home.sees(THEME), "grey", "a change made offline and signed out of before it was saved is saved at the next sign-in");
    // two computers, the same moment: a different setting each
    home.sets(MOTION, "a"); lab.sets(KEYS_SIZE, "b");
    home.syncs(); lab.syncs(); home.syncs();
    is([home, lab].map((c) => [c.sees(MOTION), c.sees(KEYS_SIZE)]), [["a", "b"], ["a", "b"]], "one computer's save over another's loses nothing: each writes again what the file lacks");
  },

  "a wrong clock": () => {
    const HOUR = 3600e3;
    for (const clock of [-48 * HOUR, 48 * HOUR]) {
      const w = places(), off = w.computer({ clock }), right = w.computer();
      right.signsIn(dana.g).sets(THEME, "one").signsOut();
      off.signsIn(dana.g).sets(THEME, "two").signsOut();
      right.signsIn(dana.g);
      is(right.sees(THEME), "two", `a computer whose clock is ${clock < 0 ? "behind" : "ahead"} wins where it had seen what it changed`);
      right.sets(THEME, "three").signsOut();
      off.signsIn(dana.g);
      is(off.sees(THEME), "three", "and so does the other after it");
    }
  },

  "a wrong answer": () => {
    // Eli, signing in on Dana's computer, says by mistake that Dana's settings are his
    const joinedWrongly = () => {
      const w = places(), danas = w.computer(), elis = w.computer(), elisOther = w.computer();
      elis.signsIn(eli.d).sets(THEME, "eli dark").sets(KEYS_SIZE, "80");
      danas.signsIn(dana.g).sets(THEME, "dana light").sets(MOTION, "false").signsOut();
      danas.signsIn(eli.d, dana.g.email);
      return { w, danas, elis, elisOther };
    };
    {
      const { danas, elis } = joinedWrongly();
      is([danas.sees(THEME), danas.sees(MOTION), danas.sees(KEYS_SIZE)], ["dana light", "false", "80"], "answered wrongly, the two share their settings");
      danas.parts(dana.g);
      is([danas.sees(THEME), danas.sees(MOTION), danas.sees(KEYS_SIZE)], ["eli dark", null, "80"], "undone at once, each setting is as it was");
      danas.signsOut().signsIn(dana.g);
      is([danas.asked, danas.sees(THEME), danas.sees(MOTION), danas.sees(KEYS_SIZE)], [null, "dana light", "false", null], "and so is each of the other's");
      elis.syncs();
      is(elis.sees(THEME), "eli dark", "and the other computer never saw it");
    }
    // spread first: to Eli's cloud, his other computers, Dana's cloud, with changes made meanwhile by both
    for (const where of ["here", "on another computer of his", "by Dana"]) {
      const { w, danas, elis, elisOther } = joinedWrongly();
      elis.syncs(); elis.sets(MOTION, "eli moves");
      elisOther.signsIn(eli.d); elisOther.sets(KEYS_SIZE, "85");
      danas.signsOut().signsIn(dana.g); danas.sets(THEME, "dana grey");
      is(danas.sees(KEYS_SIZE), "80", `${where}: the mistake has spread to Dana`);
      danas.signsOut();
      if (where === "here") danas.signsIn(eli.d).parts(dana.g).signsOut();
      else if (where === "by Dana") danas.signsIn(dana.g).parts(eli.d).signsOut();
      else { elisOther.syncs().parts(dana.g); danas.signsIn(eli.d).signsOut(); }
      danas.signsIn(dana.g); const d = [danas.sees(THEME), danas.sees(MOTION), danas.sees(KEYS_SIZE), danas.with()]; danas.signsOut().signsIn(eli.d).signsOut();
      is(d, ["dana grey", "false", null, []], `${where}: undone, Dana has what she set herself, the change made meanwhile too`);
      for (const c of [elis, elisOther]) {
        c.syncs();
        is([c.sees(THEME), c.sees(MOTION), c.sees(KEYS_SIZE), c.with()], ["eli dark", "eli moves", "85", []], `${where}: and each computer of Eli's has what he set himself`);
      }
      const fresh = w.computer().signsIn(eli.d);
      is([fresh.asked, fresh.sees(THEME), fresh.with()], [null, "eli dark", []], `${where}: as has one he never used`);
      check(!Object.keys(fileOf(w, eli.d)[WHOSE].layers).includes(keyOf(dana.g)), `${where}: and nothing of Dana's is left in his file`);
      check(![elis, ...(where === "on another computer of his" ? [] : [elisOther])].some((c) => keyOf(dana.g) in JSON.parse(c.kept.get(SETTINGS_FILES)).layers), `${where}: nor on his computers, but the one it was undone on, which can put her back`);
      elis.signsOut().signsIn(dana.g);
      is(elis.asked, null, `${where}: and the question that was answered wrongly is not put on the next computer`);
    }
    // the settings of nobody signed in, taken by mistake
    const w = places(), pc = w.computer();
    w.computer().signsIn(dana.g).sets(THEME, "dana light");
    pc.sets(THEME, "a stranger's").sets(MOTION, "false").signsIn(dana.g, "");
    pc.parts(null);
    is([pc.sees(THEME), pc.sees(MOTION), pc.with()], ["dana light", null, []], "this computer's own settings, taken by mistake, are put back out of the account's");
    pc.signsOut();
    is(pc.sees(THEME), "a stranger's", "and are this computer's still");
    // the other mistake: none chosen by somebody whose settings they were
    pc.signsIn(dana.d, "none").joins(dana.g.email);
    is([pc.sees(THEME), pc.with()], ["dana light", [dana.g.email]], "somebody who said by mistake that nobody here is them joins the two later");
    // parted, then joined again in earnest
    pc.parts(dana.g); pc.joins(dana.g.email);
    is([pc.sees(THEME), pc.with()], ["dana light", [dana.g.email]], "and two parted can be joined again");
    // one of three
    const v = places(), three = v.computer();
    three.signsIn(dana.g).sets(THEME, "g").signsOut().signsIn(dana.m, dana.g.email).signsOut().signsIn(eli.d, dana.g.email).sets(THEME, "eli's");
    three.signsOut().signsIn(dana.m);
    is(three.sees(THEME), "eli's", "a third joined by mistake to two");
    three.parts(eli.d);
    is([three.sees(THEME), three.with()], ["g", [dana.g.email]], "is taken out, the two still one");
  },

  "any order at all": () => {
    // two people, four accounts, three computers, right and wrong answers and undoings in any order; then all is quiet and each place is
    // visited twice: an account sees at every computer the same, and only what those joined to it set
    const all = [...Object.entries(dana).slice(0, 2), ...Object.entries(eli)].map(([, a]) => a);
    let wrong = null, joins = 0, parts = 0;
    for (let seed = 1; seed <= 400; seed++) {
      let s = seed * 7919;
      const roll = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % n; };
      const w = places(), pcs = [0, 1, 2].map(() => w.computer());
      for (let step = 0; step < 25; step++) {
        const c = pcs[roll(3)], a = all[roll(4)];
        c.signsIn(a, roll(2) ? "anyone" : "none");
        if (c.asked && c.with().length) joins++;
        if (roll(3)) c.sets([THEME, MOTION, KEYS_SIZE][roll(3)], `${a.email} ${step}`);
        if (!roll(6) && c.with().length) { c.parts({ email: c.with()[0] }); parts++; }
        c.signsOut();
      }
      const views = new Map();
      for (let round = 0; round < 4; round++) for (const c of pcs) for (const a of all) {
        c.signsIn(a, "none");
        const view = { theme: c.sees(THEME), motion: c.sees(MOTION), size: c.sees(KEYS_SIZE), with: c.with().filter(Boolean).sort() };
        for (const v of [view.theme, view.motion, view.size]) if (v && ![a.email, ...view.with].includes(v.split(" ")[0])) wrong ??= { seed, a: a.email, strangers: view };
        if (round === 3) { const was = views.get(a); if (was && !same(was, view)) wrong ??= { seed, a: a.email, was, view }; views.set(a, view); }
        c.signsOut();
      }
    }
    check(joins > 100 && parts > 100 && !wrong, `400 walks (${joins} joinings, ${parts} undoings): once all is quiet an account sees one thing everywhere, and nothing of anyone it is not joined to`, wrong);
  },

  "the list of studies, every order": () => {
    // at each sign-in a study opened, or the first listed removed, a theme beside it: the list shown is what has reached there, merged
    for (const [what, accounts, computers, visits, most] of [
      ["one account on three computers", [dana.g], ["home", "lab", "laptop"], 5, 243],
      ["two companies on one computer", [dana.g, dana.d], ["home"], 6, 64],
      ["two companies on two computers", [dana.g, dana.d], ["home", "lab"], 4, 256],
      ["three companies on two computers", [dana.g, dana.d, dana.m], ["home", "lab"], 3, 216],
    ]) {
      let orders = 0, wrong = null, missed = 0;
      for (const order of every(computers.flatMap((c) => accounts.map((a) => [c, a])), visits)) {
        const w = listPlaces(), at = new Map(computers.map((c) => [c, w.computer()])), model = new Model(), studies = ["one", "two", "three"];
        orders++;
        order.forEach(([c, a], n) => {
          const pc = at.get(c), here = pc.files.offered(null).flatMap((p) => p.accounts.map((x) => x.email));
          model.signsIn(c, keyOf(a));
          pc.signsIn(a, here[0]);
          const want = studies.filter((s) => model.sees(c, keyOf(a), s) === "on").sort(), was = pc.lists();
          if (!same(was, want)) wrong ??= { order: order.slice(0, n + 1).map(([x, y]) => `${x} ${y.kind}`), was, want };
          if (!same(want, studies.filter((s) => model.newest(s) === "on").sort())) missed++;
          const off = n % 3 === 2 && was[0], study = off || studies[n % 3];
          if (off || !was.includes(study)) model.sets(c, keyOf(a), study, off ? "gone" : "on");
          if (off) pc.removes(study); else pc.opens(study);
          pc.sets(THEME, `${n}`); model.sets(c, keyOf(a), THEME, `${n}`);
          pc.signsOut();
        });
      }
      check(orders === most && !wrong && (accounts.length === 1 || computers.length === 1 ? !missed : missed > 0), `the list, ${what}: in each of ${orders} orders of ${visits} sign-ins, it is every change that has reached it, merged`, { orders, wrong, missed });
    }
  },

  "the list of studies, any order at all": () => {
    // as of the settings: two people, joined and parted in any order; an account lists in the end, everywhere, what those joined to it opened and
    // did not remove, nothing of anyone else's, and once all is quiet nothing is written again
    const all = [dana.g, dana.d, eli.g, eli.d];
    let wrong = null, parts = 0, busy = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let s = seed * 7919;
      const roll = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % n; };
      const w = listPlaces(), pcs = [0, 3 * 3600e3, -3 * 3600e3].map((clock) => w.computer({ clock }));
      for (let step = 0; step < 25; step++) {
        const c = pcs[roll(3)], a = all[roll(4)];
        c.signsIn(a, roll(2) ? "anyone" : "none");
        if (roll(3)) c.opens(`${a.email} ${roll(4)}`).sets(THEME, `${step}`);
        else if (c.lists().length) c.removes(c.lists()[roll(c.lists().length)]);
        if (!roll(6) && c.with().length) { c.parts({ email: c.with()[0] }); parts++; }
        c.signsOut();
        if (!roll(5)) w.passes(60 * DAY);
      }
      const views = new Map();
      for (let round = 0; round < 5; round++) for (const c of pcs) for (const a of all) {
        const before = w.saves;
        c.signsIn(a, "none");
        if (round >= 3) busy += w.saves - before;
        const view = { lists: c.lists(), with: c.with().filter(Boolean).sort() };
        if (view.lists.some((x) => ![a.email, ...view.with].includes(x.split(" ")[0]))) wrong ??= { seed, a: a.email, strangers: view };
        if (round === 4) { const was = views.get(a); if (was && !same(was, view)) wrong ??= { seed, a: a.email, was, view }; views.set(a, view); }
        c.signsOut();
      }
    }
    check(parts > 50 && !wrong && !busy, `the list, 60 walks (${parts} undoings): once all is quiet an account lists one thing everywhere, nothing of anyone it is not joined to, and no file is written again`, { wrong, parts, busy });
  },

  "the list of studies, two computers": () => {
    const w = listPlaces(), home = w.computer(), lab = w.computer();
    home.signsIn(dana.g).opens("start"); lab.signsIn(dana.g);
    // each adds one, neither having heard of the other's
    home.opens("homes"); lab.opens("labs");
    home.syncs(); lab.syncs();
    is([home.lists(), lab.lists()], [["homes", "labs", "start"], ["homes", "labs", "start"]], "two computers each add a study, and both list both, whichever saved last");
    // a removal the other has not heard of, which goes on saving its own changes over the file
    home.removes("start"); lab.opens("more");
    check("start" in listIn(w, dana.g), "a computer still listing a study removed elsewhere writes it back to the file");
    home.syncs(); lab.syncs(); home.syncs();
    is([home.lists(), lab.lists()], [["homes", "labs", "more"], ["homes", "labs", "more"]], "but it stays removed on both");
    // changes not saved yet, of both kinds, meeting a file changed since
    lab.offline = true; lab.opens("offline").removes("homes");
    home.removes("labs").opens("later");
    lab.offline = false; lab.syncs(); home.syncs();
    is([home.lists(), lab.lists()], [["later", "more", "offline"], ["later", "more", "offline"]], "changes made offline and the file's made meanwhile are all kept");
    // opened again after it was removed elsewhere, and removed elsewhere after it was opened
    home.removes("more"); lab.syncs().opens("more"); home.syncs();
    is([home.lists(), lab.lists()], [["later", "more", "offline"], ["later", "more", "offline"]], "a study removed and opened again is listed again on both");
    const saves = w.saves;
    for (let n = 0; n < 3; n++) { home.syncs(); lab.syncs(); home.signsOut().signsIn(dana.g); }
    is(w.saves - saves, 0, "and with nothing changed, syncing again and again writes nothing");
    // not saved before signing out
    lab.offline = true; lab.opens("unsaved").signsOut();
    is(lab.lists(), [], "signed out, the account's list is not this computer's");
    lab.offline = false; lab.opens("signed out").signsIn(dana.g); home.syncs();
    is([lab.lists(), home.lists()], [["later", "more", "offline", "unsaved"], ["later", "more", "offline", "unsaved"]], "a study added and signed out of before it was saved is saved at the next sign-in, and one opened signed out does not join an account that has a file");
    lab.signsOut();
    is(lab.lists(), ["signed out"], "which this computer lists again once signed out");
  },

  "the list of studies, before the first sync": () => {
    const w = listPlaces(), home = w.computer(), lab = w.computer();
    home.signsIn(dana.g).opens("kept").opens("gone").removes("gone").sets(THEME, "dark");
    lab.signsIn(dana.g).opens("labs").signsOut();
    // the page opened again, signed in, home changed meanwhile, and a study opened by its address before the file is read
    home.syncs().opens("homes").sets(THEME, "light");
    lab.offline = true; lab.signsIn(dana.g).opens("by address"); lab.offline = false;
    lab.syncs(); home.syncs();
    const want = ["by address", "homes", "kept", "labs"];
    is([lab.lists(), home.lists(), lab.sees(THEME)], [want, want, "light"], "a study opened before the account's file is read is added to the file's, whose every entry stays");
    // a list written by a page that never told of it, as one closed in between
    lab.kept.set(STUDIES, added(lab.sees(STUDIES), "untold", w.now())); lab.files.start(dana.g); lab.syncs(); home.syncs();
    is(home.lists(), [...want, "untold"].sort(), "one the page wrote and was closed before telling of is taken at its next start");
    lab.kept.delete(STUDIES); lab.files.start(dana.g);
    is(lab.lists(), home.lists(), "and a list gone from the browser is no removal: it is there again at the next start");
    // a new account, on a computer where studies were opened signed out
    const fresh = w.computer().opens("signed out").signsIn(eli.g);
    is([fresh.asked, fresh.lists(), Object.keys(listIn(w, eli.g))], [null, ["signed out"], ["signed out"]], "studies opened signed out are nobody's settings to ask about, and a new account goes on from them");
  },

  "the list of studies, joined accounts": () => {
    const w = listPlaces(), pc = w.computer(), lab = w.computer();
    pc.signsIn(dana.g).opens("drives").opens("shared").sets(THEME, "dark").signsOut();
    pc.signsIn(dana.d, dana.g.email).opens("dropboxes").removes("shared");
    is(pc.lists(), ["drives", "dropboxes"], "joined accounts read one list");
    is(Object.keys(listIn(w, dana.d)), ["dropboxes", "shared"], "each keeping what it changed itself");
    lab.signsIn(dana.d);
    is(lab.lists(), ["drives", "dropboxes"], "on another computer too, from the one account's file");
    pc.signsOut().signsIn(dana.g); lab.signsOut().signsIn(dana.g);
    is([pc.lists(), lab.lists()], [["drives", "dropboxes"], ["drives", "dropboxes"]], "and as the other account, what one removed being gone from the other's");
    const saves = w.saves;
    for (let n = 0; n < 3; n++) for (const c of [pc, lab]) for (const a of [dana.g, dana.d]) c.signsOut().signsIn(a);
    is(w.saves - saves, 0, "signing in and out of the two writes nothing more");
    // what an account lists by the other only, opened as it: nothing is its own until it changes it
    pc.opens("drives");
    is(w.saves - saves, 0, "nor does opening a study either of them lists");
    pc.signsOut().signsIn(dana.d).parts(dana.g);
    is(pc.lists(), ["dropboxes"], "parted, one has what it opened itself");
    pc.signsOut().signsIn(dana.g);
    is(pc.lists(), ["drives", "shared"], "and the other again what it had, the study the first removed too");
    // joined by mistake: parted on either's side, each has to the letter what it changed itself, before, and while they were joined
    for (const parter of [dana.g, eli.d]) {
      const v = listPlaces(), danas = v.computer(), elis = v.computer();
      danas.signsIn(dana.g).opens("danas").opens("both").opens("dropped").removes("dropped").sets(THEME, "x").signsOut();
      elis.signsIn(eli.d).opens("elis").opens("both");
      const danasOwn = danas.signsIn(dana.g).sees(STUDIES); danas.signsOut();
      danas.signsIn(eli.d, dana.g.email);
      is(danas.lists(), ["both", "danas", "elis"], `parted by ${parter.email}: by mistake the two share a list`);
      danas.removes("danas").opens("dropped").opens("meanwhile");
      const elisOwn = JSON.stringify(listIn(v, eli.d));
      danas.signsOut().signsIn(dana.g);
      is(danas.lists(), ["both", "dropped", "elis", "meanwhile"], `parted by ${parter.email}: and what one changes holds over the other's own`);
      danas.signsOut().signsIn(parter).parts(parter === dana.g ? eli.d : dana.g).signsOut();
      const after = [dana.g, eli.d].map((a) => { const t = danas.signsIn(a).sees(STUDIES); danas.signsOut(); return t; });
      elis.syncs();
      is([...after, elis.sees(STUDIES)], [danasOwn, elisOwn, elisOwn], `parted by ${parter.email}: each has exactly its own list again, on the other computer too`);
      is([dana.g, eli.d].map((a) => [JSON.stringify(listIn(v, a)), Object.keys(fileOf(v, a)[WHOSE].layers)]), [[danasOwn, [keyOf(dana.g)]], [elisOwn, [keyOf(eli.d)]]], `parted by ${parter.email}: and in its file, with nothing of the other's`);
    }
    // parted on another computer while this one holds a change not saved yet
    const u = listPlaces(), danas = u.computer(), elis = u.computer();
    danas.signsIn(dana.g).opens("danas").sets(THEME, "x").signsOut().signsIn(eli.d, dana.g.email).opens("elis");
    elis.signsIn(eli.d);
    elis.offline = true; elis.opens("unsaved");
    danas.parts(dana.g);
    elis.offline = false; elis.syncs();
    is([elis.lists(), Object.keys(listIn(u, eli.d))], [["elis", "unsaved"], ["elis", "unsaved"]], "parted elsewhere, a computer with a change still to save keeps nothing of the other's list");
    // this computer's own, taken by an account
    const own = w.computer();
    own.sets(THEME, "x").opens("signed out").signsIn(dana.d, "");
    is(own.lists(), ["dropboxes", "signed out"], "this computer's own settings, taken, bring its list with them");
  },

  "the list of studies, other files": () => {
    for (const [what, list] of [["no list", undefined], ["a list that does not read", "{not a list"], ["a list of another shape", "[1, 2]"], ["a list that is no text", 7]]) {
      const w = listPlaces(), home = w.computer(), lab = w.computer();
      home.signsIn(dana.g).sets(THEME, "dark"); lab.signsIn(dana.g).opens("labs");
      const doc = fileOf(w, dana.g), { values } = doc[WHOSE].layers[keyOf(dana.g)];
      if (list === undefined) delete values[STUDIES]; else values[STUDIES] = list;
      w.clouds.set(keyOf(dana.g), JSON.stringify(doc));
      home.syncs();
      is([home.lists(), home.sees(THEME)], [[], "dark"], `a file with ${what} is an empty list, the rest of it read`);
      home.opens("homes"); lab.syncs(); home.syncs();
      is([home.lists(), lab.lists()], [["homes", "labs"], ["homes", "labs"]], `a file with ${what}: added to, and the other computer's list is written back`);
      const saves = w.saves; lab.syncs(); home.syncs();
      is(w.saves - saves, 0, `a file with ${what}: and then nothing more`);
    }
    // a page from before the settings named anyone, still open elsewhere, writes the file with no list
    const w = listPlaces(), pc = w.computer();
    pc.signsIn(dana.g).opens("kept");
    older(w, dana.g, { [THEME]: "light" });
    pc.syncs();
    is([pc.lists(), pc.sees(THEME), Object.keys(listIn(w, dana.g))], [["kept"], "light", ["kept"]], "a file from before, which holds no list, takes none away, and has it again");
    older(w, dana.g, { [THEME]: "light", [STUDIES]: added(null, "theirs", w.now()) });
    pc.syncs();
    is(pc.lists(), ["kept", "theirs"], "and one that holds a list is merged");
  },

  "the list of studies, old removals": () => {
    const w = listPlaces(), home = w.computer(), lab = w.computer(), unused = w.computer();
    home.signsIn(dana.g).opens("a").opens("b"); lab.signsIn(dana.g); unused.signsIn(dana.g);
    home.removes("a"); lab.syncs();
    w.passes(179 * DAY);
    unused.syncs();
    is([unused.lists(), Object.keys(JSON.parse(unused.sees(STUDIES)))], [["b"], ["a", "b"]], "a removal under 180 days old is remembered, and holds over a computer unused since before it");
    w.passes(2 * DAY);
    const saves = w.saves;
    home.syncs(); lab.syncs(); unused.syncs(); home.syncs();
    is([home, lab, unused].map((c) => Object.keys(JSON.parse(c.sees(STUDIES)))), [["b"], ["b"], ["b"]], "one older is forgotten on each");
    is(w.saves - saves, 0, "with nothing written for that alone");
    home.opens("c");
    is(Object.keys(listIn(w, dana.g)), ["b", "c"], "and the next save leaves it out of the file");
    // two computers whose clocks disagree on its age
    const v = listPlaces(), ahead = v.computer({ clock: 10 * DAY }), behind = v.computer();
    behind.signsIn(dana.g).opens("a").removes("a"); ahead.signsIn(dana.g);
    v.passes(175 * DAY);
    ahead.syncs().opens("b"); behind.syncs(); ahead.syncs();
    const before = v.saves;
    for (let n = 0; n < 3; n++) { ahead.syncs(); behind.syncs(); }
    is([v.saves - before, ahead.lists(), behind.lists()], [0, ["b"], ["b"]], "two computers that disagree whether it is old do not write over each other for it");
    // an account joined to this one still lists the study
    const j = listPlaces(), pc = j.computer();
    pc.signsIn(dana.g).opens("a").sets(THEME, "x").signsOut().signsIn(dana.d, dana.g.email).removes("a");
    j.passes(400 * DAY);
    for (const a of [dana.g, dana.d, dana.g]) { pc.signsOut().signsIn(a); is(pc.lists(), [], `an old removal is kept while an account joined to its own still lists the study, as ${a.kind}`); }
    pc.removes("a").opens("a").removes("a"); j.passes(400 * DAY);
    for (const a of [dana.d, dana.g, dana.d]) pc.signsOut().signsIn(a);
    is([pc.lists(), pc.sees(STUDIES)], [[], "{}"], "and goes once neither does");
    // signed out
    const out = listPlaces().computer();
    out.opens("a").opens("b").removes("a");
    const later = settingsFiles({ keys: FOLLOWS, apart: APART, quiet: QUIET, merged: { [STUDIES]: COPIES }, now: () => Date.parse("2027-08-01"),
      storage: { getItem: (k) => out.kept.get(k) ?? null, setItem: (k, v) => void out.kept.set(k, v), removeItem: (k) => void out.kept.delete(k) } });
    later.start(null);
    is(Object.keys(JSON.parse(out.sees(STUDIES))), ["b"], "signed out, this computer's own old removals go as the page starts");
  },

  // the page's own sign-in (web/shell/account.js) over a browser and a company that say nothing back
  "the list of studies, saved by the page": async () => {
    const nothing = () => new Proxy(function () {}, { get: (_, p) => (p === "then" ? undefined : p === Symbol.toPrimitive ? () => "" : nothing()), set: () => true, apply: nothing, construct: () => ({ observe() {} }) });
    const kept = new Map(), me = { user: { id: "1", email: dana.g.email, name: "Dana" }, token: "t", until: Date.now() + 3600e3, scopes: "", fileId: "f" };
    const browser = { document: nothing(), ResizeObserver: nothing(), DocumentFragment: class {}, addEventListener() {},
      localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) } };
    for (const [k, value] of Object.entries(browser)) Object.defineProperty(globalThis, k, { value, configurable: true });
    const { account: signIn } = await import("../web/shell/account.js");
    const { work } = await import("../web/base/pending.js");
    const quiet = async () => { do await new Promise((ok) => setTimeout(ok, 5)); while (work.pending); };
    let file = JSON.stringify({ [THEME]: "dark" }), saves = 0, asks = 0;
    const company = { kind: "google", key: "signed-in", name: "Acme", store: "drive", offered: true, settings: { place: "", server: "", waiting: "", kept: "" }, loaded: () => true, enough: () => true, ready: async () => {}, ask: async () => { asks++; return {}; },
      file: () => ({ find: async () => "f", read: async () => JSON.parse(file), make: async () => "f", replace: async (_, body) => { saves++; file = body; } }) };
    const opened = () => signIn({ with: [company], keys: FOLLOWS, menu: nothing(), applied() {}, guide: nothing(), whose: async () => null, tells() {} });
    const layer = () => JSON.parse(kept.get(SETTINGS_FILES)).layers["google:1"], lists = (v) => kept.set(STUDIES, added(kept.get(STUDIES), v, Date.now()));

    kept.set("signed-in", JSON.stringify(me));
    let page = opened();
    // before the file is read, as where a link is opened
    lists("one"); page.recorded(STUDIES);
    await quiet();
    is([saves, Object.keys(JSON.parse(JSON.parse(file)[STUDIES])), kept.get(THEME)], [1, ["one"], "dark"], "a study the page adds as it opens is saved at once, in one save, with the file's settings taken");
    is([layer().person ?? null, JSON.parse(kept.get("signed-in")).changed], [null, []], "and counts as nothing the person changed themselves, nor as anything still to save");
    lists("two"); page.recorded(STUDIES); lists("three"); page.recorded(STUDIES);
    await quiet();
    is([saves, listed(JSON.parse(file)[STUDIES])], [2, ["one", "three", "two"]], "two added one after the other are one save");
    page.recorded("a key that follows nobody"); page.noted(SEEN_VERSION);
    await quiet();
    is(saves, 2, "a key that does not follow the person is not saved, and one only noted saves nothing");
    page.changed(THEME);
    await quiet();
    check(saves === 3 && layer().person > 0, "what the person changes is theirs, as before", layer());

    // the token run out: no window is asked for, and the list waits for the next sync
    Object.defineProperty(globalThis, "navigator", { value: { onLine: true, userActivation: { isActive: true } }, configurable: true });
    kept.set("signed-in", JSON.stringify({ ...me, token: null }));
    page = opened();
    lists("four"); page.recorded(STUDIES);
    await quiet();
    is([saves, asks, JSON.parse(kept.get("signed-in")).changed], [3, 0, [STUDIES]], "with no token nothing is asked of the person, and the list waits to be saved");
    kept.set("signed-in", JSON.stringify({ ...JSON.parse(kept.get("signed-in")), token: "t" }));
    page = opened();
    await quiet();
    is([saves, listed(JSON.parse(file)[STUDIES])], [4, ["four", "one", "three", "two"]], "until the next sync");
    // signed out
    page.signOut();
    lists("here"); page.recorded(STUDIES);
    await quiet();
    const { here } = JSON.parse(kept.get(SETTINGS_FILES)).layers;
    is([saves, listed(here.values[STUDIES]), here.person ?? null], [4, ["here"], null], "signed out it is kept here alone, as nothing the person changed themselves");
  },
};

// what the owner does not ask for, each as it is today
const UNSUPPORTED = {
  "a different account on each computer": () => {
    const w = places(), home = w.computer(), lab = w.computer();
    home.signsIn(dana.g).sets(THEME, "dark").signsOut().signsIn(dana.d, dana.g.email).signsOut().signsIn(dana.g);
    lab.signsIn(dana.d);
    home.sets(THEME, "light");
    lab.syncs();
    is(lab.sees(THEME), "dark", "a change made as one account does not reach a computer where only the other is used");
    home.signsOut().signsIn(dana.d); lab.syncs();
    is(lab.sees(THEME), "light", "until both have been signed in to on one computer since");
  },
  "a wrong clock where neither had seen the other's": () => {
    const w = places(), off = w.computer({ clock: 48 * 3600e3 }), right = w.computer();
    off.signsIn(dana.g).sets(THEME, "earlier, by a clock two days ahead").signsOut();
    right.signsIn(dana.d).sets(THEME, "later").signsOut();
    off.signsIn(dana.d, dana.g.email);
    is(off.sees(THEME), "earlier, by a clock two days ahead", "joined, the setting changed first is kept, its computer's clock being ahead");
  },
  "a wrong answer undone where the other never signs in again": () => {
    const w = places(), danas = w.computer(), danaElsewhere = w.computer(), elis = w.computer();
    danas.signsIn(dana.g).sets(THEME, "dana light").signsOut().signsIn(eli.d, dana.g.email).sets(THEME, "eli dark").signsOut().signsIn(dana.g).signsOut();
    elis.signsIn(eli.d).parts(dana.g);
    danaElsewhere.signsIn(dana.g);
    is([danaElsewhere.sees(THEME), danaElsewhere.with()], ["eli dark", [eli.d.email]], "undone on a computer of his alone, Eli's settings stay in Dana's file");
    danaElsewhere.parts(eli.d);
    is([danaElsewhere.sees(THEME), danaElsewhere.with()], ["dana light", []], "until Dana takes him out herself, or both sign in on one computer");
  },
};

const asked = process.argv[2], LIST = "the list of studies";
const names = Object.keys(asked ? { ...GROUPS, ...UNSUPPORTED } : GROUPS).filter((name) => (asked ? name.startsWith(asked) : !name.startsWith(LIST)));
for (const name of names) await (GROUPS[name] ?? UNSUPPORTED[name])();
check(names.length, `there is a group ${asked ?? ""}`);

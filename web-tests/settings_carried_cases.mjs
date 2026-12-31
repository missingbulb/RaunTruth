// Every way a person's settings are carried between computers and clouds (req/shell/account/settings-carried), under Node: which
// settings are seen, and what is asked, whatever computers, companies, accounts and people there are, and in whatever order they sign
// in. The grids go through every order there is and hold each sign-in against a model that knows only who has heard of which change.
//   node web-tests/settings_carried_cases.mjs [GROUP]    one group of GROUPS alone; none: all but the unsupported ones
import { check } from "./checks.mjs";
import { places, account } from "./settings_places.mjs";
import { WHOSE, SETTINGS_FILES, keyOf } from "../web/shell/settings_files.js";
import { THEME, MOTION, KEYS_SIZE, RECENT, SEEN_VERSION } from "../web/base/follows.js";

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

const asked = process.argv[2];
for (const [name, run] of Object.entries(asked ? { ...GROUPS, ...UNSUPPORTED } : GROUPS)) if (!asked || name === asked) run();
if (asked && !(asked in GROUPS) && !(asked in UNSUPPORTED)) check(false, `there is a group ${asked}`);

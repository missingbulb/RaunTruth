// The studies as the site publishes them, as the page tests' fake of them: each study's study.json and the list of
// studies, answered as the site serves them and changed as a test says. One for a browser's every context, which one
// context may change further for itself.
//   studies(ctx).edit(id, (m) => m);       study id's study.json as the test needs it, made from the one served; an
//                                          edit may change m in place or return another
//   studies(ctx).editList((list) => list); the list of studies, the same way
//   studies(ctx).listed(id, {title, stage, description});   the Study Directory's entry for the study as the release wrote it, added
//                                          where the list has none
//   studies(ctx).summarised(id, [{file, title, paper}]); the article summaries the site lists for the study, in place
//                                          of the build's list, which a checkout may not have made
//   studies(ctx).withoutPart(id, part);    the study's page module listing all its parts but that one
//   studies(ctx).withoutViewState(id);     the study's page module declaring no view state
//   studies(ctx).atStage(id, "Analyze");   the study in that stage, as its root's settings file on the browser's Drive
//                                          says where it holds one, and its study.json otherwise; fromThisComputer(id): it
//                                          opens files from this computer alone; rootedAt(id, folder): its own Drive folder is that one
//   studies(ctx).holdsList(() => promise); the list of studies kept back until the promise settles, as a test holds one
//                                          (held.mjs); () => null: answered at once
//   studies(ctx).holdsStudy(id, () => promise);  study id's study.json kept back the same way
import { driveIn } from "./google_drive.mjs";

const fakes = new WeakMap();
export const studies = (ctx) => fakes.get(ctx);

const making = (parent, world) => {
  const own = { edits: new Map(), list: [], literature: new Map(), dropped: new Map(), stateless: new Set(), hold: null,
    held: new Map() };
  return {
    edit(id, fn) { own.edits.set(id, [...(own.edits.get(id) || []), fn]); },
    editList(fn) { own.list.push(fn); },
    holdsList(fn) { own.hold = fn; },
    listHeld: () => (own.hold ?? parent?.listHeld)?.() ?? null,
    holdsStudy(id, fn) { own.held.set(id, fn); },
    studyHeld: (id) => (own.held.has(id) ? own.held.get(id)() : parent?.studyHeld(id)) ?? null,
    listed(id, keys) {
      this.editList((list) => (!Array.isArray(list) ? list : list.some((m) => m.id === id) ? list.map((m) => (m.id === id ? { ...m, ...keys } : m)) : [...list, { id, ...keys }]));
    },
    atStage(id, stage) {
      const drive = driveIn(world), root = drive.rootOf(id), file = root && drive.files.find((f) => f.parent === root.id && f.name === "rauntruth-study.json");
      if (file) file.bytes = Buffer.from(JSON.stringify({ ...JSON.parse(file.bytes.toString()), stage }));
      else this.edit(id, (m) => ({ ...m, stage }));
    },
    fromThisComputer(id) { this.edit(id, (m) => ({ ...m, files: { ...m.files, from: ["local"] } })); },
    rootedAt(id, folder) { this.edit(id, (m) => ({ ...m, root: `https://drive.google.com/drive/folders/${folder.id ?? folder}` })); },
    summarised(id, summaries) { own.literature.set(id, summaries); },
    withoutPart(id, part) { own.dropped.set(id, [...(own.dropped.get(id) || []), part]); },
    withoutViewState(id) { own.stateless.add(id); },
    droppedOf: (id) => [...(parent?.droppedOf(id) || []), ...(own.dropped.get(id) || [])],
    statelessOf: (id) => own.stateless.has(id) || !!parent?.statelessOf(id),
    literatureOf: () => ({ ...(parent?.literatureOf() || {}), ...Object.fromEntries(own.literature) }),
    // the browser's edits, then the context's own
    editsOf: (id) => [...(parent?.editsOf(id) || []), ...(own.edits.get(id) || [])],
    listEdits: () => [...(parent?.listEdits() || []), ...own.list],
  };
};

// a browser's studies, made on first need
export const studiesIn = (world) => (world.studies ||= making(null, world));

const STUDY = /\/studies\/([\w-]+)\/study\.json$/, LIST = /\/web\/studies\.json$/, PAGE = /\/studies\/([\w-]+)\/web\/([\w-]+)\.js$/;

export async function fakeStudies(ctx, world, outside) {
  const mine = making(studiesIn(world), world);
  fakes.set(ctx, mine);
  outside.route((u) => /\/web\/literature\.json$/.test(u.pathname), (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(mine.literatureOf()) }));
  // a page module whose parts a test drops: its list of parts without them (req/shell/study/parts); one declaring no
  // view state (req/shell/study/watched)
  outside.route((u) => { const m = u.pathname.match(PAGE); return !!m && m[1] === m[2] && (mine.droppedOf(m[1]).length > 0 || mine.statelessOf(m[1])); }, async (route) => {
    const id = new URL(route.request().url()).pathname.match(PAGE)[1], served = await route.fetch();
    let text = (await served.text()).replace(/export const parts = \{([^}]*)\}/, (all, list) =>
      `export const parts = {${list.split(",").filter((e) => !mine.droppedOf(id).includes(e.split(":")[0].trim().replace(/"/g, ""))).join(",")}}`);
    if (mine.statelessOf(id)) text = text.replace(/^export const viewState = [^;]*;$/m, "");
    await route.fulfill({ status: 200, contentType: "text/javascript", body: text });
  });
  outside.route((u) => STUDY.test(u.pathname) || LIST.test(u.pathname), async (route) => {
    const p = new URL(route.request().url()).pathname, id = p.match(STUDY)?.[1];
    await (id ? mine.studyHeld(id) : mine.listHeld());
    const edits = id ? mine.editsOf(id) : mine.listEdits();
    if (!edits.length) return route.fallback();
    try {
      // a checkout that has not built the list serves none: the edits then make it from nothing
      const served = await route.fetch();
      let m = served.ok ? await served.json() : null;
      for (const fn of edits) m = fn(m) ?? m;
      if (m == null) return await route.fulfill({ response: served });
      return await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(m) });
    } catch (e) {
      // the test closed the page or its context while the study was on its way: nobody is waiting for it
      if (!/disposed|closed|failed to find browser context/i.test(e.message)) throw e;
    }
  });
}

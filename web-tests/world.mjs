// The world a page test sets up, said in the test's own terms: who the users are and what Google lets them do, what
// their Drive holds and how it answers, how the site is deployed and its studies are set, and the devices they open
// the page on, each holding what it kept before. One world for a browser's every context, as the fakes are
// (fakes/index.mjs); a device is a context of its own. Each call returns its own subject, so a set-up reads as one
// sentence; what is left unsaid is the common case.
//   const w = world(browser, origin);
//   w.site.withGoogle();                                  the deploy's variables (fakes/site_settings.mjs)
//   w.studies.atStage("acme", "Analyze");                  the studies as served (fakes/studies.mjs)
//   w.github.serves("acme", { schema });                   the repo's public file GitHub answers with (fakes/github_repo.mjs);
//     .down(true) makes it fail as a server error, .holds((call) => promise) keeps an answer back, .calls are the requests it got
//   const ada = w.user("ada@acme.example").named("Ada").without(DRIVE_FILE).savedSettings({ "rauntruth-theme": "dark" }).annotates("acme");
//   w.studyFolder("acme").readableBy(ada)                  a study's members, Drive's readers of its root
//   const tagger = w.tagger("acme");                       someone who may save the study's ground truth
//     (req/shell/annotate/no-save): the site deployed with Google, TAGGER named Acme Tagger, annotating those studies
//     (every study's with none named), their Drive holding no settings of the site's yet, whatever an earlier visit saved
//   w.folder("Root C").public().saysStudy({ stage: "Public" })   a root's study file, as Study Setup left it; .study() reads it back
//     .indexes([images]) writes its index file and names it in the study file, .alsoIndexes([images]) adds to it,
//     .holdsIndex(index, tags) writes the study index and tags given into it as they are; .annotatedElsewhere(image, own) an
//     image's own tags or description as another device's study page saves them; .taggersMarkAreas() lets those who may
//     save to its data folders mark areas; .namesPreviews(folder, file) and
//     .namesSummary(folder, file) name a data folder's previews file and model summary there
//     .holdsDataFolders(n, { images: m }) n data folders of m images each, every one's previews file and summary named
//   const cache = w.folder("Cache").public();             a Drive folder, its sharing said as a test means it
//   const a = cache.holds(image.png("a.png"));            what it holds (images.mjs), a.id its Drive id
//   data.holdsAreas(a, { damaged: [outline] }, { madeBy: ada })   the image's areas file beside it, as the page writes it
//   w.studyFolder("acme").holds(image.tiff("s.tif", {...}))  a study's own folder, as its study.json names it
//   w.file(image.png("b.png"))                            a file at Drive's top, in no folder
//   w.of(id).viewableOnly()                              a folder the fake already holds, by its record or id
//   root.filesMadeBy(ada)                                the files it holds made by ada's page, which no other's may change unpicked
//   w.removeFile(f) / w.trashFile(f) / w.restoreFile(f)   a file or folder deleted or binned elsewhere, and put back
//   w.driveDown()                                        Drive answers nothing; w.driveDown(false), it is back
//   w.driveThrottles()                                   Google refuses the site's downloads, details still answered; (false): no more
//   await device.goesOffline(page) / backOnline(page)   the network gone, and back; goesOffline(page, { cutting: true }) under
//     work the test holds back
//   await device.googleRefusesTokens()                  Google refuses the tokens it gave, the page's record of them still live
//   await device.signedOutElsewhere(page)               signed out of Google in another tab of the site's, page shown signed out; signedOutElsewhere(page,
//     { cutting: true }) under work the test holds back
//   w.driveAnswersInPages(1)                             each listing answered in pages of one entry, the first empty; null: in one page
//   const page = await w.device().signedInAs(ada).keeps({ "rauntruth-motion": "false" }).opens("acme");
//   w.device().signedInWithDropboxAs(ada)               signed in with Dropbox, in place of Google
//   w.device().signedInWithMicrosoftAs(ada)             signed in with Microsoft, in place of Google
//   w.device().signedInAs(ada).knowsSettingsFile()      the id of ada's settings file kept from an earlier visit: no lookup
//   w.device().keepsPython()                              Python's heavy files served whole by jsDelivr's fake, not empty
//   w.device().keepsItsLog()                             the page's log in the browser's IndexedDB, as the live site keeps it,
//     not in the page's memory (fakes/log_storage.mjs)
//   w.device().kept()                                     a browser profile of its own, for what Playwright's WebKit
//     empties from a throwaway context (harness.mjs's keptContext)
//   w.device().keepsStudyDirectory({ nor: { stage: "Analyze" } })   a device that has read every rooted study's settings file before,
//     what each said as given (title, stage, description), a study left out saying nothing known: the page asks Drive for none of them
//   const device = w.visitorWithLink(cache);              a device no one is signed in on, on a deploy with the site's
//     Google key and no client, the Drive dialog's link to the folder kept from before
//   await realWorldClock(page).tick(300)                the page's quiet spells' clock moved on, for a case that checks a
//     delay itself; a test's waits run it (fakes/real_world_clock.mjs)
//   w.device().listsStudies("nor", w.folder("Lab"))       the studies on this computer's own list, as if each was opened here before: the id
//     of one the site ships, or its root folder on any system; user.listsStudies(...) those on the list another device left in
//     their settings file on Drive
// A device, unless told: no one signed in, the opening popup answered (google signed in, else anonymous), the site's
// worker gone, 1400x900, and a page that waits until the study says Ready. opens() alone is the site's own address.
// The page's actions each end once the page has ended the work they set off (page_acts.mjs).
//   w.driveHolds((call) => promise) / w.driveFails((call) => bool)   Drive's answers held back, or failing
//   w.driveCalls() / w.driveWrites() / w.driveFile(id) / w.driveFiles()   what Drive was asked, what the page wrote, what
//     Drive holds; w.nextDriveCall((call) => bool): its next such call, answered; w.studiesOnDrive(): the studies it
//     holds folders of
//   w.dropbox.folder("Acme") / .file(...)   a folder or file on Dropbox, said as Drive's are; .study("acme") a study whose own
//     folder is there; .calls(), .asked() what Dropbox and its window were asked; .tokenRunsOut(), .throttles(), .down()
//   w.oneDrive.folder("Acme") / ...         the same on OneDrive, its token renewed for a day with no window: .dayRunsOut() ends that;
//     .answers(answer) what Microsoft's window answers next: "grant", "deny", "approval" (an organization's administrator must approve)
//   w.googleHolds((call) => promise) / w.googleHoldsReads((read) => promise)   Google's sign-in answers, or the app
//     folder's reads, held back; w.googleAnswers("deny"): what its window answers next; w.googleScriptLoads(),
//     w.googleAsked(), w.googleCalls(), w.nextGoogleCall(): its script's loads, what the page asked its sign-in and its APIs
//   w.device().hears((url) => ...) / hearsConsole(({ type, text }) => ...)   each request a device's pages send, each
//     message they log, as it goes
// The test's own tools come from here too, so a test that arranges a world, acts and reads imports this module alone
// (nor-finder's tests-aaa-or-explained). Every export, one line each:
//   testWorld({ answers, studies })     the site served, a browser launched, its world; w.serves(address, file),
//     w.requested(pattern), w.end()
//   world(browser, origin)              the world of a browser already launched
//   foldersOn(drive)                    Drive's folders said as a test means them, on a Drive fake of its own
//   standIn({ answers, rootDir })       the stand-in kit: TestStudy on a stand-in Drive, its open() (stand_in_drive.mjs)
//   standInWorker({ runs })             the stand-in worker's script, in place of the study's Python
//   modelBytes(doc)                     a model's file as the page writes it
//   DRIVE_FILE                          Google's drive.file scope
//   TAGGER                              the address of someone who may save a study's ground truth
//   realWorldClock(page)                the page's quiet spells' clock (fakes/real_world_clock.mjs)
//   look(page, fn, arg)                 what the page shows, read by fn in the page, which only reads
//   act(page, fn, arg)                  a person's act made in the page where no verb of Playwright's makes it
//   check(ok, what, seen)               a check, failing the run with what was seen
//   mustHold(ok, what, seen)            a check that stops the run where it fails
//   expecting(pattern, fn)              the warnings and errors a case makes the page give
//   atRest(page)                        the page come to rest
//   NETWORK_GONE                        the pattern of the page's words for a network gone
//   until(page, fn, arg)                until fn, run in the page, gives something, given back
//   idle(page)                          until the page's own work has ended and been drawn
//   orMissed(wait)                      a wait that may miss, saying so rather than failing
//   untilHeard(fn, wake)                until fn, run in the test, gives something, looking again at each wake()
//   unsettled(page)                     the page's acts not waiting for its work to end
//   bounded(what, () => call, o)        a call to the browser bounded, a hang naming it (page_bound.mjs)
//   held()                              an answer held back, released when the test says (held.mjs)
//   image                               an image drawn for the test: png, greyPng, tiff (images.mjs)
//   frames(page)                        frames passed
//   viewDrawn(page)                     the view's own next draw (page_frames.mjs)
//   begun, moved, played, ran           a motion begun, moved, played, run to its end (page_motions.mjs) ...
//   scripted, animated                  ... a scripted or a CSS motion ...
//   scriptedOn, scriptedEnd             ... a scripted motion on a part, its end ...
//   stillAt, hasten                     ... a part at rest; motions hastened, on a device that recordsMotions()
//   fromScratch                         annotating TestStudy from no model (annotating.mjs) ...
//   defaultIs, algorithmsServed         ... the default algorithm, the algorithms served ...
//   metricsServed, ownFile              ... the metrics served, a person's own model file ...
//   startAgain, loadStored              ... the model started again, a stored one loaded ...
//   leaveAnnotating, annotateIfAsked    ... annotating left, or entered when the page asks
//   openFromDrive, unfoldTo, unfold     the Open Image dialog's acts (drive_open.mjs) ...
//   pressDrive, pickRecent              ... the Image box's Drive button, a recent image picked
//   card, pickOf, head, listed          Study Setup's Images & Models (setup_images_page.mjs): a card, its pick, its
//     head, what is listed ...
//   indexLine, openDetail, shownTags    ... an index line, a detail opened, the tags shown ...
//   addInDetail, folderMenu             ... added in a detail, a folder's menu ...
//   answerTagDialog                     ... the tag dialog answered ...
//   tagRow, tagTool, flipKind           ... a row and a tool tagged, a kind flipped
//   kit                                 TestStudy annotated on the stand-in Drive (gt_history_kit.mjs)
//   aspect, aspectOf                    Study Setup's section chosen in its rail, the one shown (setup_page.mjs)
//   stageAct, stageNow                  its stage changed, the stage it shows
//   personFile                          a person's model file's name (old_extractions.mjs)
//   folderImages, holdImages            the study index of the images a folder holds; images put in one (folder_index.mjs)
//   filePickerOf(page)                  the browser's own file picker on that page's device (fakes/file_picker.mjs)
//   asksWhereToSave                     whether the browser shows a save dialog
//   googlePickerOf(page)                Google's picker there (fakes/google_picker.mjs)
//   choosesFile(page, acting, file)     the file chosen in the file chooser an act opens
//   copied(page)                        the texts the page copied, oldest first (fakes/clipboard.mjs)
//   opened(page)                        the tabs the page opened, [{url, target}] (fakes/new_tabs.mjs)
//   mailed(page)                        the emails the page opened, [{to, subject, body}] (fakes/mail_program.mjs)
//   tabHidden(page), tabShown(page)     the page's tab switched away from, and back to (fakes/tab_and_worker.mjs)
//   workerAsks(page)                    how often the page asked a device withStandInWorker() for the site's copy;
//     workerAskedPast(page, n): until it has asked more than n times, the count
//   newTab(page, acting)                the tab an act opens, once loaded
//   download(page, acting)              what the act made the browser save, {name, text, bytes}
//   downloadsDuring(page, acting)       how many files the browser saved while acting
//   textsSaid(page, selector)           each text a part showed, on a device that recordsTexts() it
//   served(page, address)               what the site serves at an address, as JSON
//   errsInPage(page, message)           an error thrown in the page, uncaught, as its own code's
//   shot(page, dir, name, of)           a screenshot, of the part of selector of or the page, where given a directory
//   seemsOnline(page, on)               the page told it is offline, or back, the network as it is; later visits too
//   answersDialog(page, yes, heard)     the page's next dialog answered, its message added to heard
//   acceptsDialogs(page)                every dialog from here on accepted
//   dayAsSaid(at)                       a time's day in the page's words
//   countedAt(page, points)             whether the page's summary counts inside each point
//   clockOf(page)                       the time the page's clock says
//   clockSkips(page, ms)                the page's clock skipped ahead, as after the computer slept
//   timePasses(page, ms, { cutting })   the clock of a device dated() moved on, cutting under held work
//   dateIs(page, when)                  its date set, back or ahead, firing no timer
//   localTime(days, h, m, s)            the instant of h:m:s days before today, on the device's clock
//   waitsUpTo(page, ms)                 how long each of the page's waits may take from here on
//   cachedIn(page, cache)               the addresses a cache of the page's holds
//   cacheEmptied(page, cache)           the cache emptied, as a browser may
//   cachedOn(page, cache, url)          a cache's entry for an address, {bytes, headers}, or null
//   keptOn(page)                        what the device keeps: its keys, caches and databases' names
//   storedOn(page, db, store, key)      a database's record under a key
//   recordsKept(page, db, store)        how many records a store of the page's IndexedDB holds
//   openTask(page)                      the annotating task open and its item, as the shell holds them
//   testStudyFile(file)                 a file of TestStudy's as the repo holds it
//   studyModel(page, study)             the model a study's page holds, or null
//   untilModeled(page, study, said)     that model once it holds one (and one said holds of)
//   studySays(page, study, part)        another read of a study's own test surface
//   focusedNow(page)                    the element holding the keyboard, kept() saying whether it still does
import { driveIn, settingsOf } from "./fakes/google_drive.mjs";
import { dropboxIn } from "./fakes/dropbox.mjs";
import { microsoftIn } from "./fakes/microsoft.mjs";
import { SCOPES, signInIn } from "./fakes/google_sign_in.mjs";
import { settingsIn } from "./fakes/site_settings.mjs";
import { studies as studiesOf, studiesIn } from "./fakes/studies.mjs";
import { githubIn } from "./fakes/github_repo.mjs";
import { cdnServesPython } from "./fakes/cdn.mjs";
import { logKeptInTheBrowser } from "./fakes/log_storage.mjs";
export { realWorldClock } from "./fakes/real_world_clock.mjs";
import { pw, launch, keptContext, worldOf, atRest } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { EARLY } from "./early_messages.mjs";
import { record as recordMotions } from "./page_motions.mjs";
import { CLIPBOARD } from "./engine.mjs";
import { filePicker } from "./fakes/file_picker.mjs";
import { googlePicker } from "./fakes/google_picker.mjs";
export { check, mustHold, expecting, atRest, NETWORK_GONE } from "./harness.mjs";
export { until, idle, orMissed, untilHeard } from "./page_until.mjs";
export { unsettled } from "./page_acts.mjs";
export { bounded } from "./page_bound.mjs";
export { held } from "./held.mjs";
export { image } from "./images.mjs";
export { frames, viewDrawn } from "./page_frames.mjs";
export { begun, moved, played, ran, scripted, animated, scriptedOn, scriptedEnd, atRest as stillAt, hasten } from "./page_motions.mjs";
export { standIn } from "./stand_in_drive.mjs";
export { fromScratch, defaultIs, algorithmsServed, metricsServed, ownFile, startAgain, loadStored, leaveAnnotating, annotateIfAsked }
  from "./annotating.mjs";
// a person's acts on the Open Image dialog and the Image box (drive_open.mjs), and on Study Setup's Images & Models
export { openFromDrive, unfoldTo, pressDrive, pickRecent, unfold } from "./drive_open.mjs";
export { card, pickOf, head, listed, indexLine, openDetail, shownTags, addInDetail, folderMenu,
  answerTagDialog, tagRow, tagTool, flipKind } from "./setup_images_page.mjs";
// TestStudy annotated on the stand-in Drive: its image opened, counted, its marks dragged (gt_history_kit.mjs)
export { kit } from "./gt_history_kit.mjs";
// Study Setup's sections chosen in its rail and its stage changed (setup_page.mjs); a person's model file's name
export { aspect, stageAct, stageNow, aspectOf } from "./setup_page.mjs";
export { personFile } from "./old_extractions.mjs";
export { folderImages, holdImages } from "./folder_index.mjs";
import { BOOT, STEP } from "./deadlines.mjs";
import { until as untilShown } from "./page_until.mjs";
import { settle, settled } from "./page_acts.mjs";
import { install as installCounts } from "./instruments/page_counts.mjs";
import { modelText } from "../web/models/model_file.js";
import { modelOf, writeHistory } from "../web/models/truth_actions.js";
import { modelName, areasName } from "../web/formats/image_names.js";
import { AREAS_FORMAT, areasText } from "../web/storage/image_areas.js";
import { effective } from "../web/formats/tags.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { studyDirs, studyManifest, TEST_STUDIES } from "./repo_file.mjs";
import { STUDIES } from "../web/base/follows.js";
import { WHOSE } from "../web/shell/settings_files.js";
import { keyOf } from "../web/shell/study_key.js";
import { added } from "../web/shell/study_list.js";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const DRIVE_FILE = "https://www.googleapis.com/auth/drive.file";
export const TAGGER = "tagger@acme.example";
const STUDY_FILE = "rauntruth-study.json", IMAGES_FILE = "RaunTruth-images.json";
// what a page waits on before a test goes on: the study's Python ready, the page's title drawn, or nothing
const UNTIL = {
  ready: (page) => page.waitForFunction(() => document.querySelector("#status")?.textContent.startsWith("Ready"), null, { timeout: BOOT }),
  title: (page) => page.waitForFunction(() => document.querySelector("#title")?.textContent),
  none: async () => {},
};

// a model's file as the page writes it, of a document as the page holds one; one with no history of its own made by
// `tagger` at `created`, which the file says as a session of theirs holding the model as a base
export async function modelBytes({ tagger, created, ...doc }) {
  const made = tagger || created ? [{ type: "base", at: created ?? "2026-11-01T00:00:00.000Z", ...(tagger ? { by: tagger } : {}), model: modelOf(doc) }] : [];
  return Buffer.from(await modelText({ ...doc, history: doc.history ?? await writeHistory(made) }));
}

// Drive's folders, said as a test means them, on a Drive fake: a browser's world's, or one under Node with no browser
// (fakes/google_drive_under_node.mjs)
export function foldersOn(drive) {
  // what went with each item deleted elsewhere, to bring back with it: Drive deletes what a folder holds along with it
  const removed = new Map();
  // a folder on Drive, said as a test means it; record: the fake's own
  const folderOf = (record) => {
    const f = {
      id: record.id, name: record.name, record,
      // anyone with the link reads it, by the site's key too; sharedWithUserAlone: the signed-in user's token alone
      public() { record.access = "public"; return f; },
      // no one by the link: Drive's sharing alone says who reads it
      private() { record.access = "private"; return f; },
      // its link sharing is the folder's it is in, with none of its own
      sharedAsItsFolder() { delete record.access; return f; },
      // Drive's sharing names no one on it to read it or add to it, the link's access kept; readableBy and writableBy
      // then name exactly those
      namesNoOne() { drive.readers.delete(record.id); drive.writers.delete(record.id); return f; },
      // Drive's sharing lets these users read it, and what it holds, and no one by the link: its members
      readableBy(...users) { record.access = "private"; drive.readers.set(record.id, new Set([...(drive.readers.get(record.id) ?? []), ...users.map((u) => u.email ?? u)])); return f; },
      sharedWithUserAlone() { drive.sharedWithUserAlone(record); return f; },
      viewableOnly() { drive.viewableOnly(record); return f; },
      // its sharing lets the user edit it again, after viewableOnly
      editableAgain() { drive.viewOnly.delete(record.id); return f; },
      writableBy(...users) { drive.writableBy(record, ...users.map((u) => u.email ?? u)); return f; },
      writableByAnyone() { drive.writableByAnyone(record); return f; },
      // anyone with its link may edit it, not only read it
      linkEditable() { drive.linkEdit.add(record.id); return f; },
      // these users alone may add to it, whoever could before
      writableOnlyBy(...users) { drive.writers.set(record.id, new Set(users.map((u) => u.email ?? u))); return f; },
      // its owner stops sharing it with these users: they neither read it nor add to it any more
      unsharedWith(...users) {
        for (const e of users.map((u) => u.email ?? u)) { drive.readers.get(record.id)?.delete(e); drive.writers.get(record.id)?.delete?.(e); }
        return f;
      },
      // the files it holds now, its folders' left out, made by this user's page: Google's per-file permission lets no
      // one else's page change them until they pick them (req/shell/data/drive-access)
      filesMadeBy(user) {
        for (const g of drive.files) if (g.parent === record.id && !g.folder) g.by = user.email ?? user;
        return f;
      },
      folder: (name, options = {}) => on.folder(name, { ...options, in: record }),
      // the study file a study's root holds as Study Setup left it (req/shell/ground-truth/setup), with these keys over
      // what it said before; id: Drive's, when the test names it
      saysStudy(keys = {}, { id } = {}) {
        const had = f.studyFile();
        if (had) on.rewriteFile(had, JSON.stringify({ ...f.study(), ...keys }));
        else f.holds({ name: STUDY_FILE, bytes: Buffer.from(JSON.stringify({ format: "rauntruth-study/3", ...keys })) }, { id, bySite: true });
        return f;
      },
      // the index file the study file names (req/shell/data/index): these images, numbered from 1 in the order given, in the
      // folders they name unless folders says them; made once, replaced after
      indexes(images, { folders } = {}) {
        const doc = { format: "rauntruth-images/1", built_by: "owner@acme.example", built_at: "2026-12-01T10:00:00.000Z",
          folders: folders ?? [...new Set(images.map((i) => i.folder))].map((id) => ({ id, name: images.find((i) => i.folder === id).path?.at(-1) ?? id })),
          images: images.map((i, k) => ({ n: k + 1, ...i })), next: images.length + 1, tags: { images: {}, folders: {} } };
        const bytes = Buffer.from(JSON.stringify(doc)), had = drive.files.find((g) => g.parent === record.id && g.name === IMAGES_FILE);
        if (had) on.rewriteFile(had, bytes); else f.holds({ name: IMAGES_FILE, bytes }, { bySite: true });
        return f.saysStudy({ index_file: (had ?? drive.files.find((g) => g.parent === record.id && g.name === IMAGES_FILE)).id });
      },
      // the index file holding this study index ({built_by, built_at, folders, images, next}) and these tags as given, each
      // over what it held where given, named in the study file (req/shell/data/index)
      holdsIndex(index, tags) {
        const had = drive.files.find((g) => g.parent === record.id && g.name === IMAGES_FILE), doc = had ? JSON.parse(had.bytes.toString()) : { tags: { images: {}, folders: {} } };
        const bytes = Buffer.from(JSON.stringify({ ...doc, format: "rauntruth-images/1", ...(index ?? {}), ...(tags ? { tags } : {}) }));
        if (had) on.rewriteFile(had, bytes); else f.holds({ name: IMAGES_FILE, bytes }, { bySite: true });
        return f.saysStudy({ index_file: (had ?? drive.files.find((g) => g.parent === record.id && g.name === IMAGES_FILE)).id });
      },
      // the index file holding these images too, beside those it holds, each by its id once (req/shell/data/index)
      alsoIndexes(images) {
        const had = drive.files.find((g) => g.parent === record.id && g.name === IMAGES_FILE), doc = had ? JSON.parse(had.bytes.toString()) : {};
        const held = doc.images ?? [], more = images.filter((i) => !held.some((h) => h.id === i.id));
        if (had && !more.length) return f;
        const folders = [...(doc.folders ?? []), ...[...new Set(more.map((i) => i.folder))].filter((id) => !(doc.folders ?? []).some((g) => g.id === id))
          .map((id) => ({ id, name: more.find((i) => i.folder === id).path?.at(-1) ?? id }))];
        f.indexes([...held.map(({ n, ...i }) => i), ...more], { folders });
        if (doc.tags) { const now = drive.files.find((g) => g.parent === record.id && g.name === IMAGES_FILE); on.rewriteFile(now, JSON.stringify({ ...JSON.parse(now.bytes.toString()), tags: doc.tags })); }
        return f;
      },
      // an image's own record ({tags, description}) as the study page on another device saves it (req/shell/data/annotations):
      // its record in the index file's tags, and the same fields of its index entry, the tags its folders give it kept;
      // image: its record or id
      annotatedElsewhere(image, own) {
        const had = drive.files.find((g) => g.parent === record.id && g.name === IMAGES_FILE), doc = JSON.parse(had.bytes.toString());
        const id = image.id ?? image, was = doc.tags?.images?.[id] ?? {}, now = { ...was, ...own };
        const images = (doc.images ?? []).map((i) => (i.id !== id ? i : { ...i, ...own, tags: effective(now.tags ?? [], [(i.tags ?? []).filter((t) => !(was.tags ?? []).includes(t))]) }));
        on.rewriteFile(had, JSON.stringify({ ...doc, images, tags: { images: { ...doc.tags?.images, [id]: now }, folders: doc.tags?.folders ?? {} } }));
        return f;
      },
      // the study lets those who may save to its data folders mark an image's areas too, or, on = false, its owners alone
      // (req/shell/data/areas-file)
      taggersMarkAreas: (on = true) => f.saysStudy({ areas_by: on ? "taggers" : "owner" }),
      // a data folder's previews file and its model summary, named in the study file by their ids (req/shell/study/reads)
      namesPreviews: (folder, file) => f.saysStudy({ previews: { ...f.study()?.previews, [folder.id ?? folder]: file.id ?? file } }),
      namesSummary: (folder, file) => f.saysStudy({ summaries: { ...f.study()?.summaries, [folder.id ?? folder]: file.id ?? file } }),
      // a study's root holding n data folders, Data 1 to Data n, each with m images and its previews file and model
      // summary, all named in the study file and its index: a study of that size as Study Setup leaves it
      holdsDataFolders(n, { images: m = 0 } = {}) {
        const data = Array.from({ length: n }, (_, k) => f.folder(`Data ${k + 1}`)), pictures = [];
        for (const d of data) {
          for (let i = 1; i <= m; i++) {
            const name = `${d.name} image ${i}.png`, g = d.holds({ name, bytes: Buffer.from(name) });
            pictures.push({ id: g.id, name, folder: d.id, path: [d.name], size: g.bytes.length, sha: null, modified: null });
          }
          d.holds({ name: "RaunTruth-previews.tiff", bytes: Buffer.from("previews") }, { bySite: true });
          d.holds({ name: "RaunTruth-models.json", bytes: Buffer.from("{}") }, { bySite: true });
        }
        const made = (d, name) => drive.files.find((g) => g.parent === d.id && g.name === name).id;
        f.indexes(pictures, { folders: data.map((d) => ({ id: d.id, name: d.name })) }).saysStudy({ folders: data.map((d) => d.id),
          previews: Object.fromEntries(data.map((d) => [d.id, made(d, "RaunTruth-previews.tiff")])),
          summaries: Object.fromEntries(data.map((d) => [d.id, made(d, "RaunTruth-models.json")])) });
        return f;
      },
      // the study file's record in the fake, or null; and what it says now, as the page left it
      studyFile: () => drive.files.find((g) => g.parent === record.id && g.name === STUDY_FILE) ?? null,
      study: () => { const g = f.studyFile(); return g && JSON.parse(g.bytes.toString()); },
      // an image and, beside it, its common model, a model's document as the page holds one (web/models/model_file.js),
      // in the file Save names for the image; editedBy: the name Drive gives as the model's last editor; the image's record
      async holdsWithModel(image, doc, { editedBy } = {}) {
        const held = f.holds(image);
        const model = f.holds({ name: modelName(image.name), mimeType: "application/json", bytes: Buffer.from(await modelText(doc)) });
        if (editedBy) model.editor = editedBy;
        return held;
      },
      // an image's areas file beside it, as the page writes it (req/shell/data/areas-file): these outlines of each kind, each
      // marked by `by` at `at`; madeBy: the user whose page made it (filesMadeBy); image: its record; the file's record
      holdsAreas(image, { damaged = [], interest = [] } = {}, { by = "owner@acme.example", at = "2026-12-01T10:00:00.000Z", madeBy } = {}) {
        const mark = (outline) => ({ outline, by, at });
        const doc = { format: AREAS_FORMAT, image: { name: image.name }, damaged: damaged.map(mark), interest: interest.map(mark) };
        const held = f.holds({ name: areasName(image.name), mimeType: "application/json", bytes: Buffer.from(areasText(doc)) }, { bySite: true });
        if (madeBy) held.by = madeBy.email ?? madeBy;
        return held;
      },
      // an image or file (images.mjs) in it; id, createdTime: Drive's, when the test names them; alsoIn: other
      // folders it is in too, as Drive lets a file sit in several; bySite: one the site made, which it may replace;
      // the fake's record
      holds({ name, mimeType, bytes }, { id, createdTime, alsoIn = [], bySite = false } = {}) {
        return drive.file({ name, mimeType, bytes, parent: record.id, mine: bySite, ...(id ? { id } : {}), ...(createdTime ? { createdTime } : {}),
          ...(alsoIn.length ? { also: alsoIn.map((g) => g.id ?? g) } : {}) });
      },
    };
    return f;
  };
  const on = {
    // a Drive folder, in another (a folder handle or an id) or at the top; id: its Drive id, when the test names it;
    // bySite: one the site made, as holds() says
    folder(name, { in: parent, id, bySite = false } = {}) { return folderOf(drive.folder({ name, parent: parent?.id ?? parent ?? null, mine: bySite, ...(id ? { id } : {}) })); },
    studyFolder: (study) => folderOf(drive.rootOf(study)),
    // a file someone removes from Drive, renames, or moves to another folder (a folder handle or an id), elsewhere than on the page
    removeFile(file) {
      const taken = [file];
      for (const g of taken) taken.push(...drive.files.filter((h) => h.parent === g.id && !taken.includes(h)));
      for (const g of taken) drive.files.splice(drive.files.indexOf(g), 1);
      removed.set(file, taken);
    },
    // a file someone puts in Drive's bin elsewhere than on the page: still there by its id, left out of every listing
    trashFile(file) { file.trashed = true; file.modified = drive.tick(); },
    // a file or folder back as it was: taken out of Drive's bin, or one removed brought back under its id, as a case puts the
    // world back after its change
    restoreFile(file) { const record = file.record ?? file; record.trashed = false; for (const g of removed.get(record) ?? [record]) if (!drive.files.includes(g)) drive.files.push(g); removed.delete(record); },
    renameFile(file, name) { file.name = name; file.modified = drive.tick(); },
    moveFile(file, folder) { file.parent = folder.id ?? folder; },
    // a file someone saves anew elsewhere than on the page, another person's session, say: its bytes replaced, the old kept
    // as a revision
    rewriteFile(file, bytes) {
      if (drive.write) return void drive.write(file, bytes);
      file.revisions.push({ id: String(file.revisions.length + 1), bytes: file.bytes, modifiedTime: file.modified, keepForever: !!file.keepsHead });
      file.bytes = Buffer.from(bytes); file.modified = drive.tick();
    },
    // a folder the fake already holds, by its record or id, said as a test means it
    of: (folder) => folderOf(folder.id ? folder : drive.get(folder)),
    // an image or file at Drive's top, in no folder, as a folder holds one
    file: (image, options) => folderOf({ id: null }).holds(image, options),
    // Drive answering each listing in pages of at most `most` entries, the first of them empty, as it may; null: in one
    // page, as far as the listing's own page size goes
    answersInPages(most = 1) { drive.pages = most; return on; },
  };
  return on;
}

// what the page shows, read in it: fn only reads (tests-aaa-or-explained holds it to that)
export const look = (page, fn, arg) => page.evaluate(fn, arg);

// a person's act made in the page, where no verb of Playwright's makes it, ending once the work it set off has
export async function act(page, fn, arg) {
  const r = await page.evaluate(fn, arg);
  await settled(page);
  return r;
}

// the browser's file pickers on the page's device (fakes/file_picker.mjs: picks, cancels, savesAs, cancelsSave, and what
// they were asked), whether its browser shows a save dialog, and Google's picker there (fakes/google_picker.mjs)
export const filePickerOf = (page) => filePicker(page.context());
export { asksWhereToSave } from "./fakes/file_picker.mjs";
export const googlePickerOf = (page) => googlePicker(page.context());
export const copied = (page) => page.evaluate(() => [...(window.clipboardCopies ?? [])]);
export const opened = (page) => page.evaluate(() => [...(window.openedTabs ?? [])]);
export const mailed = (page) => page.evaluate(() => [...(window.mailed ?? [])]);
const tabIs = async (page, hidden) => {
  await page.evaluate((hidden) => { window.tabAndWorker.hidden = hidden; document.dispatchEvent(new Event("visibilitychange")); }, hidden);
  await settled(page);
};
export const tabHidden = (page) => tabIs(page, true);
export const tabShown = (page) => tabIs(page, false);
export const workerAsks = (page) => page.evaluate(() => window.tabAndWorker.siteAsks);
export const workerAskedPast = (page, n, o) => untilShown(page, (n) => window.tabAndWorker.siteAsks > n && window.tabAndWorker.siteAsks, n, o);

// what an act made the browser save: its suggested name and its text
export async function download(page, acting) {
  const saved = page.waitForEvent("download");
  await acting();
  const file = await saved, bytes = fs.readFileSync(await file.path());
  return { name: file.suggestedFilename(), text: bytes.toString("utf8"), bytes };
}
// how many files the browser saved while acting
export async function downloadsDuring(page, acting) {
  let saved = 0;
  const count = () => saved++;
  page.on("download", count);
  try { await acting(); } finally { page.off("download", count); }
  return saved;
}

// the tab an act opens (a link to a new tab), once loaded, its acts ending as a device's pages' do
export async function newTab(page, acting) {
  const opening = page.waitForEvent("popup");
  await acting();
  const tab = await opening;
  await tab.waitForLoadState();
  return settle(tab);
}
// each text a part of the page showed, shown, since the page opened, once each, on a device that recordsTexts it
export const textsSaid = (page, selector) => page.evaluate((s) => [...new Set(window.textsSaid?.[s] ?? [])], selector);
// what the site serves at an address, read as JSON as the page fetches it
export const served = (page, address) => page.evaluate(async (a) => (await fetch(a)).json(), address);

// an error thrown in the page, uncaught, as a fault of the page's own code throws one, in a task of its own
export const errsInPage = (page, message) => page.evaluate((m) => {
  const c = new MessageChannel();
  c.port1.onmessage = () => { throw new Error(m); };
  c.port2.postMessage(0);
}, message);

export async function shot(page, dir, name, of) {
  if (dir) await (of ? page.locator(of) : page).screenshot({ path: path.join(dir, name + ".png") });
}

export async function seemsOnline(page, on = true) {
  // the tab's later visits told the same, as a browser's tab stays offline over a reload
  await page.evaluate((on) => {
    window.deviceTraits = { ...window.deviceTraits, online: on };
    sessionStorage.setItem("world-traits", JSON.stringify({ ...JSON.parse(sessionStorage.getItem("world-traits") ?? "{}"), online: on }));
    dispatchEvent(new Event(on ? "online" : "offline"));
  }, on);
  await settled(page);
}

// the page's next dialog (a confirm, an alert) answered as a person answers it, yes or no, its message added to heard
export const answersDialog = (page, yes, heard = []) => {
  page.once("dialog", (d) => { heard.push(d.message()); return yes ? d.accept() : d.dismiss(); });
  return heard;
};
// a time's day as the page says it, in its words (en-US)
export const dayAsSaid = (at) => new Date(at).toLocaleDateString("en-US");
// whether the page's summary counts inside each point ([x, y] in the image's pixels) as its mask stands
export const countedAt = (page, points) => page.evaluate((ps) => ps.map(([x, y]) => shellForTests.mask.inside(x, y)), points);
// the time the page's clock says, as Date.now() there gives it
export const clockOf = (page) => page.evaluate(() => Date.now());
// the addresses a cache of the page's (Cache Storage) holds; the cache emptied, as the browser may empty it
export const cachedIn = (page, cache) => page.evaluate(async (c) => (await (await caches.open(c)).keys()).map((q) => q.url), cache);
export const cacheEmptied = (page, cache) => page.evaluate(async (c) => { const k = await caches.open(c); for (const q of await k.keys()) await k.delete(q); }, cache);

// cutting: under work the test holds back (held.mjs), which then meets the time passed, the page not let come to rest
export async function timePasses(page, ms, { cutting = false } = {}) {
  await page.context().clock.fastForward(ms);
  if (!cutting) await settled(page);
}
// the date on a device dated() set to when, back or ahead, its clock running on from there: no timer fires for the
// time skipped
export async function dateIs(page, when) {
  await page.context().clock.setSystemTime(when);
  await settled(page);
}

// the annotating task open and its item ({task, item}), as the shell holds them, or null
export const openTask = (page) => page.evaluate(() => window.shellForTests.tasks.current());
// a file of TestStudy's, by its path in the study, as the repo holds it
export const testStudyFile = (file) => fs.readFileSync(path.join(REPO, TEST_STUDIES, "teststudy", file), "utf8");

export async function choosesFile(page, acting, file) {
  const chooser = page.waitForEvent("filechooser");
  await acting();
  await (await chooser).setFiles(file);
}

export const recordsKept = (page, name, store) => page.evaluate(([name, store]) => new Promise((ok, no) => {
  const q = indexedDB.open(name);
  q.onerror = () => no(q.error);
  q.onsuccess = () => {
    const count = q.result.transaction(store).objectStore(store).count();
    count.onsuccess = () => { q.result.close(); ok(count.result); };
  };
}), [name, store]);

// every question the page asks from here on (a confirm, an alert) accepted
export const acceptsDialogs = (page) => page.on("dialog", (d) => d.accept());
// the model a study's page holds, as the study's own test surface gives it (window[study].model()), null for none yet;
// untilModeled: that model once it holds one, and, given said (a function of the model, or its source, run in the
// page), one said holds of
export const studyModel = (page, study) => page.evaluate((s) => window[s]?.model() ?? null, study);
// another read of a study's own test surface (window[study][part](), e.g. its walk's place: current())
export const studySays = (page, study, part) => page.evaluate(([s, p]) => window[s][p](), [study, part]);
export const untilModeled = (page, study, said = () => true, o) =>
  untilShown(page, `(() => { const m = window[${JSON.stringify(study)}]?.model(); return m && (${said})(m) ? m : null; })()`, undefined, o);
// the page's clock skipped ms ahead, as after the computer slept, its timers left as they were (Date.now)
export const clockSkips = (page, ms) => page.evaluate((ms) => { const was = Date.now; Date.now = () => was() + ms; }, ms);
// the instant of h:m:s on the device's clock, days before today
export const localTime = (days, h, m, s = 0) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, m, s, 0); return d.toISOString(); };
// how long each of the page's waits may take from here on, where a case's steps are known to take longer than one step
export const waitsUpTo = (page, ms) => page.setDefaultTimeout(ms);
// the element holding the keyboard now; kept() then says whether that same element is still on the page and holds the
// keyboard, with its classes and its text
export async function focusedNow(page) {
  const held = await page.evaluateHandle(() => document.activeElement);
  return { kept: () => held.evaluate((e) => ({ same: e.isConnected && document.activeElement === e, classes: [...e.classList], text: e.textContent,
    active: document.activeElement?.outerHTML.slice(0, 80) })) };
}

// The stand-in worker the page runs in place of the study's Python: it says the study ready as ANSWERS has it
// (web-tests/test_study_runs.py's write_answers), answers a run from runs by the study's id where given, a call of a
// study ANSWERS names live from that study's own Python (through /py, which standIn serves), and any other call with
// ANSWERS' count and mask; an image handed it is kept as self.lastOpen. opensImages: it answers an image handed it as
// opened, with ANSWERS' opened and its planes, rather than holding it for a call of the study's Python
export const standInWorker = ({ runs = {}, opensImages = false } = {}) => EARLY + `
const A = await (await fetch("answers.json")).json();
const RUNS = ${JSON.stringify(runs)};
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
let id = new URL(self.location.href).searchParams.get("study");
postMessage({ type: "ready", info: A.ready[id], heap: 0, files: 0, code: "standin0" });
onmessage = async ({ data: m }) => {
  if (m.type === "study") { id = m.id; postMessage({ type: "ready", info: A.ready[id], heap: 0, files: 0, code: "standin0" }); }
  else if (m.type === "open") {
    self.lastOpen = { name: m.name, bytes: new Uint8Array(m.bytes) };
    if (${opensImages}) { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
    else postMessage({ type: "held" });
  }
  else if (m.type === "call" && m.action === "run" && RUNS[id]) postMessage({ type: "result", action: "run", meta: RUNS[id], bytes: null, echo: m.echo });
  else if (m.type === "call" && A.live?.includes(id)) try {
    let s = ""; for (let k = 0; k < self.lastOpen.bytes.length; k += 32768) s += String.fromCharCode(...self.lastOpen.bytes.subarray(k, k + 32768));
    const r = await (await fetch("/py", { method: "POST", body: JSON.stringify({ id, name: self.lastOpen.name, bytes: btoa(s), action: m.action, args: m.args, damaged: m.damaged }) })).json();
    if (r.error) throw new Error(r.error);
    const b = r.bytes == null ? null : bytes(r.bytes);
    postMessage({ type: "result", action: m.action, meta: r.meta, bytes: b, echo: m.echo }, b ? [b.buffer] : []);
  } catch (e) { postMessage({ type: "error", text: String(e.message || e) }); }
  else if (m.type === "call") { const b = bytes(A.mask); postMessage({ type: "result", action: m.action, meta: A.count, bytes: b, echo: m.echo }, [b.buffer]); }
};`;

// The site served for a page test, a browser launched on it and its world: answers, the stand-in worker's (above), or
// a worker that never answers; studies: the list of studies the site serves, a file of the test's; runs: the stand-in's
// answers to a run, by study; opensImages: the stand-in's, as standInWorker takes it; serves: more addresses the test answers
// itself, as serveSite takes them
export async function testWorld({ answers, studies, runs, opensImages, serves = {} } = {}) {
  const asked = [], served = {
    "/web/worker.js": answers ? standInWorker({ runs, opensImages }) : "",
    ...(answers ? { "/web/answers.json": { file: answers } } : {}),
    ...(studies ? { "/web/studies.json": { file: studies } } : {}),
    ...serves,
  };
  const { origin, server } = await serveSite(served);
  server.on("request", (q) => asked.push(new URL(q.url, origin).pathname));
  const browser = await launch(pw), w = world(browser, origin);
  return Object.assign(w, {
    origin,
    serves(address, file) { served[address] = { file }; return w; },
    requested: (pattern) => asked.filter((p) => (typeof pattern === "string" ? p === pattern : pattern.test(p))),
    async end() { await browser.close(); server.close(); },
  });
}

export function world(browser, origin) {
  const shared = worldOf(browser), drive = driveIn(shared), google = signInIn(shared), folders = foldersOn(drive);
  const box = dropboxIn(shared), boxed = foldersOn(box), microsoft = microsoftIn(shared), clouded = foldersOn(microsoft);
  // what a file or folder is said on: the storage system that holds it
  const holding = (item) => { const f = item?.record ?? item; return box.holds(f) ? boxed : microsoft.holds(f) ? clouded : folders; };
  // a storage system whose studies are known by a link: its files, and what goes wrong with it
  const linked = (fake, on) => ({
    folder: on.folder, file: on.file,
    // a study whose own folder is this one, by its link; a new one where none is given
    study(id, folder = on.folder(id)) {
      const root = fake.linkOf(folder.record);
      w.studies.edit(id, (m) => ({ ...m, root, files: { ...m.files, from: ["store"] } }));
      w.studies.editList((list) => (Array.isArray(list) ? list.map((m) => (m.id === id ? { ...m, root } : m)) : list));
      return folder;
    },
    linkOf: (item) => fake.linkOf(item.record ?? item),
    calls: () => [...fake.calls], asked: () => [...fake.asked],
    tokenRunsOut() { fake.revokeAll(); return w; },
    throttles(on = true) { fake.outage = on ? "throttled" : null; return w; },
    down(on = true) { fake.outage = on ? "down" : null; return w; },
  });
  // the key of a study given by its id or its root folder (web/shell/study_key.js): a shipped study's is its id, whichever was given
  function keyFor(study) {
    const roots = new Map(studyDirs(REPO).map(({ id, dir }) => [id, w.studies.editsOf(id).reduce((m, edit) => edit(m) ?? m, studyManifest(dir)).root]));
    if (typeof study === "string") {
      if (roots.has(study) && !roots.get(study)) throw new Error(`"${study}" has no root folder, so no list of studies holds it`);
      return study;
    }
    const f = study.record ?? study;
    const [kind, link, id] = box.holds(f) ? ["dropbox", box.linkOf(f), box.linkOf(f).replace(/&dl=0$/, "")]
      : microsoft.holds(f) ? ["onedrive", microsoft.linkOf(f), microsoft.linkOf(f).replace(/\?e=.*$/, "")]
        : ["drive", `https://drive.google.com/drive/folders/${f.id}`, f.id];
    return [...roots].find(([, root]) => root === link)?.[0] ?? keyOf({ kind }, id);
  }
  // a list of studies as kept, with these on it, added now
  const listing = (kept, studies, now = Date.now()) => studies.map(keyFor).reduce((list, key) => added(list, key, now), kept);
  const w = {
    browser, drive, google, site: settingsIn(shared), studies: studiesIn(shared),
    github: (() => {
      const repo = githubIn(shared), github = {
        serves(study, files) { repo.serves(study, files); return github; },
        down(on = true) { repo.outage = on; return github; },
        holds(fn) { repo.hold = fn; return github; },
        get calls() { return repo.calls; },
      };
      return github;
    })(),

    folder: folders.folder, studyFolder: folders.studyFolder, file: folders.file, of: folders.of,
    ...Object.fromEntries(["removeFile", "trashFile", "restoreFile", "renameFile", "moveFile", "rewriteFile"].map((verb) => [verb, (item, ...more) => holding(item)[verb](item, ...more)])),
    dropbox: linked(box, boxed),
    oneDrive: {
      ...linked(microsoft, clouded),
      dayRunsOut() { microsoft.endSignIns(); return w; },
      answers(answer) { microsoft.answer = answer; return w; },
    },
    // Drive answering nothing, every request to it failing, until told it is back
    driveDown(on = true) { drive.outage = on ? "down" : null; return w; },
    // Google throttling the site's Drive downloads, a file's details still answering, until told it no longer does
    driveThrottles(on = true) { drive.outage = on ? "throttled" : null; return w; },
    // Drive answering each listing in pages, the app folder's too (foldersOn's answersInPages)
    driveAnswersInPages(most = 1) { folders.answersInPages(most); google.pages = most; return w; },
    // Drive's answers held back until the promise each call is given settles (held.mjs), or none held: null
    driveHolds(hold) { drive.hold = hold ?? (() => null); return w; },
    // a call Drive fails as the network may fail one, where fails(call) says so
    driveFails(fails) { drive.fails = fails ?? (() => false); return w; },
    // what Drive was asked ({began, answered, ...the request}), the page's every write, a file it holds by id, every file
    driveCalls: () => [...drive.calls],
    driveWrites: () => [...drive.writes],
    driveFile: (id) => drive.get(id),
    driveFiles: () => [...drive.files],
    // the next call to Drive matching match(call), once it is answered; the ids of the studies whose own folders Drive holds
    nextDriveCall: (match) => drive.next(match),
    studiesOnDrive: () => [...drive.studies],
    // Drive refusing every change of an item's sharing, as it refuses a sign-in whose scope does not reach the item, until
    // told it no longer does
    driveRefusesSharing(on = true) { drive.refuseSharing = on; return w; },
    // the sharing the page gave and took off ([name, what] each)
    driveShared: () => [...drive.shared],
    driveUnshared: () => [...drive.unshared],
    // the studies whose own root the fake holds with a settings file in it, which a device new to the site reads for the
    // Study Directory (req/shell/study/directory)
    studiesWithSettings: () => drive.studies.filter((id) => settingsOf(id)),
    // Google's sign-in answers held back until the promise each is given settles, or none held: null
    googleHolds(hold) { google.hold = hold ?? (() => null); return w; },
    // Drive failing the page's writes alone, or a file's details alone, until told it no longer does
    driveRefusesWrites(on = true) { drive.outage = on ? "writes" : null; return w; },
    driveDetailsDown(on = true) { drive.outage = on ? "details" : null; return w; },
    // Drive giving no SHA-256 for any file, as it gives none for some; (false) it gives them again
    driveWithoutChecksums(on = true) { drive.checksums = !on; return w; },
    // Drive's thumbnail of a PNG the picture itself, its shape kept
    driveThumbnailsArePictures() { drive.ownThumbs = true; return w; },
    // the files whose thumbnails the page asked Drive for, those it kept a revision of forever, the calls Drive is
    // answering now
    driveThumbnails: () => [...drive.thumbs],
    driveKeptForever: () => [...drive.keptForever],
    driveBusy: () => drive.inflight,
    // what the page asked Google's sign-in for, oldest first
    googleAsked: () => [...google.asked],
    // Google taking the tokens it gave again, after a device's googleRefusesTokens()
    googleHonoursTokens() { for (const t of google.tokens.values()) t.revoked = false; return w; },
    // Google's answers to the page's reads of the app folder held back until the promise each read ({find, token}: find, the
    // lookup of the settings file by its name, else the file's own body) is given settles; null for none, as the
    // hold given may return
    // what Google's window answers next: "grant", "deny" (the user cancels it), "blocked" (the browser blocks it), "closed"
    googleAnswers(answer) { google.answer = answer; return w; },
    // how often the page has loaded Google's sign-in script
    googleScriptLoads: () => google.scriptLoads,
    googleHoldsReads(hold) { google.holdRead = hold ?? (() => null); return w; },
    // the page's calls to Google's APIs so far ("METHOD url"), and a promise of its next one
    googleCalls: () => [...google.calls],
    nextGoogleCall: () => google.next(),

    // a Google account, the one Google's window signs in next
    user(email) {
      let name = email, picture = null, withheld = [];
      google.answersAs({ email, name });
      const user = {
        email,
        get name() { return name; },
        get picture() { return picture; },
        get scopes() { return SCOPES.split(" ").filter((s) => !withheld.includes(s)).join(" "); },
        named(n) { name = n; google.answersAs({ email, name, picture }); return user; },
        // the picture Google's account details give, at that address
        pictured(url) { picture = url; google.answersAs({ email, name, picture }); return user; },
        // a scope Google leaves out of their token, its box unticked
        without(...scopes) { withheld = scopes; google.withhold = scopes; return user; },
        // the settings file another device of theirs left on Drive
        savedSettings(record) { google.savedSettings(email, record); return user; },
        // the list of studies there with these on it, as another device of theirs that opened them left it: in a file the page saved,
        // among what this account changed, where the page then reads it
        listsStudies(...studies) {
          const said = user.settingsSaved() ?? {}, own = said[WHOSE]?.layers?.[said[WHOSE].of], now = Date.now();
          if (!studies.length) return user;
          if (own) own.values[STUDIES] = listing(own.values[STUDIES], studies, now);
          return user.savedSettings({ ...said, [STUDIES]: listing(said[STUDIES], studies, now) });
        },
        // the settings file on their Drive now, as the page last saved it, or null for none
        settingsSaved() { const f = google.settings.find((x) => x.owner === email); return f ? JSON.parse(f.body) : null; },
        // every settings file on their Drive, each {id, said}: what the page saved in it
        settingsFiles: () => google.settings.filter((x) => x.owner === email).map((x) => ({ id: x.id, said: JSON.parse(x.body) })),
        // Drive's sharing lets them add to the study's listed data folders (its study file's folders), which lets them save its
        // ground truth (req/shell/data/roles); a study that lists none is given a data folder of its own, outside its root and
        // read by anyone with the link, which its study file then lists; with no study named, every study's
        annotates(...studies) {
          for (const study of studies.length ? studies : drive.studies) {
            const root = folders.of(drive.rootOf(study)), listed = root.study()?.folders;
            const data = Array.isArray(listed) && listed.length ? listed : (root.saysStudy({ folders: [folders.folder("Data").public().id] }), root.study().folders);
            for (const id of data) drive.writableBy(id, email);
          }
          return user;
        },
        // Drive's sharing lets them add to the folder, which makes them its study's manager
        manages(folder) { drive.writableBy(folder.record ?? folder, email); return user; },
        // Drive's sharing lets them read the folder, which makes them a member of the study it is the root of
        // (req/shell/study/members)
        memberOf(folder) { (folder.readableBy ? folder : foldersOn(drive).of(folder)).readableBy(email); return user; },
      };
      return user;
    },
    tagger(...studies) {
      w.site.withGoogle();
      return w.user(TAGGER).named("Acme Tagger").savedSettings(null).annotates(...studies);
    },
    visitorWithLink(folder) {
      w.site.withoutGoogleClient();
      return w.device().remembersDriveLink(folder);
    },

    device() {
      const kept = {}, visit = {}, options = { viewport: { width: 1400, height: 900 } };
      const cached = [], served = [], databases = [], hearing = [], logs = [], testStudyFiles = [], texts = [];
      const answering = [];
      let widerFont = false, traits = null, motions = false, opensTabs = false, clipboard = false, dated = null;
      let who = null, boxUser = null, left = 3599e3, granted, known, welcome, drafts = [], directory = null, worker = false, profile = false, given = null, held, waiting, remember = true, ctx = null, sizeKeywords = true, displayMotion = true, counted = false, knowsFile = false, in3d = false, python = false, keepsLog = false;
      const device = {
        // signed in on the device, Google's token lasting left ms; token: its value, for a test that checks what
        // carried it, else one of the sign-in fake's; unsaved: the settings' keys changed here since Drive last had
        // them; scopes: what the token kept may do, in place of what the user's would, as one granted before the page
        // asked for more; learned: what the page last learned from Google for them, kept with the sign-in ({ members })
        signedInAs(user, { tokenLeft = left, token, unsaved, scopes, learned } = {}) { who = user; left = tokenLeft; held = token; waiting = unsaved; granted = scopes; known = learned; boxUser = null; return device; },
        // signed in with Dropbox on the device in place of Google, as a user or an email, Dropbox's token lasting left ms
        signedInWithDropboxAs(user, { tokenLeft: lasts = 4 * 3600e3 } = {}) { boxUser = { email: user.email ?? user, name: user.name ?? user, left: lasts, with: "dropbox" }; who = null; return device; },
        // the same with Microsoft, its token lasting left ms, and what renews it with no window dayLeft
        signedInWithMicrosoftAs(user, { tokenLeft: lasts = 3599e3, dayLeft = 20 * 3600e3 } = {}) { boxUser = { email: user.email ?? user, name: user.name ?? user, left: lasts, day: dayLeft, with: "microsoft" }; who = null; return device; },
        // the id of the signed-in user's settings file in their app folder kept from an earlier visit, as a device keeps
        // it once it has looked the file up: the page reads the file with no lookup first
        knowsSettingsFile() { knowsFile = true; return device; },
        // the opening popup's answer kept ("google", "anonymous"), or null for none yet; remembered: whether its
        // Remember this choice was ticked
        welcomed(answer, { remembered = true } = {}) { welcome = answer; remember = remembered; return device; },
        keeps(keys) { Object.assign(kept, keys); return device; },
        // these studies on this computer's own list, beside those it holds, as if each was opened here before
        listsStudies(...studies) { return studies.length ? device.keeps({ [STUDIES]: listing(kept[STUDIES], studies) }) : device; },
        // the study list's settings files read on this device before (req/shell/study/directory), each rooted study as the list names it,
        // with what its file said where entries gives it: {id: {title, stage, description}}
        keepsStudyDirectory(entries = {}) { directory = entries; return device; },
        // the Edit History window open, as after a press of its button earlier in the visit (it opens closed)
        withEditHistoryShown() { visit["rauntruth-gt-history"] = "on"; return device; },
        // ground-truth drafts kept, as device_storage.mjs reads them back
        keepsDrafts(records) { drafts = records; return device; },
        // the Drive dialog's folder link kept from before
        // the images of a study opened lately on the device, as the Image box's selector lists them: [file, when] each
        openedLately(study, ...opened) {
          const was = JSON.parse(kept["rauntruth-drive-recent"] ?? "[]");
          kept["rauntruth-drive-recent"] = JSON.stringify([...was, ...opened.map(([f, at]) => ({ id: f.id, name: f.name, path: [], study, at }))]);
          return device;
        },
        remembersDriveLink(folder) { kept["rauntruth-drive-link"] = JSON.stringify(`https://drive.google.com/drive/folders/${folder.id ?? folder}`); return device; },
        // entries of a cache the page keeps ({ url, bytes, headers }), there before the page reads it; the page's
        // window.worldCached settles once they are
        keepsCached(cache, entries) {
          cached.push(...entries.map((e) => ({ cache, url: e.url, headers: e.headers || {}, bytes: Buffer.from(e.bytes).toString("base64") })));
          return device;
        },
        // an IndexedDB database the page keeps, its one store holding records under the keys given ([[key, value]]),
        // there before the page reads it; the page's window.worldCached settles once it is
        keepsDatabase(name, store, records) { databases.push({ name, store, records }); return device; },
        withWorker() { worker = true; return device; },
        // the site's service worker stood in for, ready and answering at once (fakes/tab_and_worker.mjs: workerAsks())
        withStandInWorker() { worker = "stand-in"; return device; },
        // what its pages draw counted from before their own scripts run (page_counts.mjs), the page's animations off,
        // as their user may set, so that no transition's frames are counted
        countsDrawing() { counted = true; kept["rauntruth-motion"] = "false"; return device; },
        // an engine that cannot move a height to a part's own (auto), as Firefox and Safari: CSS.supports says so of
        // interpolate-size, and the stylesheet's asking for it is undone
        withoutSizeKeywordMotion() { sizeKeywords = false; return device; },
        // an engine that moves no display, as Firefox: what the stylesheet asks to keep on show through a transition
        // goes at once
        withoutDisplayMotion() { displayMotion = false; return device; },
        // a font that sets buttons' text wider, as some machines' does
        withWiderFont() { widerFont = true; return device; },
        kept() { profile = true; return device; },
        // a device of this much memory, in gigabytes, as navigator.deviceMemory says it (fakes/device_traits.mjs)
        withMemory(gb) { traits = { ...traits, memory: gb }; return device; },
        // a device whose browser says it is offline from the start, its network as it is (seemsOnline() turns it)
        seemingOffline() { traits = { ...traits, online: false }; return device; },
        // the page's motions recorded from its first script, for the motions' readers (page_motions.mjs)
        recordsMotions() { motions = true; return device; },
        // the tabs the page opens open too, besides being kept (fakes/new_tabs.mjs)
        opensTabs() { opensTabs = true; return device; },
        // the browser lets the page write to the clipboard
        allowsClipboard() { clipboard = true; return device; },
        // the date is this on the device, its clock then running; timePasses() moves it on
        dated(when) { dated = when ?? Date.now(); return device; },
        // Python's heavy files served whole from jsDelivr, for a case that keeps or runs Python; else each comes empty
        keepsPython() { python = true; return device; },
        keepsItsLog() { keepsLog = true; return device; },
        // TestStudy's view layer served to this device drawing in 3D as well as 2D, so a stack opens in 3D there
        // (req/shell/study/viewer-choice)
        drawsTestStudyIn3d() { in3d = true; return device; },
        // each text the parts the selectors name show, while shown, kept from the page's first script (textsSaid())
        recordsTexts(...selectors) { texts.push(...selectors); return device; },
        // a file of TestStudy's, by its path in the study, served to this device as body (a script)
        servesTestStudyFile(file, body) { testStudyFiles.push([file, body]); return device; },
        // study id's study.json as this device alone is served it, with these keys; what a real study's owner sets (its
        // stage, article, channels and ground truth's areas and ring) is its settings file's, said there instead
        withStudy(id, keys) {
          const { stage, article, channels, groundTruth, ...rest } = keys, root = drive.rootOf(id) && folders.of(drive.rootOf(id));
          if (!root?.studyFile()) { served.push([id, keys]); return device; }
          const { areas, ring, ...truthRest } = groundTruth ?? {}, said = { stage, article, channels };
          root.saysStudy({ ...Object.fromEntries(Object.entries(said).filter(([, v]) => v !== undefined)),
            ...(areas !== undefined || ring !== undefined ? { truth: { ...root.study().truth, ...(areas !== undefined ? { areas } : {}), ...(ring !== undefined ? { ring } : {}) } } : {}) });
          served.push([id, { ...rest, ...(Object.keys(truthRest).length ? { groundTruth: truthRest } : {}) }]);
          return device;
        },
        // an address its pages ask for (a glob, as Playwright's routes take one) answered as the test says, { status,
        // contentType, body }, in place of the site's file
        answers(address, answer) { answering.push([address, answer]); return device; },
        // a browser context made elsewhere, which then holds what the device keeps
        on(context) { given = context; return device; },
        // the browser context's own options (a viewport, a user agent, a clock)
        with(more) { Object.assign(options, more); return device; },
        // the device's browser context, made on first need with all it holds
        async context() {
          if (ctx) return ctx;
          ctx = given || (profile ? await keptContext(pw, options, shared) : await browser.newContext(options));
          if (!sizeKeywords) await ctx.addInitScript(() => {
            const supports = CSS.supports;
            CSS.supports = (...a) => !/interpolate-size/.test(a[0]) && supports.apply(CSS, a);
            const sheet = new CSSStyleSheet();
            sheet.replaceSync(":root { interpolate-size: numeric-only !important; }");
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
          });
          if (!displayMotion) await ctx.addInitScript(() => {
            const sheet = new CSSStyleSheet();
            sheet.replaceSync("*, *::before, *::after { transition-behavior: normal !important; }");
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
          });
          if (widerFont) await ctx.addInitScript(() => {
            const sheet = new CSSStyleSheet();
            sheet.replaceSync("button { letter-spacing: 0.5px; }");
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
          });
          if (python) cdnServesPython(ctx);
          await ctx.addInitScript((t) => {
            let told = {};
            try { told = JSON.parse(sessionStorage.getItem("world-traits") ?? "{}"); } catch { /* a page with no storage of its own keeps the device's */ }
            window.deviceTraits = { ...t, ...told };
          }, traits ?? {});
          if (motions) await recordMotions(ctx);
          if (opensTabs) await ctx.addInitScript(() => { window.opensTabs = true; });
          if (clipboard && CLIPBOARD.length) await ctx.grantPermissions(CLIPBOARD);
          if (dated) await ctx.clock.install({ time: dated });
          if (keepsLog) await logKeptInTheBrowser(ctx);
          if (counted) await ctx.addInitScript(installCounts);
          if (texts.length) await ctx.addInitScript((sels) => {
            window.textsSaid = {};
            new MutationObserver(() => {
              for (const s of sels) { const n = document.querySelector(s); if (n && !n.hidden) (window.textsSaid[s] ??= []).push(n.textContent); }
            }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
          }, texts);
          for (const [file, body] of testStudyFiles) await ctx.route(`**/studies/teststudy/${file}`, (route) => route.fulfill({ contentType: "text/javascript", body }));
          if (in3d) await ctx.route("**/studies/teststudy/web/model-view-layer/layer.js", (route) => route.fulfill({ contentType: "text/javascript",
            body: fs.readFileSync(path.join(REPO, TEST_STUDIES, "teststudy/web/model-view-layer/layer.js"), "utf8").replace(/^export const on3d = false;$/m, "export const on3d = true;") }));
          for (const [id, keys] of served) studiesOf(ctx).edit(id, (m) => ({ ...m, ...keys }));
          for (const [address, answer] of answering) await ctx.route(address, (route) => route.fulfill(answer));
          for (const fn of hearing) ctx.on("request", (r) => fn(r.url()));
          for (const fn of logs) ctx.on("console", (m) => fn({ type: m.type(), text: m.text() }));
          const seed = { ...kept };
          if (directory) {
            let list = [];
            try { list = JSON.parse(fs.readFileSync(path.join(REPO, "web", "studies.json"), "utf8")); } catch { /* the build has not made the list: the edits do */ }
            for (const edit of studiesIn(shared).listEdits()) list = edit(list) ?? list;
            seed["rauntruth-study-directory"] = JSON.stringify(Object.fromEntries((Array.isArray(list) ? list : []).filter((m) => m.root).map((m) => [m.id, { ...directory[m.id], signedIn: !!(who ?? boxUser) }])));
          }
          if (who) {
            const record = google.signedIn({ email: who.email, name: who.name, picture: who.picture, scopes: granted ?? who.scopes, token: held, until: Date.now() + left });
            const fileId = knowsFile ? google.settings.find((f) => f.owner === who.email)?.id : undefined;
            seed["rauntruth-google-sign-in"] = JSON.stringify({ ...record, ...(waiting ? { changed: waiting } : {}), ...(known ? { learned: known } : {}), ...(fileId ? { fileId } : {}) });
          }
          if (boxUser?.with === "microsoft") {
            const { email, name } = boxUser, got = microsoft.issue({ email, name, until: Date.now() + boxUser.day }), { tid, oid } = JSON.parse(Buffer.from(got.id_token.split(".")[1], "base64url").toString());
            microsoft.keepsSettings(email);
            seed["rauntruth-microsoft-sign-in"] = JSON.stringify({ user: { id: `${tid}.${oid}`, name, email, picture: null }, token: got.access_token, until: Date.now() + boxUser.left, scopes: got.scope, asked: got.scope, renews: { by: got.refresh_token, until: Date.now() + boxUser.day } });
          }
          if (boxUser?.with === "dropbox") {
            const { access_token: token, account_id: id, scope: scopes } = box.issue({ email: boxUser.email });
            // someone signed in here before has their settings file there
            if (!box.files.some((f) => f.name === "rauntruth-settings.json" && box.top(f).owner === boxUser.email)) {
              const apps = box.folder({ name: "Apps", owner: boxUser.email }), app = box.folder({ name: "RaunTruth", parent: apps.id });
              box.file({ name: "rauntruth-settings.json", parent: app.id, bytes: Buffer.from("{}") });
            }
            seed["rauntruth-dropbox-sign-in"] = JSON.stringify({ user: { id, name: boxUser.name, email: boxUser.email, picture: null }, token, until: Date.now() + boxUser.left, scopes, asked: scopes });
          }
          const answer = welcome === undefined ? (who ? "google" : boxUser ? boxUser.with : "anonymous") : welcome;
          if (answer) seed["rauntruth-welcome"] = JSON.stringify({ choice: answer, remember });
          // written before any script of the page's runs, so a page that changes it keeps its change: what a tab
          // keeps, once a tab; what the device keeps, which its tabs share, once a device, marked by a cookie as the
          // page reads none
          await ctx.addInitScript(([seed, drafts, worker, cached, visit, databases]) => {
            if (!worker) delete Navigator.prototype.serviceWorker;
            if (worker === "stand-in") window.tabAndWorker.standIn = true;
            if (window !== window.top || sessionStorage.getItem("world-kept")) return;
            sessionStorage.setItem("world-kept", "1");
            for (const [k, v] of Object.entries(visit)) sessionStorage.setItem(k, v);
            if (/(^|; )world-kept=1/.test(document.cookie)) return;
            document.cookie = "world-kept=1; path=/";
            for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
            window.worldCached = Promise.all([...cached.map((e) => caches.open(e.cache).then((c) =>
              c.put(e.url, new Response(Uint8Array.from(atob(e.bytes), (ch) => ch.charCodeAt(0)), { headers: e.headers })))),
            ...databases.map((d) => new Promise((done) => {
              const q = indexedDB.open(d.name, 1);
              q.onupgradeneeded = () => q.result.createObjectStore(d.store);
              q.onsuccess = () => {
                const t = q.result.transaction(d.store, "readwrite");
                for (const [k, v] of d.records) t.objectStore(d.store).put(v, k);
                t.oncomplete = t.onabort = () => { q.result.close(); done(); };
              };
            }))]);
            if (!drafts.length) return;
            const q = indexedDB.open("gt-drafts", 1);
            q.onupgradeneeded = () => q.result.createObjectStore("drafts", { keyPath: ["study", "sha256"] });
            q.onsuccess = () => {
              const t = q.result.transaction("drafts", "readwrite");
              for (const r of drafts) t.objectStore("drafts").put(r);
              t.oncomplete = t.onabort = () => q.result.close();
            };
          }, [seed, drafts, worker, cached, visit, databases]);
          return ctx;
        },
        // a page on the study's own address, or the site's with none; until: ready, title or none, or sent: the page
        // given as soon as the address is answered, not let come to rest, for a test holding the answers it waits on
        opens: (study, { until = "ready" } = {}) => device.visits(`/web/${study ?? ""}`, { until }),
        // the study's Study Setup page (req/setup/page), until as opens()
        opensSetup: (study, { until = "ready" } = {}) => device.visits(`/web/setup?study=${study}`, { until }),
        // a page on an address of the site's as a visitor has it (an old one, one with a query), until as opens();
        // in: a page of the device's already open, which goes there, as after typing the address in its tab
        async visits(address, { until = "ready", in: tab } = {}) {
          const c = await device.context(), page = tab || c.pages().find((p) => p.url() === "about:blank") || await c.newPage();
          page.setDefaultTimeout(STEP);
          if (until === "sent") { await page.goto(origin + address, { waitUntil: "commit" }); return page; }
          await page.goto(origin + address);
          await UNTIL[until](page);
          return settle(page);
        },
        // the hour up for the device, on a page of the site's it has open: Google refuses every token so far, and the
        // page's record of the sign-in says it ran out
        async tokenRunsOut(page) {
          await atRest();
          google.revokeAll();
          await page.evaluate(() => {
            const s = JSON.parse(localStorage.getItem("rauntruth-google-sign-in"));
            s.until = Date.now() - 1;
            localStorage.setItem("rauntruth-google-sign-in", JSON.stringify(s));
          });
        },
        // Google refuses every token so far while the page's record of the sign-in still says it lasts: the page learns it
        // only from a refusal
        async googleRefusesTokens() { await atRest(); google.revokeAll(); },
        // the network gone for the device, on a page of the site's it has open; backOnline: it is back. cutting: under work
        // the test holds back (held.mjs), which then meets the network gone
        async goesOffline(page, { cutting = false } = {}) { if (!cutting) await atRest(); await page.context().setOffline(true, { cutting }); },
        async backOnline(page) { await page.context().setOffline(false); },
        // signed out of Google in another tab of the site's: that tab forgets the sign-in, and Google refuses its tokens. cutting:
        // under work the test holds back (held.mjs), which then meets the sign-in gone
        async signedOutElsewhere(page, { cutting = false } = {}) {
          if (!cutting) await atRest();
          google.revokeAll();
          const other = await page.context().newPage(); // visits again on purpose (another tab is the subject): the sign-out another tab makes is the change
          await other.goto(origin + "/app.webmanifest");
          await other.evaluate(() => localStorage.removeItem("rauntruth-google-sign-in"));
          await other.close();
          // done once this page has heard it: a refusal of Drive's reaching the page first would ask for sign-in again
          await page.waitForFunction(() => document.querySelector("#sign-out")?.hidden);
        },
        // each request its pages send, its address handed to fn as it goes, from the device's first
        hears(fn) { hearing.push(fn); return device; },
        // each message its pages log, {type, text} handed to fn as it comes, from the device's first
        hearsConsole(fn) { logs.push(fn); return device; },
        close: () => ctx?.close(),
      };
      return device;
    },
  };
  return w;
}

// what the device keeps, read on a page of the site's it has open: its browser keys, the names of its caches and its
// databases
export const keptOn = (page) => page.evaluate(async () => ({ local: { ...localStorage }, caches: await caches.keys(),
  databases: (await indexedDB.databases()).map((d) => d.name) }));
// an entry a cache of the device's holds for an address, {bytes, headers}, or null: as keepsCached() says one
export const cachedOn = (page, cache, url) => page.evaluate(async ([cache, url]) => {
  const hit = (await caches.keys()).includes(cache) && await (await caches.open(cache)).match(url);
  return hit ? { bytes: [...new Uint8Array(await hit.arrayBuffer())], headers: Object.fromEntries(hit.headers) } : null;
}, [cache, url]);
// a record a database of the device's holds under a key, or undefined: as keepsDatabase() says one
export const storedOn = (page, name, store, key) => page.evaluate(async ([name, store, key]) => !(await indexedDB.databases()).some((d) => d.name === name) ? undefined : new Promise((ok) => {
  const q = indexedDB.open(name);
  q.onsuccess = () => {
    if (!q.result.objectStoreNames.contains(store)) { q.result.close(); ok(undefined); return; }
    const g = q.result.transaction(store).objectStore(store).get(key);
    g.onsuccess = () => { q.result.close(); ok(g.result); };
  };
}), [name, store, key]);

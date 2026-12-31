// Every code the shell writes to its log (req/shell/report/action-log), with the words a report shows for it, {v} its value.
// A code outside this table, or a study's study.json logCodes, is never written: it is counted under log.rejected.
// Append only: a code once shipped keeps its name, for the counts kept under it on users' devices.
/** @type {{ readonly [code: string]: string }} */
export const SHELL_CODES = Object.freeze({
  // what the user does with the page's controls, by the control's own fixed name (control_name.js), never what they type
  "click": "Clicked “{v}”",
  "tick": "Ticked “{v}”",
  "untick": "Unticked “{v}”",
  "choose": "Chose “{v}”",
  "set": "Set “{v}”",
  "file": "Chose a file to open: {v}",
  "change": "Changed “{v}”",
  // counted alone: too many to tell one by one
  "click.image": "Clicked the image",
  "contextmenu.image": "Right-clicked the image",
  // a key of the study's or the shell's actions, by its id
  "key": "Pressed the key of “{v}”",
  // the page's own steps
  "study.open": "Opened the study {v}",
  "image.open": "Opened an image from {v}",
  "step.done": "Step done: {v}",
  // the image's ground truth, by the kind of each edit
  "gt.act": "Edited the annotation: {v}",
  "gt.undo": "Undid an edit",
  "gt.redo": "Redid an edit",
  "gt.run": "The algorithm's answer became the annotation",
  "gt.load": "Loaded an annotation",
  "gt.clear": "Cleared the annotation",
  "gt.goto": "Went back in the annotation's history",
  // the image's areas and tags, by kind, never the tag's words
  "areas.show": "Showed the areas: {v}",
  "areas.hide": "Hid the areas: {v}",
  "areas.mark": "Marked an area: {v}",
  "areas.remove": "Removed the areas: {v}",
  "tag.add": "Tagged the image",
  "tag.remove": "Removed a tag from the image",
  // the analysis of the image, by where it came from, never whose or which file
  "analysis.view": "Opened an analysis read-only, from {v}",
  "analysis.from": "Chose to analyse from {v}",
  "analysis.start": "Started an analysis",
  "analysis.unload": "Unloaded the analysis of the image",
  "edit.enter": "Entered edit mode",
  "edit.enter-from": "Entered edit mode on an analysis from {v}",
  "edit.leave": "Back to view mode",
  "model.lock": "Locked the model",
  "model.unlock": "Unlocked the model",
  "upload.done": "Uploaded the analysis",
  "upload.late": "Uploaded the analysis after the freeze: not counted",
  "upload.waits": "The analysis waits to be uploaded",
  "upload.waiting.done": "Uploaded a waiting analysis",
  "upload.waiting.refused": "A waiting analysis was not uploaded: {v}",
  "upload.kept-store": "Kept the model on the store; downloaded the analysis",
  "download.analysis": "Downloaded the analysis",
  "download.table": "Downloaded a table: {v}",
  // what the page's code warned of, by its own words before any detail
  "console.warn": "The page warned: {v}",
  "console.error": "The page logged an error: {v}",
  // a study's code in the sandbox (req/shell/study/sandbox): the kind of error it failed with, never its words, and why
  // the page took no notice of a message of its
  "study.fault": "The study's code failed: {v}",
  "study.ignored": "Ignored a message from the study: {v}",
  // a problem report
  "report.open": "Opened Report a problem",
  "report.sent": "Opened the report on GitHub",
  "report.dismiss": "Dismissed the errors",
  "report.copy": "Copied the log",
  "report.download": "Downloaded the log",
  // the log's own: one error met, errors past the minute's share, a code no one declared
  "error": "Error",
  "error.storm": "More errors than are kept",
  "log.rejected": "A code no one declared",
  // what the status line said in red: a line, never an error
  "status.red": "The status line said: {v}",
  // each request to the remote store, by what it did and to which item (req/shell/report/drive-log); {store} its short name
  "store.list": "{store}: listed the folder {v}",
  "store.details": "{store}: read the details of {v}",
  "store.read": "{store}: read the contents of {v}",
  "store.sharing": "{store}: read who can see {v}",
  "store.create": "{store}: created {v}",
  "store.write": "{store}: wrote new contents to {v}",
  "store.mark": "{store}: set the properties of {v}",
  "store.trash": "{store}: moved {v} to the bin",
  "store.delete": "{store}: deleted {v}",
  "store.share": "{store}: shared {v} with anyone with its link",
  "store.unshare": "{store}: took a sharing off {v}",
  "store.picture": "{store}: sent its small picture of {v}",
  // several items asked about in one request, each by what was asked of it
  "store.batch": "{store}: asked in one request: {v}",
});

// the log's code for each kind of request the remote store tells of
export const STORE_CODES = /** @type {const} */ ({ list: "store.list", details: "store.details", read: "store.read", sharing: "store.sharing",
  create: "store.create", write: "store.write", mark: "store.mark", trash: "store.trash", delete: "store.delete", share: "store.share",
  unshare: "store.unshare", picture: "store.picture", batch: "store.batch" });
/** @typedef {keyof typeof STORE_CODES} StoreKind */
// the codes of each storage system's requests, by the system then their kind: the first system's as they always were, each other's its
// own, so a line names the system that was asked; codes, their words
/** @param {readonly { kind: string, short: string }[]} systems */
export function storeCodes(systems) {
  const kinds = /** @type {StoreKind[]} */ (Object.keys(STORE_CODES));
  const of = Object.fromEntries(systems.map((s, k) => [s.kind, /** @type {Record<StoreKind, string>} */ (Object.fromEntries(kinds.map((kind) => [kind, k ? `store.${s.kind}.${kind}` : STORE_CODES[kind]])))]));
  return { of, codes: Object.fromEntries(systems.flatMap((s) => kinds.map((kind) => [of[s.kind][kind], SHELL_CODES[STORE_CODES[kind]].replaceAll("{store}", s.short)]))) };
}

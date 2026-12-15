// Runs the study's tag rules (web/formats/tags.js) under Node, case by case, and prints each case's outcome as one JSON object
// for test_tags.py to judge.
//   node web-tests/tags_driver.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const t = await import(path.join(repo, "web", "formats", "tags.js"));
const out = {};
out.parsed = ["damaged-slide", "  Group:Wild Type ", "group:sick", "a--b", "-x", "folder:here", "folder", "x:y:z", "", "dé"].map((s) => t.parseTag(s));
out.added = [t.addTag(["group:sick", "dim"], "group:wild-type"), t.addTag(["dim"], "dim"), t.addTag([], "bright")];
// own tags, then the folder's, then the folder above it
out.effective = t.effective(["group:sick", "mine"], [["group:wild-type", "near"], ["group:old", "far", "near"]]);
out.inheritedOnly = t.effective([], [["group:wild-type"], ["group:old"]]);
out.hidden = [t.isHidden(["group:sick"], ["group"]), t.isHidden(["group:sick"], ["group:wild-type"]), t.isHidden(["dim"], ["dim"]),
  t.isHidden(["dimmer"], ["dim"]), t.isHidden([], [])];
const images = [
  { id: "1", name: "d.tif", folder: "F", path: ["Data"], tags: ["folder:Data", "group:wild-type"] },
  { id: "2", name: "b.tif", folder: "S", path: ["Data", "sub"], tags: ["folder:Data/sub", "group:sick"] },
  { id: "3", name: "c.tif", folder: "E", path: ["Elsewhere"], tags: [] },
  { id: "4", name: "a.tif", folder: "F", path: ["Data"], tags: ["folder:Data", "group:sick", "z"] },
];
const show = (gs) => gs.map((g) => [g.label, g.items.map((i) => i.id)]);
out.flat = show(t.groupsOf(images, null));
out.flatFolder = show(t.groupsOf(images, "folder"));
out.none = t.groupsOf([], null);
out.byTag = show(t.groupsOf(images, "group"));
out.names = t.multiNames(images);
out.chips = t.chipTags(images);
const pass = (on) => images.filter((i) => t.passes(i.tags, on)).map((i) => i.id);
out.passes = { none: pass([]), word: pass(["z"]), either: pass(["group:sick", "group:wild-type"]), both: pass(["group:sick", "z"]), absent: pass(["nope"]) };
// hidden tags (req/shell/data/hidden-tags): dropped from every record, a record left with nothing dropped, the input kept as it was
const held = { images: { a: { tags: ["x"], hidden_tags: ["h"] }, b: { hidden_tags: ["h"] } }, folders: { f: { hidden_tags: ["h"] } } };
const heldBefore = JSON.stringify(held);
out.withoutHidden = { stripped: t.withoutHidden(held), kept: JSON.stringify(held) === heldBefore, kind: t.HIDDEN_TAGS };
// a rule or the grouping naming what hidden tags alone carry is dropped; one naming a tag too stays
out.rulesWithoutHidden = [
  t.rulesWithoutHidden({ group: "cohort", hide: ["cohort", "secret", "dim", "both"] },
    { images: { a: { tags: ["dim"], hidden_tags: ["cohort:b", "secret", "both"] } }, folders: { f: { hidden_tags: ["litter:3"] } } }, [["dim", "both:x"]]),
  t.rulesWithoutHidden({ group: "group", hide: ["litter:3"] }, { images: {}, folders: { f: { hidden_tags: ["litter:3"] } } }, [["group:sick"]]),
];
// a tag renamed and taken off in every record of its kind (req/setup/tags-panel): a multi-value name renames every value, a name
// already used merges, the other kind untouched
const study = { images: {
  a: { tags: ["dim", "group:sick"], hidden_tags: ["dim", "cohort:b"], description: "A" },
  b: { tags: ["faint", "group:wild-type"] },
  c: { description: "C" } },
  folders: { f: { tags: ["group:sick"], hidden_tags: ["cohort:a"] }, g: { hidden_tags: ["cohort:b"] } } };
const studyBefore = JSON.stringify(study);
out.renamed = {
  word: t.renameTag(study, "tags", "dim", "faint"),
  name: t.renameTag(study, "tags", "group", "cohort"),
  value: t.renameTag(study, "tags", "group:sick", "group:ill"),
  hidden: t.renameTag(study, "hidden_tags", "cohort", "litter"),
  untouched: t.renameTag(study, "tags", "nothing", "else") === study || JSON.stringify(t.renameTag(study, "tags", "nothing", "else")) === studyBefore,
};
out.removed = {
  word: t.removeTag(study, "tags", "faint"),
  name: t.removeTag(study, "tags", "group"),
  value: t.removeTag(study, "hidden_tags", "cohort:b"),
};
out.studyKept = JSON.stringify(study) === studyBefore;
out.rules = [t.renameRule({ group: "group", hide: ["group:sick", "dim", "group"] }, "group", "cohort"),
  t.renameRule({ group: "group", hide: ["dim", "faint"] }, "dim", "faint"), t.renameRule({ group: null, hide: ["group:sick"] }, "group:sick", "group:ill")];
// what a tag is counted: each image once, its own and its folders' alike, the folder path apart
out.counts = [...t.tagCounts([{ tags: ["folder:Data", "group:sick", "dim"] }, { tags: ["folder:Data", "group:sick", "group:sick"] }, {}])].sort();
console.log(JSON.stringify(out));

// Runs the study's tag rules (web/formats/tags.js) under Node, case by case, and prints each case's outcome as one JSON object
// for test_tags.py to judge.
//   node web-tests/tags_driver.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const t = await import(path.join(repo, "web", "formats", "tags.js"));
const out = {};
out.parsed = ["damaged-slide", "  Group:Wild Type ", "group:sick", "cohort:a:sick", "folder", "folder:here", "a--b", "-x", "x:", ":y", "a::b", "", "dé"].map((s) => t.parseTag(s));
out.added = [t.addTag(["group:sick", "dim"], "group:wild-type"), t.addTag(["dim"], "dim"), t.addTag([], "bright")];
// own tags, then the folder's, then the folder above it
out.effective = t.effective(["group:sick", "mine"], [["group:wild-type", "near"], ["group:old", "far", "near"]]);
out.inheritedOnly = t.effective([], [["group:wild-type"], ["group:old"]]);
out.hidden = [t.isHidden(["group:sick"], ["group"]), t.isHidden(["group:sick"], ["group:wild-type"]), t.isHidden(["dim"], ["dim"]),
  t.isHidden(["dimmer"], ["dim"]), t.isHidden([], []), t.isHidden(["group:sick"], ["group:sick"])];
const images = [
  { id: "1", name: "d.tif", tags: ["folder:Data", "group:wild-type"] },
  { id: "2", name: "b.tif", tags: ["group:sick"] },
  { id: "3", name: "c.tif", tags: [] },
  { id: "4", name: "a.tif", tags: ["group:sick", "z"] },
];
out.listed = t.byName(images).map((i) => i.id);
out.listedKept = images.map((i) => i.id);
out.chips = t.chipTags(images);
const pass = (on) => images.filter((i) => t.passes(i.tags, on)).map((i) => i.id);
out.passes = { none: pass([]), word: pass(["z"]), two: pass(["group:sick", "group:wild-type"]), both: pass(["group:sick", "z"]), absent: pass(["nope"]), colon: pass(["folder:Data"]) };
// hidden tags (req/shell/data/hidden-tags): dropped from every record, a record left with nothing dropped, the input kept as it was
const held = { images: { a: { tags: ["x"], hidden_tags: ["h"] }, b: { hidden_tags: ["h"] } }, folders: { f: { hidden_tags: ["h"] } } };
const heldBefore = JSON.stringify(held);
out.withoutHidden = { stripped: t.withoutHidden(held), kept: JSON.stringify(held) === heldBefore, kind: t.HIDDEN_TAGS };
// a rule naming what hidden tags alone carry is dropped; one naming a tag too stays
out.rulesWithoutHidden = [
  t.rulesWithoutHidden({ hide: ["cohort", "cohort:b", "secret", "dim", "both"] },
    { images: { a: { tags: ["dim"], hidden_tags: ["cohort:b", "secret", "both"] } }, folders: { f: { hidden_tags: ["litter:3"] } } }, [["dim", "both"]]),
  t.rulesWithoutHidden({ hide: ["litter:3", "litter"] }, { images: {}, folders: { f: { hidden_tags: ["litter:3"] } } }, [["group:sick"]]),
];
// a tag renamed and taken off in every record, of either kind (req/setup/tags-panel): a string, never a family; onto a string
// already held the two merge, in the kind it was held as
const study = { images: {
  a: { tags: ["dim", "group:sick"], hidden_tags: ["cohort:b"], description: "A" },
  b: { tags: ["faint", "group:wild-type"] },
  c: { description: "C" },
  d: { tags: ["dim"], hidden_tags: ["faint"] } },
  folders: { f: { tags: ["group:sick"], hidden_tags: ["cohort:a"] }, g: { hidden_tags: ["cohort:b", "dim"] } } };
const studyBefore = JSON.stringify(study);
out.renamed = {
  word: t.renameTag(study, "dim", "faint"),
  colon: t.renameTag(study, "group:sick", "group:ill"),
  name: t.renameTag(study, "group", "cohort"),
  hidden: t.renameTag(study, "cohort:b", "litter"),
  untouched: JSON.stringify(t.renameTag(study, "nothing", "else")) === studyBefore,
};
out.removed = {
  word: t.removeTag(study, "dim"),
  name: t.removeTag(study, "group"),
  hidden: t.removeTag(study, "cohort:b"),
};
out.studyKept = JSON.stringify(study) === studyBefore;
out.rules = [t.renameRule({ hide: ["group:sick", "dim", "group"] }, "group", "cohort"),
  t.renameRule({ hide: ["dim", "faint"] }, "dim", "faint"), t.renameRule({ hide: ["group:sick"] }, "group:sick", "group:ill")];
// a tag's kind is the study's (req/shell/data/hidden-tags): renamed onto a string the study holds, every record takes that string in the
// kind the study holds it as; a string held as both by records of before counts as hidden
out.renamedKind = t.renameTag({ images: { a: { tags: ["dim", "x"] }, b: { hidden_tags: ["faint"] } }, folders: { f: { tags: ["dim"] } } }, "dim", "faint");
out.studyKind = ["faint", "group:sick", "cohort:a", "nothing"].map((x) => t.studyKind(study, x));
// which kind an image or folder holds a string as already, the one it may not be added as
out.heldAs = [t.heldAs({ tags: ["x"], hidden_tags: ["y"] }, "y"), t.heldAs({ tags: ["x"], hidden_tags: ["y"] }, "x"), t.heldAs({ tags: ["x"] }, "z"), t.heldAs(undefined, "z")];
// what a tag is counted: each image once, its own and its folders' alike, every tag alike
out.counts = [...t.tagCounts([{ tags: ["folder:Data", "group:sick", "dim"] }, { tags: ["folder:Data", "group:sick", "group:sick"] }, {}])].sort();
out.gone = ["FOLDER", "nameOf", "groupsOf", "multiNames"].filter((k) => k in t);
console.log(JSON.stringify(out));

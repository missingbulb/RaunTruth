// Runs Study Setup's sharing rules (web/study-management/setup_sharing.js) under Node, case by case, and prints each case's outcome as one
// JSON object for test_setup_sharing_rules.py to judge.
//   node web-tests/setup_sharing_rules_driver.mjs
import * as s from "../web/study-management/setup_sharing.js";

// what the store gives the rules: where an item's sharing is changed, and the words for checking it there
const STORE = { apart: () => true, link: (kind, id) => `${kind}:${id}`, check: "Check its sharing", general: { link: { name: "Anyone" } } };
const LINK = { link: { edits: false, grant: "anyoneWithLink" } };
const user = (email, role) => ({ email, name: null, edits: role === "writer" || role === "owner", role });
// who an item is shared with, as the store answers it: the link among them, and the people
const sharing = (given) => ({ link: given.find((g) => g.link)?.link ?? null, people: given.filter((g) => !g.link) });
// the study's items, each shared as given: the root by no one, the data folders by link and one writer, the settings file and the index file by link
const items = ({ root = [], data = [LINK, user("w@example.com", "writer")], more = null, file = [LINK], index = [LINK] } = {}) => [
  { kind: "root", id: "r", label: "the root", shared: sharing(root) }, { kind: "data", id: "d", label: "Data", shared: sharing(data) },
  ...(more ? [{ kind: "data", id: "d2", label: "More", shared: sharing(more) }] : []),
  { kind: "file", id: "f", label: "the settings file", shared: sharing(file) }, { kind: "index", id: "i", label: "the index file", shared: sharing(index) }];
const wants = (stage, given) => s.corrections(stage, items(given), STORE).map((c) => [c.kind, c.how]);

const out = { stages: {} };
for (const stage of s.STAGES) out.stages[stage] = { rootByLink: wants(stage, { root: [LINK] }), rootNamed: wants(stage, { root: [user("a@example.com", "reader")] }) };
out.itemsNotByLink = wants("Develop", { root: [], index: [], file: [user("a@example.com", "reader")] });
out.noWriter = Object.fromEntries(s.STAGES.map((st) => [st, wants(st, { root: st === "Review" || st === "Public" ? [LINK] : [], data: [LINK, user("r@example.com", "reader")] })]));
out.eachDataFolderNeedsWriter = wants("Develop", { more: [LINK, user("r@example.com", "reader")] });
const LINK_EDIT = { link: { edits: true, grant: "anyoneWithLink" } };
out.linkEditIsWrong = wants("Develop", { data: [LINK_EDIT, user("o@example.com", "owner")] });
out.linkEditNamesItsPermission = s.corrections("Develop", items({ data: [LINK_EDIT, user("o@example.com", "owner")] }), STORE)[0]?.permission;
out.linkEditOnlyIsNoWriter = wants("Develop", { data: [LINK_EDIT] });
out.linkEditElsewhere = wants("Review", { root: [LINK_EDIT], data: [LINK_EDIT] });
out.ownerIsWriter = wants("Develop", { data: [LINK, user("o@example.com", "owner")] });
out.retiredKinds = s.corrections("Develop", [{ kind: "extractions", id: "e", label: "Analysis", shared: sharing([]) }, { kind: "previews", id: "p", label: "Previews", shared: sharing([]) }], STORE).map((c) => [c.kind, c.how]);
out.unreadable = s.corrections("Develop", [{ kind: "index", id: "i", label: "the index file", shared: null }], STORE).map((c) => [c.kind, c.how]);
out.missingItemsSkipped = s.corrections("Develop", [{ kind: "root", id: "r", label: "the root", shared: sharing([user("a@example.com", "writer")]) }], STORE).length;
// a store where what is under the root opens by the root's link alone
out.byRootAlone = s.corrections("Develop", items({ data: [user("o@example.com", "owner")], file: [], index: [] }), { ...STORE, apart: () => false }).map((c) => [c.kind, c.how]);
out.permissionToRemove = s.corrections("Develop", items({ root: [LINK] }), STORE)[0].permission;
out.stageOf = {
  fileFive: s.stageOf({ stage: "Analyze" }, { stage: "GT" }), todayGT: s.stageOf({}, { stage: "GT" }), todayNull: s.stageOf(null, {}),
  todayOther: s.stageOf({ stage: "Elsewhere" }, { stage: "Published" }),
};
out.holders = s.holders?.(items({ root: [LINK, user("m@example.com", "writer"), user("v@example.com", "reader"), user("b@example.com", "reader")],
  data: [user("v@example.com", "writer"), user("o@example.com", "writer"), user("b@example.com", "writer")],
  more: [user("v@example.com", "writer"), user("o@example.com", "writer")] }));
// a data folder whose sharing could not be read is still one of the folders a person would have to write
out.holdersUnread = s.holders?.([{ kind: "root", id: "r", shared: sharing([user("v@example.com", "reader")]) }, { kind: "data", id: "d", shared: sharing([user("v@example.com", "writer")]) },
  { kind: "data", id: "d2", shared: null }])?.members.map((m) => m.submits);
out.links = s.corrections("Develop", items({ root: [LINK], file: [], index: [] }), STORE).map((c) => c.link);
console.log(JSON.stringify(out));

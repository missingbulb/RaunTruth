// Add my Study (req/shell/study/request-form, req/setup/add-study): the walk a person asks for a new study by, on both pages, opened by
// the switcher's Submit New Study Request and, on Study Setup, by Add my Study beside it. Its name; its root folder in the remote store,
// drawn as the root, its Data and Literature folders and its summary document, each row passing or saying what is wrong, the root
// offered a share by its link where it is closed to it; then the root's study file written where it has none, and an email asking for
// the study. What it needs of the page: the store, the sign-in, and the button that opens it beside the switcher's item, where the page
// has one.
import { holds, rootReader, startStudy } from "./study_root.js";
import { work } from "./pending.js";

const TO = "ariel@rauntruth.com";
const STEPS = ["name", "root", "summary", "send"];
// what a row says where its check fails, approved by the owner on 2026-12-09
const MISSING = {
  data: "Missing: add a folder named Data, holding the study's images",
  literature: "Missing: add a folder named Literature, holding the papers the study builds on",
};
const CLOSED = "Not open to anyone with the link", NOT_IN_ROOT = "Not a document in this root folder";

export function studyRequest({ $, remote, signIn }) {
  const dlg = $("#request-dlg"), reader = rootReader(remote), writer = remote.writer(signIn);
  // where the walk is; the root as its last Check found it, {id, data, literature, files, open}, open whether the site's key reads it
  // (null where the store cannot say), null until one is checked; rootFailed what the root's row says went wrong, a string or nodes
  let at = 0, found = null, rootFailed = null;
  const msg = (t) => { $("#request-msg").textContent = t; };
  const folderLink = (id) => remote.sharing.link("folder", id);
  const fileLink = (id) => remote.sharing.link("file", id);
  // the summary the link names, one of the root's files as Check listed them, or null
  const summary = () => { const l = remote.parse($("#request-summary").value); return (l?.kind === "file" && found?.files.find((f) => f.id === l.id)) || null; };
  const name = () => $("#request-name").value.trim();
  const rootPasses = () => !!(found?.data && found.literature && found.open);
  const ready = () => [() => !!name(), rootPasses, () => !!summary(), () => true][at]();

  // a row's verdict: pass (a green check, with words where given), fail (the words in the error style), or pending (not checked yet)
  function verdict(item, state, ...words) {
    const li = $(`#request-tree [data-item="${item}"]`);
    li.dataset.verdict = state;
    li.querySelector(".verdict").replaceChildren(...words);
  }
  function drawTree() {
    $("#request-root-name").toggleAttribute("href", false);
    if (found) $("#request-root-name").href = folderLink(found.id);
    if (rootFailed) verdict("root", "fail", ...[rootFailed].flat());
    else if (!found) verdict("root", "pending");
    else if (found.open === false) verdict("root", "fail", CLOSED);
    else verdict("root", found.open ? "pass" : "pending");
    $("#request-share").hidden = !found || found.open !== false;
    for (const k of ["data", "literature"]) {
      if (!found) verdict(k, "pending"); else if (found[k]) verdict(k, "pass"); else verdict(k, "fail", MISSING[k]);
    }
    const typed = $("#request-summary").value.trim(), doc = summary();
    if (doc) verdict("summary", "pass", doc.name); else if (typed && found) verdict("summary", "fail", NOT_IN_ROOT); else verdict("summary", "pending");
  }
  function draw() {
    for (const s of dlg.querySelectorAll("section[data-step]")) s.hidden = s.dataset.step !== STEPS[at];
    for (const li of $("#request-steps").children) {
      if (li.dataset.step === STEPS[at]) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    }
    // what was given before stays in sight on every later step
    $("#request-given").hidden = at === 0;
    $("#request-given-name").textContent = name();
    $("#request-tree").hidden = at === 0;
    $("#request-summary-box").hidden = STEPS[at] !== "summary";
    drawTree();
    const last = at === STEPS.length - 1;
    $("#request-back").disabled = at === 0;
    $("#request-next").hidden = last; $("#request-next").disabled = !ready();
    $("#request-send").hidden = !last;
  }
  const go = (by) => { at = Math.max(0, Math.min(STEPS.length - 1, at + by)); msg(""); draw(); };

  function open() {
    at = 0; msg(""); draw();
    for (const m of document.querySelectorAll("details.menu[open]")) m.open = false;
    dlg.showModal(); $("#request-name").focus();
  }

  async function check() {
    const link = remote.parse($("#request-root").value);
    found = null; rootFailed = null; draw();
    if (link?.kind !== "folder") { rootFailed = `That does not look like a ${remote.label} folder link.`; return draw(); }
    // a person signing in is not the page's work
    if (!signIn.signedIn()) try { await signIn.signIn(); } catch (e) { rootFailed = e.cancelled ? null : e.message; return draw(); }
    try {
      const items = await work.during(remote.all(link.id), "a new study's root listed");
      found = { id: link.id, ...holds(items), files: items.filter((f) => !f.folder), open: await work.during(remote.publicly(link.id), "whether a new study's root opens by its link") };
    } catch (e) { rootFailed = e.message; }
    draw();
  }

  // the root shared with anyone with its link to view, as Study Setup's Fix does; a refusal says so on the root's row, with the root's
  // sharing in the store
  const share = work.counting("a new study's root shared by its link", async () => {
    $("#request-share").disabled = true;
    try { await writer.share(found.id); found.open = true; rootFailed = null; } catch (e) {
      rootFailed = [`${e.message}. `, Object.assign(document.createElement("a"), { href: folderLink(found.id), target: "_blank", rel: "noopener", textContent: remote.sharing.open })];
    } finally { $("#request-share").disabled = false; }
    draw();
  });

  const send = work.counting("a new study asked for", async () => {
    const doc = summary(), by = signIn.email();
    $("#request-send").disabled = true;
    let wrote;
    try { wrote = await startStudy({ reader, writer, root: found.id, data: found.data, by }); } catch (e) { msg(e.message); return; } finally { $("#request-send").disabled = false; }
    const body = [`Study name: ${name()}`, `Root folder: ${folderLink(found.id)}`, `Data folder: ${folderLink(found.data)}`, `Literature folder: ${folderLink(found.literature)}`,
      `Study file: ${wrote ? "written into the root" : "already in the root, left as it was"}`, `Study summary: ${doc.name}, ${fileLink(doc.id)}`, `Requested by: ${by}`].join("\n");
    const mail = document.createElement("a");
    mail.href = `mailto:${TO}?subject=${encodeURIComponent("New study request: " + name())}&body=${encodeURIComponent(body)}`;
    mail.click();
    for (const f of ["#request-name", "#request-root", "#request-summary"]) $(f).value = "";
    found = null; rootFailed = null;
    dlg.close();
  });

  $("#request-root").placeholder = remote.words.placeholder;
  $("#request-summary").placeholder = remote.words.placeholder;
  $("#request-next").onclick = () => go(1);
  $("#request-back").onclick = () => go(-1);
  $("#request-check").onclick = check;
  $("#request-send").onclick = send;
  $("#request-share").onclick = share;
  $("#request-root").oninput = () => { found = null; rootFailed = null; draw(); };
  $("#request-name").oninput = draw;
  $("#request-summary").oninput = draw;
  $("#request-name").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); if (ready()) go(1); } };
  $("#request-root").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); check(); } };
  $("#request-summary").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); if (ready()) go(1); } };
  $("#study-request").onclick = open;
  if ($("#add-study")) $("#add-study").onclick = open;
  return { open };
}

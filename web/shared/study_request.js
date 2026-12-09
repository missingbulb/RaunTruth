// Add my Study (req/shell/study/request-form, req/setup/add-study): the walk a person asks for a new study by, on both pages, opened by
// the switcher's Submit New Study Request and, on Study Setup, by Add my Study beside it. Its name, its root folder in the remote store,
// checked to hold Data and Literature and to open by its link (offering to share it so), and its summary, a document in that root; then the root's study file written where it has none, and an email asking for
// the study. What it needs of the page: the store, the sign-in, and the button that opens it beside the switcher's item, where the page
// has one.
import { holds, rootReader, startStudy } from "./study_root.js";
import { work } from "./pending.js";

const TO = "ariel@rauntruth.com";
const STEPS = ["name", "root", "summary", "send"];

export function studyRequest({ $, remote, signIn }) {
  const dlg = $("#request-dlg"), reader = rootReader(remote), writer = remote.writer(signIn);
  // where the walk is, and the root as its last Check found it: {id, data, literature, files, open}, open whether the site's key reads it
  // (null where the store cannot say), null until one is checked
  let at = 0, found = null;
  const msg = (t) => { $("#request-msg").textContent = t; };
  const folderLink = (id) => remote.sharing.link("folder", id);
  // the summary the link names, one of the root's files as Check listed them, or null
  const summary = () => { const l = remote.parse($("#request-summary").value); return (l?.kind === "file" && found?.files.find((f) => f.id === l.id)) || null; };
  const given = () => ({ name: $("#request-name").value.trim(), summary: summary() });
  const ready = () => [() => !!given().name, () => !!(found?.data && found.literature && found.open), () => !!given().summary, () => true][at]();

  function draw() {
    for (const s of dlg.querySelectorAll("section[data-step]")) s.hidden = s.dataset.step !== STEPS[at];
    for (const li of $("#request-steps").children) {
      if (li.dataset.step === STEPS[at]) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    }
    for (const li of $("#request-folders").children) li.classList.toggle("found", !!found?.[li.dataset.folder]);
    $("#request-share").hidden = found?.open !== false;
    const last = at === STEPS.length - 1;
    $("#request-back").disabled = at === 0;
    $("#request-next").hidden = last; $("#request-next").disabled = !ready();
    $("#request-send").hidden = !last;
    if (last) recap();
  }
  function recap() {
    const { name, summary } = given();
    $("#request-recap").replaceChildren(...[["Study name", name], ["Root folder", folderLink(found.id)], ["Study summary", `${summary.name}\n${remote.sharing.link("file", summary.id)}`]].flatMap(([k, v]) => {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = k; dd.textContent = v;
      return [dt, dd];
    }));
  }
  const go = (by) => { at = Math.max(0, Math.min(STEPS.length - 1, at + by)); msg(""); draw(); };

  function open() {
    at = 0; msg(""); draw();
    for (const m of document.querySelectorAll("details.menu[open]")) m.open = false;
    dlg.showModal(); $("#request-name").focus();
  }

  async function check() {
    const link = remote.parse($("#request-root").value);
    found = null; draw();
    if (link?.kind !== "folder") return msg(`That does not look like a ${remote.label} folder link.`);
    msg("");
    // a person signing in is not the page's work
    if (!signIn.signedIn()) try { await signIn.signIn(); } catch (e) { return msg(e.cancelled ? "" : e.message); }
    try {
      const items = await work.during(remote.all(link.id), "a new study's root listed");
      found = { id: link.id, ...holds(items), files: items.filter((f) => !f.folder), open: await work.during(remote.publicly(link.id), "whether a new study's root opens by its link") };
    } catch (e) { msg(e.message); }
    draw();
  }

  // the root shared with anyone with its link to view, as Study Setup's Fix does; a refusal says so, with the root's sharing in the store
  const share = work.counting("a new study's root shared by its link", async () => {
    $("#request-share").disabled = true;
    try { await writer.share(found.id); found.open = true; msg(""); } catch (e) {
      msg(`${e.message}. `);
      $("#request-msg").append(Object.assign(document.createElement("a"), { href: remote.sharing.link("folder", found.id), target: "_blank", rel: "noopener", textContent: remote.sharing.open }));
    } finally { $("#request-share").disabled = false; }
    draw();
  });

  const send = work.counting("a new study asked for", async () => {
    const { name, summary } = given(), by = signIn.email();
    $("#request-send").disabled = true;
    let wrote;
    try { wrote = await startStudy({ reader, writer, root: found.id, data: found.data, by }); } catch (e) { msg(e.message); return; } finally { $("#request-send").disabled = false; }
    const body = [`Study name: ${name}`, `Root folder: ${folderLink(found.id)}`, `Data folder: ${folderLink(found.data)}`, `Literature folder: ${folderLink(found.literature)}`,
      `Study file: ${wrote ? "written into the root" : "already in the root, left as it was"}`, `Study summary: ${summary.name}, ${remote.sharing.link("file", summary.id)}`, `Requested by: ${by}`].join("\n");
    const mail = document.createElement("a");
    mail.href = `mailto:${TO}?subject=${encodeURIComponent("New study request: " + name)}&body=${encodeURIComponent(body)}`;
    mail.click();
    for (const f of ["#request-name", "#request-root", "#request-summary"]) $(f).value = "";
    found = null;
    dlg.close();
  });

  $("#request-root").placeholder = remote.words.placeholder;
  $("#request-root-hint").textContent = `A ${remote.label} folder you can edit, holding a Data folder of images and a Literature folder.`;
  $("#request-next").onclick = () => go(1);
  $("#request-back").onclick = () => go(-1);
  $("#request-check").onclick = check;
  $("#request-send").onclick = send;
  $("#request-share").onclick = share;
  $("#request-root").oninput = () => { found = null; draw(); };
  $("#request-name").oninput = draw;
  $("#request-summary").oninput = () => { msg($("#request-summary").value.trim() && !summary() ? "That is not a document in the root folder." : ""); draw(); };
  $("#request-summary").placeholder = remote.words.placeholder;
  $("#request-name").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); if (ready()) go(1); } };
  $("#request-root").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); check(); } };
  $("#study-request").onclick = open;
  if ($("#add-study")) $("#add-study").onclick = open;
  return { open };
}

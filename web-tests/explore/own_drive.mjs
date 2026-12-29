// A person's own hands on Google Drive, outside the page (session.mjs's drive command, a security persona's): what
// drive.google.com lets this account do and nothing more. What it makes is its own, kept in a folder no one else sees
// until it shares it; in a folder shared with it to edit it may add, rename, rewrite, move and bin; anything else Drive
// refuses. study: the id of the study's folder, which the site leads everyone to. ownDrive(...).act(op) does one and says what it did, or throws what Drive says, as may(op) does without doing it; list() and read(id) only look.
//   op: {do: "folder" | "file", name, in, base64}  {do: "rename", id, name}  {do: "write", id, base64}  {do: "move", id, in}
//       {do: "bin" | "delete", id}  {do: "share" | "unshare", id, with: an email or "anyone", edit}
export function ownDrive({ drive, folders: w, email, study }) {
  const made = new Set();
  let top = null;
  // the account's own top folder, made as it is first needed: private to it
  const mine = () => {
    if (!top) { top = w.folder("My Drive").readableBy(email).writableOnlyBy(email); made.add(top.id); }
    return top.id;
  };
  const above = function* (f) { for (let g = f; g; g = drive.get(g.parent)) yield g; };
  const nearest = (map, f) => { for (const g of above(f)) if (map.has(g.id)) return map.get(g.id); return null; };
  const owns = (f) => [...above(f)].some((g) => made.has(g.id));
  const edits = (f) => owns(f) || !!nearest(drive.writers, f)?.has(email);
  const byLink = (f) => { for (const g of above(f)) if (g.access) return g.access === "public"; return true; };
  const sees = (f) => edits(f) || byLink(f) || [...above(f)].some((g) => drive.readers.get(g.id)?.has(email));
  const refuse = (m) => { throw new Error("Drive refuses: " + m); };
  const found = (id) => { const f = drive.get(id); return f && sees(f) ? f : refuse(`there is nothing ${id} for ${email}`); };
  const editable = (id) => { const f = found(id); return edits(f) ? f : refuse(`${email} may only view "${f.name}"`); };
  const bytes = (op) => Buffer.from(op.base64 || "", "base64");
  // what was made on Drive itself no page made, so Google's per-file permission lets no page change it until it is picked
  const outside = (f) => { f.by = "drive.google.com"; made.add(f.id); return f; };

  // what an op needs of Drive, refused before anything is done
  const may = (op) => {
    if (!does[op.do]) refuse(`it does no such thing as ${op.do}`);
    if (op.id) editable(op.id);
    if (op.in) editable(op.in);
    if (["share", "unshare"].includes(op.do) && !op.with) refuse("say with whom, an email or anyone");
    if (op.do === "delete" && !owns(found(op.id))) refuse(`"${found(op.id).name}" is not ${email}'s to delete`);
  };
  const does = {
    folder(op) { const f = w.of(drive.get(op.in ?? mine())).folder(op.name); made.add(f.id); return `folder ${f.id}  ${op.name}/`; },
    file(op) { const f = outside(w.of(drive.get(op.in ?? mine())).holds({ name: op.name, bytes: bytes(op) })); return `file ${f.id}  ${op.name}`; },
    rename(op) { const f = drive.get(op.id), was = f.name; w.renameFile(f, op.name); return `"${was}" is now "${op.name}"`; },
    write(op) { const f = drive.get(op.id); w.rewriteFile(f, bytes(op)); return `"${f.name}" now holds ${f.bytes.length} bytes`; },
    move(op) { const f = drive.get(op.id), to = drive.get(op.in); w.moveFile(f, to); return `"${f.name}" is now in "${to.name}"`; },
    bin(op) { const f = drive.get(op.id); w.trashFile(f); return `"${f.name}" is in the bin`; },
    delete(op) { const f = drive.get(op.id); w.removeFile(f); return `"${f.name}" is gone`; },
    share(op) {
      const f = drive.get(op.id), on = w.of(f);
      if (op.with === "anyone") { on.public(); if (op.edit) on.linkEditable(); } else if (op.edit) on.writableBy(...(nearest(drive.writers, f) ?? []), op.with); else drive.readers.set(f.id, new Set([...(drive.readers.get(f.id) ?? []), op.with]));
      return `"${f.name}" can be ${op.edit ? "edited" : "read"} by ${op.with}`;
    },
    unshare(op) {
      const f = drive.get(op.id), on = w.of(f);
      if (op.with === "anyone") on.private(); else on.unsharedWith(op.with);
      return `"${f.name}" is no longer shared with ${op.with}`;
    },
  };
  return {
    may,
    act: (op) => { may(op); return does[op.do](op); },
    read: (id) => found(id).bytes ?? refuse("a folder has no contents to read; list says what is in it"),
    list() {
      const line = (f, depth) => `${"  ".repeat(depth)}${f.id}  ${f.name}${f.folder ? "/" : `  ${f.bytes.length} bytes`}${edits(f) ? owns(f) ? "  (yours)" : "  (you may edit)" : ""}${f.trashed ? "  (in the bin)" : ""}`;
      const under = (f, depth) => [line(f, depth), ...drive.files.filter((g) => g.parent === f.id && sees(g)).flatMap((g) => under(g, depth + 1))];
      // a folder shared by its link alone is on no one's list until they are told of it
      const known = (f) => f.id === study || edits(f) || [...above(f)].some((g) => drive.readers.get(g.id)?.has(email));
      return drive.files.filter((f) => sees(f) && known(f) && ![...above(f)].slice(1).some((g) => sees(g) && known(g))).flatMap((f) => under(f, 0)).join("\n");
    },
  };
}

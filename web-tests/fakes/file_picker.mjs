// The browser's own file pickers (showOpenFilePicker and showSaveFilePicker), as the page tests' fake of them: headless Chromium
// shows none and tells Playwright of none, so a test or the explorer says which file the person picks, or under which name
// they save. It hands over a real file
// handle, made in the page's private storage, so the reference the page keeps opens again from the recents; with no
// file chosen, the person closes the picker. An engine with no such picker is left as it is.
//   filePicker(ctx).picks(path)   the next showing hands over the file at path, and every one after it, until changed;
//     picks(name, bytes) hands over those bytes under that name
//   filePicker(ctx).cancels()     the next showing is closed unanswered, as before any file is chosen
//   filePicker(ctx).shown         how many times the page showed it
//   filePicker(ctx).asked         what its last showing offered: {accept: the extensions, startIn: whether it opened at a file's folder}
//   filePicker(ctx).savesAs(name) the save dialogs after it save under name; savesAs(null), as at first, under the name offered
//   filePicker(ctx).cancelsSave() the save dialogs after it are closed unanswered
//   filePicker(ctx).saving        how many save dialogs the page showed, and what the last offered: {shown, offered: its name}
// A file saved lands as the browser's download of it, under the name the person gave, as Playwright tells of any download.
// Where the engine has no save dialog (Firefox, Safari), the page downloads under the name it offers, asking nothing:
//   await asksWhereToSave(page)   whether the browser the page runs in shows one
import fs from "node:fs";
import path from "node:path";

const fakes = new WeakMap();
export const filePicker = (ctx) => fakes.get(ctx);
export const asksWhereToSave = (page) => page.evaluate(() => typeof window.showSaveFilePicker === "function");

export async function fakeFilePicker(ctx) {
  let chosen = null, saveAs = null, cancelling = false;
  const picker = {
    shown: 0,
    asked: null,
    picks(file, bytes) { chosen = bytes ? { name: file, bytes: Buffer.from(bytes) } : { name: path.basename(file), path: file }; return picker; },
    cancels() { chosen = null; return picker; },
    saving: { shown: 0, offered: null },
    savesAs(name) { saveAs = name; cancelling = false; return picker; },
    cancelsSave() { cancelling = true; return picker; },
  };
  fakes.set(ctx, picker);
  await ctx.exposeBinding("__fakeFilePicker", (_, asked) => {
    picker.shown++; picker.asked = asked;
    return chosen && { name: chosen.name, bytes: (chosen.bytes || fs.readFileSync(chosen.path)).toString("base64") };
  });
  await ctx.exposeBinding("__fakeSavePicker", (_, offered) => {
    picker.saving.shown++; picker.saving.offered = offered;
    return cancelling ? null : saveAs || offered;
  });
  await ctx.addInitScript(() => {
    if (typeof window.showSaveFilePicker === "function") {
      window.showSaveFilePicker = async (options = {}) => {
        const name = await window.__fakeSavePicker(options.suggestedName || "");
        if (!name) throw new DOMException("The user aborted a request.", "AbortError");
        const parts = [];
        return { kind: "file", name, createWritable: async () => ({
          write: async (data) => { parts.push(data); },
          close: async () => {
            const href = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(new Blob(parts)); });
            Object.assign(document.createElement("a"), { href, download: name }).click();
          },
        }) };
      };
    }
    if (typeof window.showOpenFilePicker !== "function") return;
    window.showOpenFilePicker = async (options = {}) => {
      const file = await window.__fakeFilePicker({ accept: (options.types || []).flatMap((t) => Object.values(t.accept || {}).flat()), startIn: !!options.startIn });
      if (!file) throw new DOMException("The user aborted a request.", "AbortError");
      const dir = await navigator.storage.getDirectory(), h = await dir.getFileHandle(file.name, { create: true }), w = await h.createWritable();
      await w.write(Uint8Array.from(atob(file.bytes), (c) => c.charCodeAt(0)));
      await w.close();
      return [h];
    };
  });
}

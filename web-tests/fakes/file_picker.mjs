// The browser's own file picker (showOpenFilePicker), as the page tests' fake of it: headless Chromium shows none and
// tells Playwright of none, so a test or the explorer says which file the person picks. It hands over a real file
// handle, made in the page's private storage, so the reference the page keeps opens again from the recents; with no
// file chosen, the person closes the picker. An engine with no such picker is left as it is.
//   filePicker(ctx).picks(path)   the next showing hands over the file at path, and every one after it, until changed;
//     picks(name, bytes) hands over those bytes under that name
//   filePicker(ctx).cancels()     the next showing is closed unanswered, as before any file is chosen
//   filePicker(ctx).shown         how many times the page showed it
//   filePicker(ctx).asked         what its last showing offered: {accept: the extensions, startIn: whether it opened at a file's folder}
import fs from "node:fs";
import path from "node:path";

const fakes = new WeakMap();
export const filePicker = (ctx) => fakes.get(ctx);

export async function fakeFilePicker(ctx) {
  let chosen = null;
  const picker = {
    shown: 0,
    asked: null,
    picks(file, bytes) { chosen = bytes ? { name: file, bytes: Buffer.from(bytes) } : { name: path.basename(file), path: file }; return picker; },
    cancels() { chosen = null; return picker; },
  };
  fakes.set(ctx, picker);
  await ctx.exposeBinding("__fakeFilePicker", (_, asked) => {
    picker.shown++; picker.asked = asked;
    return chosen && { name: chosen.name, bytes: (chosen.bytes || fs.readFileSync(chosen.path)).toString("base64") };
  });
  await ctx.addInitScript(() => {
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

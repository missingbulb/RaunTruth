// A study's modules as text, for the frame it runs in: the frame has no network, so the page asks for each file, at the
// address a page importing it would, and hands them over.
import { named } from "./inside/link.js";

// each module the entries reach by static imports, themselves included, its text by its path from the site's root;
// read(path) gives one's. Those one module names are asked for at once
/**
 * @param {readonly string[]} entries
 * @param {(path: string) => Promise<string>} read
 * @returns {Promise<Record<string, string>>}
 */
export async function moduleTexts(entries, read) {
  /** @type {Map<string, string | null>} */
  const texts = new Map();
  /** @param {string} path @returns {Promise<void>} */
  const reach = async (path) => {
    if (texts.has(path)) return;
    texts.set(path, null);
    const text = await read(path);
    texts.set(path, text);
    await Promise.all(named(path, text).map(reach));
  };
  await Promise.all(entries.map(reach));
  return /** @type {Record<string, string>} */ (Object.fromEntries(texts));
}

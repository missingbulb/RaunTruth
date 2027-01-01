// A person's settings file in a storage of theirs where it has one place, known without looking for it (req/shell/account/settings-apart).
// They see it there, so one they emptied or broke is met as one that says nothing.
"use strict";
/** @import { SettingsFile } from "./identity/identity.js" */
/** @import { StoreKind } from "../base/log_codes.js" */

// place: the storage, as the page says it; read, write: the file asked for, and put there in full
/** @param {{ id: string, name: string, place: string, tells: (kind: StoreKind, v: string) => void, read: () => Promise<Response>, write: (body: string) => Promise<unknown> }} deps @returns {SettingsFile} */
export function settingsByPath({ id, name, place, tells, read: asked, write: put }) {
  // read as it is looked for, one request for both, and given to the read that follows
  /** @type {Record<string, unknown> | null | undefined} */
  let found;
  /** @returns {Promise<Record<string, unknown> | null>} */
  async function read() {
    const text = await (await asked()).text();
    tells("read", name);
    try { const doc = JSON.parse(text); if (doc && typeof doc === "object" && !Array.isArray(doc)) return doc; } catch { /* said below */ }
    console.warn(`the settings file in ${place} holds no settings: it is started again`);
    return null;
  }
  /** @param {StoreKind} kind @param {string} body */
  const write = async (kind, body) => { found = undefined; await put(body); tells(kind, name); return id; };
  return {
    async find() {
      try { found = await read(); return id; } catch (e) { if (/** @type {{ status?: number }} */ (e)?.status === 404) return null; throw e; }
    },
    async read() { if (found === undefined) return read(); const doc = found; found = undefined; return doc; },
    make: (body) => write("create", body),
    replace: (_, body) => write("write", body),
  };
}

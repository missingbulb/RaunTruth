// The public repo's file the site does not publish (req/setup/github-facts): a study's model schema, read from GitHub's raw files on the
// default branch with no sign-in, sending nothing but the request. The only file that names GitHub's hosts.
"use strict";
import { work } from "../base/pending.js";
import { html } from "../base/dom.js";

/**
 * A study's model format as its schema names it
 * @typedef {{ title: string | null, version: number | null, link: string }} ModelFormat
 */
/** @typedef {{ format: ModelFormat | null }} GithubFacts */
/**
 * The page's network calls (network_calls.js), of what a read here needs
 * @typedef {{ during<T>(key: string, what: string, run: () => Promise<T>): Promise<T> }} ShownCalls
 */

export const REPO = "missingbulb/RaunTruth";
const RAW = `https://raw.githubusercontent.com/${REPO}/HEAD`;
const PAGES = `https://github.com/${REPO}`;

export const label = "GitHub";
export const logo = {
  id: "github-logo",
  symbol: html`<symbol id="github-logo" viewBox="0 0 16 16"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.34c-2.23.48-2.7-1.08-2.7-1.08-.36-.93-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.71 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.19c0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></symbol>`,
};

// the address on GitHub of a file of the study's folder, or of the folder itself
/** @type {(study: string, path: string) => string} */
export const link = (study, path) => `${PAGES}/${path ? "blob" : "tree"}/HEAD/studies/${study}${path ? "/" + path : ""}`;

// the file's text, or null where the repo has no such file; a failure of GitHub's own throws
/** @param {string} study @param {string} file @returns {Promise<string | null>} */
async function text(study, file) {
  const r = await fetch(`${RAW}/studies/${study}/${file}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub answered ${r.status} for ${file}`);
  return r.text();
}

/** @param {string | null} schemaText @param {string} study @returns {ModelFormat | null} */
function formatOf(schemaText, study) {
  if (schemaText == null) return null;
  let schema;
  try { schema = JSON.parse(schemaText); } catch { return null; }
  const version = String(schema.description ?? "").match(/\bversion (\d+)\b/);
  return { title: schema.title ?? null, version: version ? +version[1] : null, link: link(study, "model.schema.json") };
}

/** @type {Map<string, Promise<GithubFacts>>} */
const known = new Map();

// {format: {title, version, link} | null} of the study, once per study in a visit; calls: the page's network calls, which show the read
// (a read with none to show it is refused); unknown is null, never a guess. The scorer is a link (see link()), never read.
/**
 * @param {string} study
 * @param {{ calls?: ShownCalls }} [options]
 * @returns {Promise<GithubFacts>}
 */
export function facts(study, { calls } = {}) {
  if (!calls) throw new Error("facts() needs the page's network calls, which show the read");
  if (known.has(study)) return /** @type {Promise<GithubFacts>} */ (known.get(study));
  const read = () => text(study, "model.schema.json").then((schema) => ({ format: formatOf(schema, study) }));
  const shown = calls.during("github", "the model format", read);
  const counted = work.during(shown, "GitHub facts");
  known.set(study, counted);
  counted.catch(() => known.delete(study));
  return counted;
}

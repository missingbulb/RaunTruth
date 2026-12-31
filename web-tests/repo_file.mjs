// What a test's server sends for a path into the repo: a study's address (/web/<id>, or /web/ for the
// default study) is the page, as the build publishes it under each listed study's id, and /web/setup is Study Setup's
// own page; a file at the top that the repo
// keeps elsewhere is what the site serves there (web/www/'s own, or the analytics loader the build tree commits); a
// file of one of the tests' own studies is served under /studies/ beside the real ones, though the site never
// publishes it; a library the build puts under the page's vendor/ (dev/tools/build/vendored.py) is the package installed for
// the tests; anything else is the repo's own file.
import fs from "node:fs";
import path from "node:path";
import { complete } from "../web/storage/study_layout.js";

export const TEST_STUDIES = "web-tests/studies";

// every study's folder, the real ones' and the tests' own, [{id, dir}] by id
export const studyDirs = (repo) => [path.join(repo, "studies"), path.join(repo, TEST_STUDIES)]
  .flatMap((top) => fs.readdirSync(top).filter((id) => fs.existsSync(path.join(top, id, "study.json"))).map((id) => ({ id, dir: path.join(top, id) })))
  .sort((a, b) => a.id.localeCompare(b.id));
export const studyDir = (repo, id) => studyDirs(repo).find((s) => s.id === id)?.dir;
// a study's study.json, with what its folder fixes filled in (req/shell/study/layout)
export const studyManifest = (dir) => complete(JSON.parse(fs.readFileSync(path.join(dir, "study.json"), "utf8")), path.basename(dir));

// the file of a tests' study at u, /studies/<id>/..., when no real study has that id
export function testStudyFile(repo, u) {
  const id = /^\/studies\/([\w-]+)\//.exec(u)?.[1];
  if (id && !fs.existsSync(path.join(repo, "studies", id)) && fs.existsSync(path.join(repo, TEST_STUDIES, id))) return path.join(repo, TEST_STUDIES, u.slice("/studies/".length));
}

const isStudy = (repo, id) => !!studyDir(repo, id);

export function repoFile(repo, u) {
  if (u === "/web/setup") return path.join(repo, "web", "setup.html");
  const id = /^\/web\/([\w-]*)$/.exec(u)?.[1];
  if (id === "" || (id && isStudy(repo, id))) return path.join(repo, "web", "index.html");
  const own = testStudyFile(repo, u);
  if (own) return own;
  // /web/vendor/<package>-<version>/<file>: the pinned bytes, which the installer checks
  const vendored = /^\/web\/vendor\/([\w-]+)-[\d.]+\/([\w.]+)$/.exec(u);
  if (vendored) return path.join(repo, "web-tests", "node_modules", vendored[1], "build", vendored[2]);
  const top = /^\/[^/]+$/.test(u) && !fs.existsSync(path.join(repo, u))
    && [path.join(repo, "web", "www", u), path.join(repo, "dev", "build", "site", u)].find((f) => fs.existsSync(f));
  return top || path.join(repo, u);
}


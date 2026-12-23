// Preloaded into a test's Node (node --import, by run_driver or NODE_OPTIONS) while TEST_READS names a folder: every file of the repo
// this process reads, imports or lists is written there as it ends, under the test pytest was running (reads.py folds them).
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const out = process.env.TEST_READS;
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
if (out) {
  const read = new Set(), listed = new Set();
  const note = (into, p) => {
    try {
      if (p instanceof URL || (typeof p === "string" && p.startsWith("file:"))) p = fileURLToPath(p);
      if (Buffer.isBuffer(p)) p = p.toString();
      if (typeof p !== "string") return;
      p = path.resolve(p);
      if (p === repo) into.add(".");
      else if (p.startsWith(repo + path.sep)) into.add(p.slice(repo.length + 1));
    } catch {
      // a path this cannot name is not a file of the repo
    }
  };
  const wrap = (owner, name, into) => {
    const real = owner[name];
    owner[name] = function (p, ...rest) {
      note(into, p);
      return real.call(this, p, ...rest);
    };
    // what util.promisify(fs.readFile) takes instead of the function
    for (const key of Object.getOwnPropertySymbols(real)) owner[name][key] = real[key];
  };
  for (const name of ["readFileSync", "readFile", "createReadStream", "openSync", "open", "copyFileSync", "copyFile", "cpSync", "cp"]) wrap(fs, name, read);
  for (const name of ["readdirSync", "readdir", "opendirSync", "opendir"]) wrap(fs, name, listed);
  for (const name of ["readFile", "open", "copyFile"]) wrap(fs.promises, name, read);
  for (const name of ["readdir", "opendir"]) wrap(fs.promises, name, listed);
  module.syncBuiltinESMExports();
  module.registerHooks({
    load(url, context, next) {
      if (url.startsWith("file:")) note(read, url.split("?")[0].split("#")[0]);
      return next(url, context);
    },
  });
  // a Node this one starts records too
  process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ""} --import=${import.meta.url}`.trim();
  process.on("exit", () => {
    const line = { test: process.env.PYTEST_CURRENT_TEST || null, by: "node", read: [...read].sort(), listed: [...listed].sort() };
    fs.appendFileSync(path.join(out, `node-${process.pid}.jsonl`), JSON.stringify(line) + "\n");
  });
}

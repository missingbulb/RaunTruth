// Prints, as one JSON list, each study folder named on the command line with its study.json completed by the page's
// reading of the layout (web/storage/study_layout.js), for test_study_contract.py to hold against the lab's.
//   node web-tests/study_layout_driver.mjs DIR...
import fs from "node:fs";
import path from "node:path";
import { complete } from "../web/storage/study_layout.js";

console.log(JSON.stringify(process.argv.slice(2).map((d) => complete(JSON.parse(fs.readFileSync(path.join(d, "study.json"), "utf8")), path.basename(d)))));

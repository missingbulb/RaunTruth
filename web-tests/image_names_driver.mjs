// Runs the name rules of a study's data folders (web/formats/image_names.js) under Node and prints the outcome as one
// JSON object for test_image_names.py to judge.
//   node web-tests/image_names_driver.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const names = await import(path.join(repo, "web", "formats", "image_names.js"));
const { keptByPage } = await import(path.join(repo, "web", "formats", "accepts.js"));

console.log(JSON.stringify({
  kept: Object.fromEntries(["RaunTruth-previews.tiff", "rauntruth-previews.tiff", "RAUNTRUTH-x.json", "a_model.json", "a.tif", "model.json", "my_model.json.tif", "xRaunTruth-a.json", "a_areas.json", "areas.json", "my_areas.json.tif"]
    .map((n) => [n, names.kept(n)])),
  oneRule: keptByPage === names.kept,
  model: names.modelName("r_4.tif"),
  dotted: names.modelName("a.b.tif"),
  bare: names.modelName("noext"),
  areas: [names.areasName?.("r_4.tif"), names.areasName?.("a.b.tif"), names.areasName?.("noext")],
  repeated: {
    stem: names.repeated(["r_4.tif", "r_4.png", "b.tif"]),
    same: names.repeated(["r_4.tif", "r_4.tif"]),
    none: names.repeated(["a.tif", "b.tif"]),
    cased: names.repeated(["R_4.tif", "r_4.png"]),
    kept: names.repeated(["a.tif", "a_model.json", "RaunTruth-previews.tiff"]),
    areas: names.repeated(["a.tif", "a_areas.json"]),
  },
}));

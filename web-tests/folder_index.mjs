// The study index, as Study Setup writes it, of the images a Drive folder holds: what a page needs to know which folder an image
// is in (req/shell/data/index). A root's indexes() writes it as the index file:
//   holdImages(w.of(DATA), [image, second]);                       the image files at those paths, held by the folder
//   root.indexes(folderImages(drive.files, DATA));                 files: the fake's records; folder: the folder's id
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const IMAGE = /\.(png|jpe?g|tiff?)$/i;

export function holdImages(folder, paths) {
  return paths.map((p) => folder.holds({ name: path.basename(p), mimeType: /\.png$/i.test(p) ? "image/png" : "image/tiff", bytes: fs.readFileSync(p) }));
}

export function folderImages(files, folder, name = "Study folder") {
  // the files the page keeps beside the images are never indexed (req/shell/data/hidden-files)
  return files.filter((f) => f.parent === folder && !f.folder && IMAGE.test(f.name) && !/^rauntruth-/i.test(f.name))
    .map((f) => ({ id: f.id, name: f.name, folder, path: [name], size: f.bytes.length, sha: createHash("sha256").update(f.bytes).digest("hex"), modified: null }));
}

// The images a stand-in study holds in its root, moved into a data folder of their own that the study file lists, the study index
// saying so, and Drive letting only those named write it (the root they cannot): where a tagger's models are saved beside the images.
// Returns the folder's id.
export function moveToData({ w, drive, root, ROOT, writers = [] }) {
  const DATA = w.of(ROOT).folder("Data").public().id;
  for (const f of drive.files) if (f.parent === ROOT && !f.folder && IMAGE.test(f.name)) w.moveFile(f, DATA);
  w.of(DATA).writableOnlyBy(...writers);
  root.saysStudy({ folders: [DATA] });
  root.indexes(folderImages(drive.files, DATA));
  return DATA;
}

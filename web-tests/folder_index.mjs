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
  return files.filter((f) => f.parent === folder && !f.folder && IMAGE.test(f.name))
    .map((f) => ({ id: f.id, name: f.name, folder, path: [name], size: f.bytes.length, sha: createHash("sha256").update(f.bytes).digest("hex"), modified: null }));
}

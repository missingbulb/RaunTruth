// The Image Viewer's page: the shell loads, shows and pans the image; the viewer brings its own image browser, the study
// having no root of its own to index (req/viewer/image-browser).
import * as imageBrowser from "./image-browser/browser.js";

export const parts = { "image-browser": imageBrowser };
export function mount() {
  return {};
}

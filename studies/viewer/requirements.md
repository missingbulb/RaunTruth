# The Image Viewer page's requirements

What a person using the Image Viewer sees and can do beyond the shell, which
[the shell's requirements](../../dev/requirements/requirements.md) state with the conventions this spec
follows too: tags, their order, **Tentative** and **Undecided**.

## `req/viewer` The Image Viewer: any image from this computer or from Google Drive

- `req/viewer/image-browser` Open Image browses Google Drive from a pasted link: a folder's subfolders and images, down into a subfolder and up to its parent.
  <details>

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1391): the Image Viewer has no study root and no index, so
  it brings its own image browser, run in a frame of its own (`req/shell/study/sandbox/image-browser`), shown in the Open Image dialog
  in place of the shell's tag list (`req/shell/drive/dialog`). A link box and Go take the link of a Drive image or
  folder: one shared as "Anyone with the link", or, signed in, any the user's account can see
  (`req/shell/drive/credentials`). An image's link opens it at once; a folder's lists its subfolders, then the images
  the viewer opens (its `files.accept`), each row as the shell's dialog draws one, its thumbnail from the folder's
  previews file where it has one, else Drive's own small picture of it, never a TIFF's. A click selects a row; Open,
  a double click or Enter opens it: an image loads, a folder lists its contents. Over the list a trail names the
  folders from the one the link gave down to the one listed, each a link back to it, headed by a `..\` link, drawn
  like them, that lists the listed folder's parent: within the trail with no request, and above the pasted folder by
  one request to Drive for the folder's parent (approved by the owner on 2026-12-10); a folder whose parent the user
  may not read says so and stays. The dialog opens on the link last pasted (`rauntruth-drive-link`, which follows a
  signed-in user, `req/shell/account/sign-in`), and lists a folder link at once; opening on a link is not pasting it. Tentative:
  offline, it lists the images kept on this device (`req/shell/offline/default`); no folder listing is kept. While
  Drive asks the site to wait (`req/shell/drive/throttle`) the box and Go are disabled, and the link is listed again
  once the wait ends. Test: `studies/viewer/web-tests/test_image_browser.py`.
  </details>

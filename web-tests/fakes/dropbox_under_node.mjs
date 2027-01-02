// Dropbox under Node, for a test of the page's own Dropbox code with no browser: the same servers the page tests' browser
// has (dropbox.mjs), answering Node's fetch, and the deploy's Dropbox key where the page reads it. Imported, and called, before
// the page's modules.
//   const dropbox = dropboxUnderNode();   the fake's own, with its knobs
import { APP_KEY, DROPBOX, dropboxAnswers, dropboxIn } from "./dropbox.mjs";
import { answersFetch } from "./node_fetch.mjs";

export function dropboxUnderNode() {
  const dropbox = dropboxIn({});
  answersFetch({ matches: DROPBOX, respond: dropboxAnswers(dropbox), config: { dropbox: { appKey: APP_KEY } } });
  return dropbox;
}

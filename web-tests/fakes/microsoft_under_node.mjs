// Microsoft under Node, for a test of the page's own OneDrive code with no browser: the same servers the page tests' browser has
// (microsoft.mjs), answering Node's fetch, and the deploy's Microsoft app where the page reads it. Imported, and called, before the
// page's modules.
//   const microsoft = microsoftUnderNode();   the fake's own, with its knobs
import { CLIENT_ID, MICROSOFT, microsoftAnswers, microsoftIn } from "./microsoft.mjs";
import { answersFetch } from "./node_fetch.mjs";

export function microsoftUnderNode() {
  const microsoft = microsoftIn({});
  // a browser says of itself which page asks
  answersFetch({ matches: MICROSOFT, respond: microsoftAnswers(microsoft), config: { microsoft: { clientId: CLIENT_ID } }, headers: { origin: "https://rauntruth.com" } });
  return microsoft;
}

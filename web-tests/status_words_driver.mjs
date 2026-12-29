// req/shell/status-bar/short under Node: what the status line says of each outcome of the storage layer (web/shell/status_line.js),
// on the study's page and in Study Setup, and of a file by its name. Prints one JSON object the test reads.
//   node web-tests/status_words_driver.mjs
import { failure, ofFile, LONGEST } from "../web/shell/status_line.js";
import { Answer } from "../web/storage/outcomes.js";

const label = "Google Drive", words = { signedOut: "you are signed out of Google", notPicked: "file not selected in Google's window" };
// an error the storage layer answered as outcome o
const threw = (o, message = "the store's own words") => { const error = new Error(message); new Answer({ ...o, message, error }); return error; };
const outcomes = {
  binned: { kind: "missing", binned: true }, missing: { kind: "missing" }, changed: { kind: "changed" },
  ...Object.fromEntries(["view", "unpermitted", "not-picked", "not-ours", "signed-out"].map((why) => [why, { kind: "denied", why }])),
  ...Object.fromEntries(["offline", "throttled", "stopped", "failed"].map((why) => [why, { kind: "unknown", why }])),
};
const said = (at) => Object.fromEntries(Object.entries(outcomes).map(([k, o]) => [k, failure("Not saved", threw(o), { label, words, offline: k === "offline", ...at })]));
console.log(JSON.stringify({ longest: LONGEST, study: said({}), setup: said({ setup: true }),
  dropped: failure("Not saved", threw(outcomes.offline), { label, words, offline: false }),
  cramped: failure("Common model not read", threw(outcomes.missing), { label, words, offline: false }),
  other: failure("Not saved", new Error("no room"), { label, words, offline: false }),
  names: { short: ofFile("acme.png", "could not be opened"), long: ofFile(`${"acme-".repeat(20)}z_7.png`, "not uploaded: the study owner locked its model") } }));

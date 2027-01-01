// A problem report (req/shell/report/bug): a new GitHub issue on the repo's bug-report form, its fields filled in
// with the browser, the study, the page's state and the user's last actions, for the user to read, add to and
// submit themselves; the page sends nothing. Each page says what its own state is; the browser, whether the page supports it
// (req/shell/browsers/supported), where the page is, and the actions kept are said alike on both.
"use strict";
import { work } from "../base/pending.js";
import { identify, verdict } from "./browsers.js";
import { after } from "../base/pacing.js";
/** @import { SupportedBrowser } from "./browsers.js" */
/** @import { PageLog } from "../base/action_log.js" */
/** @import { Query } from "./page.js" */
/** @import { NetworkCalls } from "./network_calls.js" */
/** @typedef {[label: string, text: string][]} StateLines */
export const BUG_FORM = "bug-report.yml";
// how many of the log's last lines a report quotes, and how many of the records before its newest error, where they fit
export const ACTIONS_QUOTED = 15;
export const BEFORE_QUOTED = 15;
// the most a new issue's address may take: GitHub refuses a longer one as too long, at a size it does not publish
export const URL_BUDGET = 6500;
// the icon's words after an error, and what the log's links say
const ERROR_LABEL = "Report a problem: an error happened";
const ERROR_HELP = "The page met an error. Click to report it: the report includes what happened before it.";
// the log's links as they read, and once they did their work
const LINKS = { download: ["download it", "Downloaded!"], copy: ["copy it", "Copied!"] };
// the clipboard refused: "download it" a link in the words, as in the dialog's own
const NOT_COPIED = ["The log could not be copied: ", "download it", " instead."];

// the study as a report names it: one at a root of its own by its storage system and its code, never by its key, which for some systems
// is a sharing link that opens its folder, and a report is public
/**
 * @param {{ id: string, code: string, title: string, stage?: string | null, root?: string | null } | null | undefined} study
 * @param {Pick<ReturnType<typeof import("../storage/systems.js").registry>, "ofStudy">} systems
 */
export const studyLine = (study, systems) => (study
  ? `${study.title} (${study.code === study.id ? study.id : `the code of ${study.code}, in ${systems.ofStudy(study)?.label ?? "a storage system not known"}`}), stage ${study.stage ?? "none"}`
  : "none open");

// the new issue's address, cut to the budget: the oldest lines go first, then the newest error's records before it, then
// its stack from the bottom. browser: {text, supported}; state: [[label, text]]; actions: lines, oldest first; errors: the
// newest error's whole text, then a line for each earlier one
/**
 * @param {{ repo: string, browser: { text: string, supported: boolean }, state: StateLines, actions: string[], errors: string[] }} report
 * @returns {string}
 */
export function problemUrl({ repo, browser, state, actions, errors }) {
  const cut = "(Cut to fit: the whole log can be downloaded from Report a problem on the page.)";
  let lines = actions.map((l, i) => `${i + 1}. ${l}`), errs = [...errors], trimmed = false;
  const make = () => `https://github.com/${repo}/issues/new?${new URLSearchParams({
    template: BUG_FORM,
    title: browser.supported ? "Problem: " : "Unsupported browser: ",
    browser: browser.text,
    state: state.map(([k, v]) => `- ${k}: ${v}`).join("\n"),
    actions: (trimmed ? cut + "\n" : "") + (lines.length ? lines.join("\n") : "None kept on this device."),
    errors: errs.length ? errs.join("\n\n") : "None.",
  })}`;
  let url = make();
  while (url.length > URL_BUDGET) {
    trimmed = true;
    if (lines.length) lines.shift();
    else if (errs.length > 1) errs.pop();
    else if (errs.length && errs[0].includes("\n")) errs[0] = errs[0].split("\n").slice(0, -1).join("\n");
    else if (errs.length) errs[0] = errs[0].slice(0, Math.max(0, errs[0].length - 200));
    else break;
    url = make();
  }
  return url;
}

// the whole log as JSON lines: copy() puts it on the clipboard, throwing where the browser refuses; download() saves it,
// named for the page and the day
/** @param {PageLog} log @param {string} page */
export function logFile(log, page) {
  return {
    copy: async () => navigator.clipboard.writeText(await log.dump()),
    async download() {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([await log.dump()], { type: "application/x-ndjson" }));
      a.download = `rauntruth-log-${page.replace(/\W+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.jsonl`;
      a.click(); after(1000, () => URL.revokeObjectURL(a.href));
    },
  };
}

// The status bar's icon and the avatar's menu open the report. Its verdict on the browser is null until browsers.json is read: unknown,
// and the icon stays the plain one. An error the page met since the last report marks the icon, until it is reported or
// dismissed. page: which page it is; state(): the page's own lines, [[label, text]], never naming an image; log: the page's log.
/** @param {{ $: Query, calls: NetworkCalls, log: PageLog, repo: string, page: string, state: () => StateLines }} deps */
export function problemReport({ $, calls, log, repo, page, state }) {
  const thisBrowser = identify(navigator.userAgent, navigator.maxTouchPoints);
  let /** @type {ReturnType<typeof verdict> | null} */ browserVerdict = null, /** @type {string | null} */ fullVersion = null;
  const icon = $("#sb-report"), plainHelp = /** @type {string} */ (icon.dataset.help), plainLabel = /** @type {string} */ (icon.getAttribute("aria-label"));
  // the icon's words: the browser's warning first, else the error met, else the plain ones
  function mark() {
    const bad = log.unreported(), unsupported = browserVerdict && !browserVerdict.ok;
    icon.classList.toggle("has-error", bad);
    icon.setAttribute("aria-label", unsupported ? "Unsupported browser" : bad ? ERROR_LABEL : plainLabel);
    icon.dataset.help = unsupported ? `${/** @type {{ why: string }} */ (browserVerdict).why} Click to report a problem.` : bad ? ERROR_HELP : plainHelp;
    $("#report-dismiss").hidden = !bad;
  }
  log.onChange(mark);
  log.ready.then(mark);
  work.during(calls.during("site", "the supported browsers", () => fetch(new URL("../browsers.json", import.meta.url))).then((r) => r.json()), "the supported browsers read").then((/** @type {{ supported: SupportedBrowser[] }} */ { supported }) => {
    browserVerdict = verdict(thisBrowser, supported);
    if (browserVerdict.ok) return;
    icon.classList.add("unsupported");
    mark();
  }).catch((e) => console.warn("the list of supported browsers could not be read:", e));
  // Chromium browsers give their full version only when asked, and the report is opened within the click, so asked now
  /** @type {Record<string, string>} */
  const BRANDS = { Chrome: "Google Chrome", Edge: "Microsoft Edge", Opera: "Opera" };
  navigator.userAgentData?.getHighEntropyValues(["fullVersionList"])
    .then((v) => { fullVersion = v.fullVersionList?.find((b) => b.brand === BRANDS[/** @type {string} */ (thisBrowser.name)])?.version || null; }, () => {});
  function browserText() {
    const name = thisBrowser.name || "An unknown browser", unsupported = browserVerdict && !browserVerdict.ok ? ", not supported" : "";
    return `${name} ${fullVersion || thisBrowser.version || ""} on ${thisBrowser.os}${unsupported} (${navigator.userAgent})`;
  }
  /** @returns {StateLines} */
  const pageNow = () => [["Page", page], ...state(),
    ["Online", navigator.onLine ? "yes" : "no"],
    ["Signed in", $("#sign-out").hidden ? "no" : "yes"],
    ["Window", `${innerWidth} × ${innerHeight}, pixel ratio ${devicePixelRatio}`],
    ["Memory", navigator.deviceMemory ? `about ${navigator.deviceMemory} GB` : "not said by this browser"],
  ];
  const dialog = /** @type {HTMLDialogElement} */ ($("#report-dlg"));
  // the report says first where it goes: a public issue on GitHub, which needs an account there. It is made as it is asked for, so the
  // lines it quotes end with the asking; the newest error in full, the earlier ones a line each
  /** @type {string | null} */
  let reporting = null;
  function report() {
    /** @type {HTMLDetailsElement} */ ($("#user-menu")).open = false;
    log.add("report.open");
    const [newest, ...earlier] = log.errors().reverse();
    reporting = problemUrl({ repo, browser: { text: browserText(), supported: browserVerdict?.ok !== false }, state: pageNow(),
      actions: log.lines(ACTIONS_QUOTED),
      errors: newest ? [log.errorText(newest, { before: BEFORE_QUOTED }), ...earlier.slice(0, 5).map((e) => `Earlier: ${e.type}: ${e.msg.split("\n")[0]} (${e.src}, ${e.n} time(s))`)] : [] });
    mark();
    $("#report-download").textContent = LINKS.download[0]; $("#report-copy").textContent = LINKS.copy[0]; $("#report-msg").textContent = "";
    dialog.showModal();
  }
  // the whole log, as text a person can paste, and as a file to drag into the issue
  const file = logFile(log, page);
  const link = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: NOT_COPIED[1] });
  link.dataset.log = "download-instead";
  link.onclick = () => $("#report-download").click();
  const notCopied = document.createElement("span");
  notCopied.append(NOT_COPIED[0], link, NOT_COPIED[2]);
  $("#report-copy").onclick = async () => {
    log.add("report.copy");
    try { await file.copy(); $("#report-copy").textContent = LINKS.copy[1]; } catch (e) {
      console.warn("the log could not be copied:", e);
      // redrawn whole: one message in place of another
      if (!$("#report-msg").contains(notCopied)) $("#report-msg").replaceChildren(notCopied);
    }
  };
  $("#report-download").onclick = async () => {
    log.add("report.download");
    await file.download();
    $("#report-download").textContent = LINKS.download[1];
  };
  $("#report-dismiss").onclick = () => { $("#report-msg").textContent = ""; dialog.close(); log.add("report.dismiss"); log.markReported(); };
  $("#report-cancel").onclick = () => { $("#report-msg").textContent = ""; dialog.close(); };
  $("#report-go").onclick = () => { $("#report-msg").textContent = ""; dialog.close(); log.add("report.sent"); log.markReported(); window.open(/** @type {string} */ (reporting), "_blank", "noopener"); };
  icon.onclick = report;
  $("#report-problem").onclick = report;
}

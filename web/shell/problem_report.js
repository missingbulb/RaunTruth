// A problem report (req/shell/report/bug): a new GitHub issue on the repo's bug-report form, its fields filled in
// with the browser, the study, the page's state and the user's last actions, for the user to read, add to and
// submit themselves; the page sends nothing. Each page says what its own state is; the browser, whether the page supports it
// (req/shell/browsers/supported), where the page is, and the actions kept are said alike on both.
"use strict";
import { identify, verdict } from "./browsers.js";
export const BUG_FORM = "bug-report.yml";
// how many of the user's last actions, and of the page's last errors, a report quotes
export const ACTIONS_QUOTED = 5;
export const ERRORS_QUOTED = 3;

const clock = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const listed = (entries, none) => (entries.length ? entries.map((e, i) => `${i + 1}. ${clock(e.at)} ${e.text}`).join("\n") : none);

// the new issue's address. browser: {text, supported}; state: [[label, text]]; actions and errors: the log's
// entries, oldest first
export function problemUrl({ repo, browser, state, actions, errors }) {
  const q = new URLSearchParams({
    template: BUG_FORM,
    title: browser.supported ? "Problem: " : "Unsupported browser: ",
    browser: browser.text,
    state: state.map(([k, v]) => `- ${k}: ${v}`).join("\n"),
    actions: listed(actions, "None kept on this device."),
    errors: listed(errors, "None."),
  });
  return `https://github.com/${repo}/issues/new?${q}`;
}

// The status bar's icon and the avatar's menu open the report. Its verdict on the browser is null until browsers.json is read: unknown,
// and the icon stays the plain one. page: which page it is; state(): the page's own lines, [[label, text]], never naming an image; log:
// the action log.
export function problemReport({ $, calls, log, repo, page, state }) {
  const thisBrowser = identify(navigator.userAgent, navigator.maxTouchPoints);
  let browserVerdict = null, fullVersion = null;
  calls.during("site", "the supported browsers", () => fetch(new URL("../browsers.json", import.meta.url))).then((r) => r.json()).then(({ supported }) => {
    browserVerdict = verdict(thisBrowser, supported);
    if (browserVerdict.ok) return;
    const b = $("#sb-report");
    b.classList.add("unsupported"); b.setAttribute("aria-label", "Unsupported browser");
    b.dataset.help = `${browserVerdict.why} Click to report a problem.`;
  }).catch((e) => console.warn("the list of supported browsers could not be read:", e));
  // Chromium browsers give their full version only when asked, and the report is opened within the click, so asked now
  const BRANDS = { Chrome: "Google Chrome", Edge: "Microsoft Edge", Opera: "Opera" };
  navigator.userAgentData?.getHighEntropyValues(["fullVersionList"])
    .then((v) => { fullVersion = v.fullVersionList?.find((b) => b.brand === BRANDS[thisBrowser.name])?.version || null; }, () => {});
  function browserText() {
    const name = thisBrowser.name || "An unknown browser", unsupported = browserVerdict && !browserVerdict.ok ? ", not supported" : "";
    return `${name} ${fullVersion || thisBrowser.version || ""} on ${thisBrowser.os}${unsupported} (${navigator.userAgent})`;
  }
  const pageNow = () => [["Page", page], ...state(),
    ["Online", navigator.onLine ? "yes" : "no"],
    ["Signed in", $("#sign-out").hidden ? "no" : "yes"],
    ["Window", `${innerWidth} × ${innerHeight}, pixel ratio ${devicePixelRatio}`],
    ["Memory", navigator.deviceMemory ? `about ${navigator.deviceMemory} GB` : "not said by this browser"],
  ];
  // the report says first where it goes: a public issue on GitHub, which needs an account there. It is made as it is asked for, so the
  // actions it quotes end with the asking
  let reporting = null;
  function report() {
    $("#user-menu").open = false;
    reporting = problemUrl({ repo, browser: { text: browserText(), supported: browserVerdict?.ok !== false }, state: pageNow(),
      actions: log.last(ACTIONS_QUOTED, "action"), errors: log.last(ERRORS_QUOTED, "error") });
    $("#report-dlg").showModal();
  }
  $("#report-cancel").onclick = () => $("#report-dlg").close();
  $("#report-go").onclick = () => { $("#report-dlg").close(); window.open(reporting, "_blank", "noopener"); };
  $("#sb-report").onclick = report;
  $("#report-problem").onclick = report;
}

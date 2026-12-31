// The studies all of whose page code runs in the sandbox (req/shell/study/sandbox), by id; the others' runs in the page
// until each is moved over, but for the logic of one whose study.json names it (`logic`).
/** @type {ReadonlySet<string>} */
export const SANDBOXED = new Set(["viewer"]);

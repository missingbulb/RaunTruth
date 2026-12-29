// How long a test waits for each kind of thing before it fails, one name a kind: a slow runner is answered here once,
// and a wait says what kind of thing it waits for rather than guessing a number.

// a step of the page's own: a click answered, a state drawn, a stand-in's answer taken in
export const STEP = 10000;

// the study's Python started, which on a runner busy with other tests outlasts a step
export const BOOT = 60000;

// a run of a study's algorithm over an image, the study's own work, which outlasts a step on a slow runner
export const RUN = 60000;

// a page opened afresh or signed in again: the site and the study's files read, the sign-in's round trip, before its
// first step
export const LOAD = 30000;

// the page noticing the network gone or back: a call failing, the browser's offline event or its own next look at the
// site
export const NETWORK = 40000;

// a first run on a page whose study's Python is not started yet: the boot, from what the device keeps, then the run
export const FIRST_RUN = 180000;

// a study made available offline: its Python and images downloaded whole over the test's network
export const DOWNLOAD = 240000;

// for the harness's own tests: a wait no deadline ends, stopped by the test's bound, and one meant to run out
export const NEVER = 0;
export const BRIEF = 300;

// a wait meant to run out, past the page's longest wait for a pointer to rest before it shows help
export const PAST_REST = 1000;

// a wait meant to run out on a page that is not at rest, short of the harness's report of a stall
export const SHORT_OF_STALL = 1000;

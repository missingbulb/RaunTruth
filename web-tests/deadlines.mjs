// How long a test waits for each kind of thing before it fails, one name a kind: a slow runner is answered here once,
// and a wait says what kind of thing it waits for rather than guessing a number.

// a step of the page's own: a click answered, a state drawn, a stand-in's answer taken in
export const STEP = 10000;

// the study's Python started, which on a runner busy with other tests outlasts a step
export const BOOT = 60000;

// a run of a study's algorithm over an image, the study's own work, which outlasts a step on a slow runner
export const RUN = 60000;

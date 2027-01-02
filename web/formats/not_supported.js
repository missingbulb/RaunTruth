// A file the page knows for what it is and has no reader for, as against one that is broken: what names its kind, as read after
// "support" (req/shell/support-requests).
"use strict";

export class NotSupported extends Error {
  /** @param {string} message @param {string} what */
  constructor(message, what) { super(message); this.what = what; }
}

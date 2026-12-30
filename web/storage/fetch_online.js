// A request to a service outside the site, cut when the network goes.
"use strict";

export const OFFLINE = "Offline: no internet";

// The network going while a request waits for its answer fails it as a lost network would: no browser promises to
// end a request whose connection went silent, and one sent offline may wait as long
/** @param {string | URL} url @param {RequestInit} init */
export async function fetchOnline(url, init) {
  const cut = new AbortController(), gone = new TypeError(OFFLINE);
  const lost = () => cut.abort(gone), signal = init.signal ? AbortSignal.any([init.signal, cut.signal]) : cut.signal;
  addEventListener("offline", lost);
  try {
    if (!navigator.onLine) lost();
    const r = await fetch(url, { ...init, signal });
    // WebKit still hands over an answer that came as the network went, its body cut
    if (cut.signal.aborted) throw gone;
    return r;
  } catch (e) { throw cut.signal.aborted ? gone : e; } finally { removeEventListener("offline", lost); }
}

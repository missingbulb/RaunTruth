// When an image was opened, as the tag its rows show.
"use strict";
import { html } from "./dom.js";
import { ago, agoWords } from "./text.js";

// short ("6d") or in words with a clock (Open Image's rows); null when that is not known
/** @type {(at: number | null | undefined, long?: boolean) => import("./dom.js").Markup | null} */
export const agoTag = (at, long = false) => (at == null ? null : html`<span class="${long ? "age long" : "age"}" data-help="Opened ${new Date(at).toLocaleString()}">${long ? agoWords(at) : ago(at)}</span>`);

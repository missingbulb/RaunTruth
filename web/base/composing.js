// Whether a key pressed belongs to a word an input method is still composing (Japanese, Chinese, Korean): the Enter that ends the
// word is the field's, not the page's. Safari sends that Enter once the word has ended, marked by its key code alone.
"use strict";
/** @param {KeyboardEvent} e */
export const composing = (e) => e.isComposing || e.keyCode === 229;

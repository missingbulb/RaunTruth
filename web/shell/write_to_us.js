// An email to whoever keeps the site, in the person's own mail program: what it has only by hand, as the address of a study.
"use strict";

const TO = "ariel@rauntruth.com";

/** @param {string} subject @param {string} body */
export const mailTo = (subject, body) => `mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/** @param {string} subject @param {string} body */
export function writeToUs(subject, body) {
  const mail = document.createElement("a");
  mail.href = mailTo(subject, body);
  mail.click();
}

// One click asking for what the page lacks (web/shell/support_request.js, req/shell/support-requests): which refused
// links offer it, what each offer says, and that the landing page's own links open the same emails.
// Run: node web-tests/test_support_request.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { emailFor, emailForAnother, storageAsk } from "../web/shell/support_request.js";

// the storage systems the page has, one here
const systems = { ofLink: (text) => (text.includes("store.acme.example") ? {} : null) };
const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const mailOf = (href) => { const u = new URL(href); return { to: u.pathname, subject: u.searchParams.get("subject"), body: u.searchParams.get("body") }; };

test("the email names what is missing, to whoever keeps the site", () => {
  const m = mailOf(emailFor("Acme & Co"));
  assert.ok(m.to.includes("@") && m.subject.includes("Acme & Co") && m.body.includes("Acme & Co"));
});

const BOX = ["https://app.box.com/s/abc123", "https://acme.app.box.com/folder/12?x=1", "http://acme.box.com/s/abc", " https://APP.BOX.COM/file/9 ", "app.box.com/s/abc123", "https://box.com"];
test("a link of Box, however it is written, is said to be Box's", () => {
  for (const text of BOX) {
    const ask = storageAsk(text, systems);
    assert.match(ask?.says ?? "", /Box/, text);
    assert.equal(ask.href, emailFor("Box"), text);
  }
});

test("a web link of no known service asks for another storage system, never sending the link", () => {
  for (const text of ["https://cloud.acme.example/share/secret", "https://notbox.com/s/1", "https://box.com.acme.example/s/1", "files.acme.example/share/secret"]) {
    const ask = storageAsk(text, systems);
    assert.equal(ask?.says, null, text);
    assert.equal(ask.href, emailForAnother("storage system"), text);
    assert.ok(!decodeURIComponent(ask.href).includes("acme.example"), text);
  }
});

test("text that is no web link, and a link of a system the page supports, offer nothing", () => {
  for (const text of ["", "my folder", "scan.tif", "app.box", "box.com", "https://", "https://box com/", "https://store.acme.example/folder/1"]) assert.equal(storageAsk(text, systems), null, text);
});

test("the landing page's requests open the page's own emails", () => {
  const landing = fs.readFileSync(new URL("../web/www/index.html", import.meta.url), "utf8");
  const asked = [...landing.matchAll(/href="(mailto:[^"]*\?[^"]*)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
  assert.deepEqual(asked, [emailFor("Box"), emailFor("phones and tablets"), emailForAnother("browser")]);
});

let failed = 0;
for (const [name, fn] of cases) { try { fn(); console.log(`ok    ${name}`); } catch (e) { failed++; console.error(`FAIL  ${name}\n${e.stack}`); } }
process.exit(failed ? 1 : 0);

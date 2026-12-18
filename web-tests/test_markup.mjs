// The page's markup helper (web/base/dom.js, req/shell/rendering/outside-text): html`…` writes each value for where it
// stands, refuses a place no escape holds, and reads each template's static parts once; attrs and trusted are the only
// ways past text escaping. Run under Node, no DOM: node web-tests/test_markup.mjs
import assert from "node:assert/strict";
import { html, attrs, trusted, Markup } from "../web/base/dom.js";

const warned = [];
console.warn = (...a) => warned.push(a.join(" "));
const t = (m) => m.text;
const nasty = `"><img src=x onerror=alert(1)>'&`;
const escaped = "&#34;&#62;&#60;img src=x onerror=alert(1)&#62;&#39;&#38;";

// text and quoted values are escaped; numbers written; null, undefined and false write nothing
assert.equal(t(html`<b>${nasty}</b>`), `<b>${escaped}</b>`);
assert.equal(t(html`<i title="${nasty}">x</i>`), `<i title="${escaped}">x</i>`);
assert.equal(t(html`<i title='${"'"}'>x</i>`), "<i title='&#39;'>x</i>");
assert.equal(t(html`${0}|${1.5}|${null}|${undefined}|${false}|${""}`), "0|1.5||||");
assert.equal(t(html`<i data-n="${3}" data-x="${null}" data-b="${true}"></i>`), `<i data-n="3" data-x="" data-b="true"></i>`);
assert.equal(t(html`a < b & c > d`), "a < b & c > d", "the static parts are written as they are");

// Markup nests, arrays of it concatenate, trusted passes its text verbatim
const row = (s) => html`<li>${s}</li>`;
assert.equal(t(html`<ul>${["a", "<b>"].map(row)}</ul>`), "<ul><li>a</li><li>&#60;b&#62;</li></ul>");
assert.equal(t(html`<p>${[["x", html`<br>`], "y"]}</p>`), "<p>x<br>y</p>");
assert.equal(t(html`<p>${trusted("<svg><path d='M0'/></svg>")}</p>`), "<p><svg><path d='M0'/></svg></p>");
assert.throws(() => trusted(html`x`), TypeError, "trusted takes text, not Markup");

// a URL attribute's leading value must be relative or of a safe scheme; else it is blocked, with a warning
for (const ok of ["https://x.org/a?b", "http://x", "blob:https://x/1", "mailto:a@b", "img/a.png", "/a", "?q=1", "#top", "a.png", ""])
  assert.equal(t(html`<a href="${ok}">x</a>`), `<a href="${ok}">x</a>`, ok);
warned.length = 0;
for (const bad of ["javascript:alert(1)", "JavaScript:x", "java\tscript:x", " javascript:x", "data:text/html,<b>", "vbscript:x", "&#106;avascript:x"])
  assert.equal(t(html`<img src="${bad}">`), `<img src="about:invalid#blocked">`, bad);
assert.equal(warned.length, 7, "each blocked URL warns");
assert.equal(t(html`<a href="#${"x:y"}">x</a>`), `<a href="#x:y">x</a>`, "after a static start the value is an ordinary one");
assert.equal(t(html`<use href="#${"<id>"}"></use>`), `<use href="#&#60;id&#62;"></use>`);

// a style value takes a number or plain CSS words, never a URL or an expression
assert.equal(t(html`<i style="flex-grow:${2}; --s: ${"rgb(1, 2, 3)"}"></i>`), `<i style="flex-grow:2; --s: rgb(1, 2, 3)"></i>`);
warned.length = 0;
assert.equal(t(html`<i style="background:${"url(https://x)"}"></i>`), `<i style="background:"></i>`);
assert.equal(t(html`<i style="${"a;b"}"></i>`), `<i style=""></i>`);
assert.equal(warned.length, 2);

// attrs at an attribute position: false and null leave the attribute out, true writes it empty, URLs checked
assert.equal(t(html`<input ${attrs({ type: "checkbox", checked: true, disabled: false, name: nasty, id: null })}>`),
  `<input type="checkbox" checked="" name="${escaped}">`);
assert.equal(t(html`<a ${attrs({ href: "javascript:x" })}>x</a>`), `<a href="about:invalid#blocked">x</a>`);
assert.equal(t(html`<b ${null} class="c" ${false}>x</b>`), `<b  class="c" >x</b>`);
assert.equal(t(html`<b ${attrs({})}>x</b>`), `<b >x</b>`);
assert.equal(t(html`<b checked ${attrs({ a: 1 })}>x</b>`), `<b checked a="1">x</b>`, "after a valueless attribute too");
for (const name of ["onclick", "OnLoad", "srcdoc", "srcset", "a b", "x=y", "", '"'])
  assert.throws(() => attrs({ [name]: "x" }), TypeError, name);

// a value of the wrong kind for its place throws
assert.throws(() => html`<b>${attrs({ a: 1 })}</b>`, TypeError);
assert.throws(() => html`<i title="${html`<b>`}"></i>`, TypeError);
assert.throws(() => html`<i title="${["a"]}"></i>`, TypeError);
assert.throws(() => html`<i title="${{}}"></i>`, TypeError);
assert.throws(() => html`<b ${"class=x"}>x</b>`, TypeError, "a string where attributes go");
assert.throws(() => html`<b ${html`class=x`}>x</b>`, TypeError);

// places no escape holds, and parts that leave a tag open, throw on the template, whatever the values
const refused = [
  () => html`<${"b"}>x</b>`, () => html`<b${"x"}>`, () => html`</${"b"}>`, () => html`<b ${"x"}=y>`,
  () => html`<b data-${"x"}="y">`, () => html`<b class=${"x"}>`, () => html`<b class=a${"x"}>`,
  () => html`<b onclick="${"x"}">`, () => html`<b onclick="f()">x</b>`, () => html`<img ONERROR="x">`,
  () => html`<img srcset="${"a 1x"}">`, () => html`<iframe srcdoc="${"x"}"></iframe>`,
  () => html`<script>${"x"}</script>`, () => html`<style>b{}</style>`, () => html`<textarea>${"x"}</textarea>`,
  () => html`<template><b>x</b></template>`, () => html`<!-- ${"x"} -->`, () => html`<!doctype html>`,
  () => html`<b class="x"${attrs({ a: 1 })}>`, () => html`<b ${attrs({ a: 1 })}x>`, () => html`<b class="${"x"}`,
  () => html`<b`, () => html`<b title="x">x</b><i`,
];
refused.forEach((f, k) => assert.throws(f, TypeError, `refused #${k}`));

// Markup is only what html and trusted make, and turning it into a string any other way throws
assert.throws(() => new Markup(Symbol("markup"), "<b>"), TypeError);
assert.throws(() => `${html`<b>x</b>`}`, TypeError);
assert.throws(() => [html`<b>`, html`</b>`].join(""), TypeError);
assert.throws(() => String(html`x`), TypeError);
assert.ok(!(/** forged */ ({ text: "<b>" }) instanceof Markup));

// each template's static parts are read once: a second call reads only what it writes
let reads = 0;
const parts = ["<b class=\"", "\">", "</b>"];
const strings = Object.freeze(Object.assign([...parts], { raw: Object.freeze([...parts]) }));
const counted = new Proxy(strings, { get(o, k) { if (typeof k === "string" && /^\d+$/.test(k)) reads++; return Reflect.get(o, k); } });
assert.equal(html(counted, "a", "b").text, `<b class="a">b</b>`);
const first = reads;
reads = 0;
assert.equal(html(counted, "c", "<d>").text, `<b class="c">&#60;d&#62;</b>`);
assert.ok(first > parts.length, "the first call reads the parts to compile them");
assert.equal(reads, parts.length, "a later call reads each part once, to write it, and compiles nothing");

console.log("markup: ok");

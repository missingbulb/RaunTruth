// Elements as both pages' scripts make them, and as the shell lends a study (shell.el).
"use strict";
import { esc } from "./text.js";

// el(tag, props, ...kids): a new element with each prop assigned as its property, in order; a hyphenated name (data-*,
// aria-*) is set as an attribute instead, and help is written as data-help, none when empty. Kids are appended in
// order, null, undefined, false and "" left out, so a condition can stand in the list.
/** @typedef {Record<string, unknown>} Props */
/** @typedef {Node | string | null | undefined | false} Kid */
/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Props} [props]
 * @param {...Kid} kids
 * @returns {HTMLElementTagNameMap[K]}
 */
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "help") { if (v) e.dataset.help = /** @type {string} */ (v); }
    else if (k.includes("-")) e.setAttribute(k, /** @type {string} */ (v));
    else /** @type {HTMLElement & Record<string, unknown>} */ (e)[k] = v;
  }
  e.append(...kids.filter(/** @returns {k is Node | string} */ (k) => k != null && k !== false && k !== ""));
  return e;
}

// Markup is HTML the page wrote, a value only html and trusted make; every sink below takes it and nothing else, so text
// from outside the page (a file's name in the study's store, a tag, a study's title) reaches a parser only through html's escaping.
// Its text stands for comparing two renderings and for keying; turning it into a string by any other way throws, so a
// .join("") or a plain template literal fails where it is written rather than leaking escaped or unescaped text.
const MADE = Symbol("markup");
export class Markup {
  #text;
  /** @param {symbol} key @param {string} text */
  constructor(key, text) {
    if (key !== MADE) throw new TypeError("Markup is made by html or trusted");
    this.#text = text;
  }
  get text() { return this.#text; }
  toString() { throw new TypeError("Markup is not a string: put it in html`…` or pass it to a sink"); }
}

// An attribute list for html's attribute position (<b ${attrs({...})}>): a null, undefined or false value leaves its
// attribute out, true writes it empty.
export class Attrs {
  #record;
  /** @param {symbol} key @param {Record<string, unknown>} record */
  constructor(key, record) {
    if (key !== MADE) throw new TypeError("Attrs are made by attrs");
    this.#record = record;
  }
  get record() { return this.#record; }
}

const NAME = /^[A-Za-z_:][\w:.-]*$/;
// the attributes whose value is fetched or followed, and the safe start of such a value: relative, or one of these schemes
const URL_ATTRS = new Set(["href", "xlink:href", "src", "action", "formaction", "poster", "data", "ping", "cite", "background", "manifest"]);
const SAFE_URL = /^(?:(?:https?|blob|mailto):|[^&:/?#]*(?:[/?#]|$))/i;
const BLOCKED_URL = "about:invalid#blocked";
const SAFE_STYLE = /^[\w\s.,%#+()-]*$/, UNSAFE_STYLE = /url\s*\(|expression\s*\(/i;
// the attributes no value from a hole may reach: handlers run their value, srcdoc parses it, srcset holds several URLs
const refusedName = (/** @type {string} */ n) => /^on/i.test(n) || /^(srcdoc|srcset)$/i.test(n);
// elements whose content the parser does not read as markup, where an escape would not hold or a page has no business
const RAW = new Set(["script", "style", "textarea", "template", "xmp", "iframe", "noembed", "noframes", "noscript", "plaintext"]);

/** @param {unknown} v */
const kind = (v) => (v === null ? "null" : Array.isArray(v) ? "an array" : v instanceof Markup ? "Markup" : v instanceof Attrs ? "Attrs" : typeof v);

/** @param {string} where @param {unknown} v */
const wrong = (where, v) => new TypeError(`html: ${kind(v)} cannot stand ${where}`);

/** @type {(v: unknown) => string} */
function textOf(v) {
  if (v === null || v === undefined || v === false) return "";
  if (typeof v === "string") return esc(v);
  if (typeof v === "number") return String(v);
  if (v instanceof Markup) return v.text;
  if (Array.isArray(v)) { let out = ""; for (const x of v) out += textOf(x); return out; }
  if (v instanceof Attrs) throw wrong("in text", v);
  return esc(String(v));
}

/** @type {(v: unknown) => string} */
function valueOf(v) {
  if (v === null || v === undefined || v === false) return "";
  if (typeof v === "string") return esc(v);
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  throw wrong("in an attribute's value", v);
}

/** @type {(v: unknown) => string} */
function urlOf(v) {
  const s = valueOf(v);
  if (SAFE_URL.test(String(v ?? ""))) return s;
  console.warn("html: a URL that is neither relative nor http(s), blob or mailto was left out:", String(v).slice(0, 80));
  return BLOCKED_URL;
}

/** @type {(v: unknown) => string} */
function styleOf(v) {
  if (typeof v === "number") return String(v);
  const s = valueOf(v);
  if (v == null || v === false || (typeof v === "string" && SAFE_STYLE.test(v) && !UNSAFE_STYLE.test(v))) return s;
  console.warn("html: a style value with characters a style needs no hole for was left out:", String(v).slice(0, 80));
  return "";
}

/** @type {(name: string, v: unknown) => string} */
function namedValueOf(name, v) {
  const n = name.toLowerCase();
  return URL_ATTRS.has(n) ? urlOf(v) : n === "style" ? styleOf(v) : valueOf(v);
}

/** @type {(v: unknown) => string} */
function attrsOf(v) {
  if (v === null || v === undefined || v === false || v === "") return "";
  if (!(v instanceof Attrs)) throw wrong("where attributes go", v);
  let out = "";
  for (const [name, x] of Object.entries(v.record)) {
    if (x === null || x === undefined || x === false) continue;
    out += x === true ? ` ${name}=""` : ` ${name}="${namedValueOf(name, x)}"`;
  }
  return out.slice(1);
}

/**
 * attrs(record): attributes for html's attribute position, each name checked now.
 * @param {Record<string, unknown>} record
 */
export function attrs(record) {
  for (const name of Object.keys(record)) if (!NAME.test(name) || refusedName(name)) throw new TypeError(`attrs: no attribute named ${JSON.stringify(name)}`);
  return new Attrs(MADE, record);
}

/** @typedef {(v: unknown) => string} Put */
/** @type {WeakMap<TemplateStringsArray, Put[]>} */
const compiled = new WeakMap();

// Reads a template's static parts as the HTML tokenizer would, once per template, and gives each hole the writer its
// place calls for; a hole where no escape would hold, or a part that leaves a tag open, throws.
/** @param {TemplateStringsArray} strings @returns {Put[]} */
function compile(strings) {
  /** @type {Put[]} */
  const puts = [];
  let state = "text", tag = "", name = "", valued = false, quote = "";
  const fail = (/** @type {string} */ why) => { throw new TypeError(`html: ${why}, in \`${strings.raw.join("${…}")}\``); };
  const named = () => {
    if (refusedName(name)) fail(`no ${name} attribute`);
  };
  for (let s = 0; s < strings.length; s++) {
    const part = strings[s];
    if (part === undefined) fail("a template with an invalid escape");
    for (let i = 0; i < part.length; i++) {
      const c = part[i];
      switch (state) {
        case "text":
          if (c !== "<") break;
          if (part.startsWith("<!", i)) fail("no comment or declaration");
          if (part[i + 1] === "/") { state = "close"; i++; }
          else if (/[A-Za-z]/.test(part[i + 1] ?? "")) { state = "tag"; tag = ""; }
          break;
        case "tag":
          if (/[\s/>]/.test(c)) {
            if (RAW.has(tag.toLowerCase())) fail(`no <${tag}>`);
            state = c === ">" ? "text" : "before";
          } else tag += c;
          break;
        case "close":
          if (c === ">") state = "text";
          break;
        case "before":
          if (c === ">") state = "text";
          else if (!/[\s/]/.test(c)) { state = "name"; name = c; }
          break;
        case "name":
          if (/[\s/>=]/.test(c)) {
            named();
            state = c === "=" ? "value" : c === ">" ? "text" : c === "/" ? "before" : "after";
          } else name += c;
          break;
        case "after":
          if (c === "=") state = "value";
          else if (c === ">") state = "text";
          else if (!/[\s/]/.test(c)) { state = "name"; name = c; }
          else if (c === "/") state = "before";
          break;
        case "value":
          if (c === '"' || c === "'") { state = "quoted"; quote = c; valued = false; }
          else if (c === ">") state = "text";
          else if (!/\s/.test(c)) state = "unquoted";
          break;
        case "quoted":
          if (c === quote) state = "before";
          else valued = true;
          break;
        case "unquoted":
          if (/\s/.test(c)) state = "before";
          else if (c === ">") state = "text";
          break;
      }
    }
    if (s === strings.length - 1) {
      if (state !== "text") fail("a template that ends inside a tag");
      break;
    }
    const next = strings[s + 1] ?? "";
    if (state === "text" && part.endsWith("<")) fail("a hole in a tag's name");
    if (state === "text") puts.push(textOf);
    else if (state === "quoted") {
      const n = name.toLowerCase(), at = name;
      if (URL_ATTRS.has(n)) puts.push(valued ? valueOf : urlOf);
      else if (n === "style") puts.push(styleOf);
      else puts.push((v) => namedValueOf(at, v));
      valued = true;
    } else if ((state === "before" || state === "after") && /\s$/.test(part) && /^[\s/>]/.test(next)) {
      puts.push(attrsOf);
      state = "before";
    } else fail(`a hole ${({ tag: "in a tag's name", close: "in a closing tag", name: "in an attribute's name", value: "as an unquoted value", unquoted: "in an unquoted value" })[state] ?? "where attributes go without a space before and after it"}`);
  }
  return puts;
}

/**
 * html`…`: markup with each value written for where it stands - text and quoted attribute values escaped, a URL
 * attribute's leading value checked for its scheme, an attrs() list at an attribute position, Markup and arrays of it
 * in text as they are.
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {Markup}
 */
export function html(strings, ...values) {
  let puts = compiled.get(strings);
  if (!puts) { puts = compile(strings); compiled.set(strings, puts); }
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += puts[i](values[i]) + strings[i + 1];
  return new Markup(MADE, out);
}

/**
 * trusted(text): markup the page itself holds (its own icons, its own deploy's files) written as it is; every call
 * is on the ledger the trusted-markup check reads.
 * @param {string} text
 */
export function trusted(text) {
  if (typeof text !== "string") throw new TypeError("trusted takes the markup's text");
  return new Markup(MADE, text);
}

/** @param {unknown} m @returns {string} */
function textOfMarkup(m) {
  if (!(m instanceof Markup)) throw new TypeError(`expected Markup from html\`…\`, got ${kind(m)}`);
  return m.text;
}

/**
 * setHTML(el, markup): the element's children made from the markup.
 * @param {Element} el
 * @param {Markup} markup
 */
export function setHTML(el, markup) {
  el.innerHTML = textOfMarkup(markup);
}

/** @param {string | undefined} within @returns {Element} */
const holder = (within) => (within === "svg" ? document.createElementNS("http://www.w3.org/2000/svg", "svg") : document.createElement(within ?? "template"));

/**
 * fragment(markup, within): the markup's nodes, parsed as the content of a <within> element (a template when none is
 * named; "svg" for SVG pieces, "tbody" for rows).
 * @param {Markup} markup
 * @param {string} [within]
 * @returns {DocumentFragment}
 */
export function fragment(markup, within) {
  const h = holder(within);
  h.innerHTML = textOfMarkup(markup);
  if (h instanceof HTMLTemplateElement) return h.content;
  const f = document.createDocumentFragment();
  f.append(...h.childNodes);
  return f;
}

/** @type {Map<string, Element>} */
const holders = new Map();
/**
 * nodeOf(markup, within): the markup's first node, parsed as fragment parses it.
 * @param {Markup} markup
 * @param {string} [within]
 * @returns {ChildNode}
 */
export function nodeOf(markup, within = "template") {
  let h = holders.get(within);
  if (!h) holders.set(within, (h = holder(within)));
  h.innerHTML = textOfMarkup(markup);
  const from = h instanceof HTMLTemplateElement ? h.content : h;
  const first = /** @type {ChildNode} */ (from.firstChild);
  first.remove();
  h.innerHTML = "";
  return first;
}

/**
 * parseDocument(markup, type): a whole document parsed from the markup, scripts inert.
 * @param {Markup} markup
 * @param {DOMParserSupportedType} [type]
 */
export function parseDocument(markup, type = "text/html") {
  return new DOMParser().parseFromString(textOfMarkup(markup), type);
}

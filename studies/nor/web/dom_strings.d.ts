// The DOM turns what the page sets a property or an attribute to into a string: a number reads as its digits, a boolean
// as its word. The page's code leans on that where it sets a count, a place or a flag.

export type Stringifying<K extends string> = { [P in K]: string | number | boolean | null | undefined };

export interface SetsAnyAttribute {
  setAttribute(name: string, value: string | number | boolean): void;
}

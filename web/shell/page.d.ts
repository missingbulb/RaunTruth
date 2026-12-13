// What the shell is handed of the page it runs on.

// The page's lookup of an element by a CSS selector: the elements the shell asks for are ones the page's HTML holds.
export type Query = (selector: string) => HTMLElement;

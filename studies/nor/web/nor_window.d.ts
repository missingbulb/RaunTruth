// What the NoR Finder's page leaves on the window: the hooks its page tests drive it by from outside (nor.js, cards.js).
declare global {
  interface Window {
    nor?: { [hook: string]: unknown };
  }
}

export {};

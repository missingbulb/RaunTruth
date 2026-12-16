// What the vascular study's page leaves on the window: the hooks its page tests drive it by from outside.
declare global {
  interface Window {
    vascular?: { readonly [hook: string]: unknown };
  }
}

export {};

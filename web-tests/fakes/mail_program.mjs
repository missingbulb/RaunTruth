// The system's mail program, as the page hands it an email through a mailto: link: each email the page opens is kept,
// its address, subject and body, and no mail program opens, so a test reads what the page meant to send through the
// world (mailed(page)). A link followed by its click() or by a person's click on it alike.
//   window.mailed              [{ to, subject, body }], oldest first
export const MAIL_PROGRAM = () => {
  if (window.mailed) return;
  const mailed = [];
  Object.defineProperty(window, "mailed", { value: mailed });
  const kept = (href) => {
    const u = new URL(href);
    mailed.push({ to: decodeURIComponent(u.pathname), subject: u.searchParams.get("subject"), body: u.searchParams.get("body") });
  };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.protocol === "mailto:") kept(this.href); else click.call(this); };
  addEventListener("click", (e) => {
    const a = e.target instanceof Element && e.target.closest("a[href]");
    if (!a || a.protocol !== "mailto:" || e.defaultPrevented) return;
    e.preventDefault();
    kept(a.href);
  });
};

export const fakeMailProgram = (ctx) => ctx.addInitScript(MAIL_PROGRAM);

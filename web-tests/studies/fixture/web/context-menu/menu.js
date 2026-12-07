// The fixture study's right-click menu (req/shell/image/menu): on the image, the point clicked, said in the status line, an
// item that never applies there, greyed with why, and the point itself as a note.
export function mount(shell) {
  return {
    menuAt(e) {
      const [x, y] = shell.viewer.toImage(e), { W, H } = shell.state;
      if (x < 0 || y < 0 || x > W || y > H) return [];
      return [{ label: "Note this point", run: () => shell.status(`Noted ${Math.round(x)}, ${Math.round(y)}`) },
        { label: "Forget this point", why: "Nothing is noted here yet" }, { note: `${Math.round(x)}, ${Math.round(y)}` }];
    },
  };
}

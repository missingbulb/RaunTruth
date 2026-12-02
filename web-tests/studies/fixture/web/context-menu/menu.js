// The fixture study's right-click menu (req/shell/image/menu): on the image, one item, the point clicked, said in the
// status line.
export function mount(shell) {
  return {
    menuAt(e) {
      const [x, y] = shell.viewer.toImage(e), { W, H } = shell.state;
      if (x < 0 || y < 0 || x > W || y > H) return [];
      return [{ label: "Note this point", run: () => shell.status(`Noted ${Math.round(x)}, ${Math.round(y)}`) }];
    },
  };
}

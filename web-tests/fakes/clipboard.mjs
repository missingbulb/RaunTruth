// The system clipboard, as the page writes to it: every text the page copies is kept in the page as it is written, and
// the write itself goes on to the browser's clipboard, which grants or refuses it as it does (a device that
// allowsClipboard() is granted it, world.mjs). A test reads what was copied through the world (copied(page)), never
// the system's clipboard, which tests running side by side would share.
//   window.clipboardCopies     each text a write the browser took carried, oldest first
export const CLIPBOARD = () => {
  const board = navigator.clipboard;
  if (!board || window.clipboardCopies) return;
  const copies = [];
  Object.defineProperty(window, "clipboardCopies", { value: copies });
  const writeText = board.writeText.bind(board), write = board.write?.bind(board);
  board.writeText = async (text) => { await writeText(text); copies.push(String(text)); };
  if (write) board.write = async (items) => {
    await write(items);
    for (const item of items) if (item.types.includes("text/plain")) copies.push(await (await item.getType("text/plain")).text());
  };
};

export const fakeClipboard = (ctx) => ctx.addInitScript(CLIPBOARD);

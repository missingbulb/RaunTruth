// The vascular study's right-click menu in its 3D view (req/vascular/truth/menu), the shell's menu (req/shell/image/menu):
// on a vessel or a point, the same options in one order (menu3d.js), the vessel lit while the menu is open; on the image
// in an area of the tasks, Draw a missed vessel there (the model edit layer's).
import * as MV from "../model-view-layer/model_view.js";
import { menuItems } from "./menu3d.js";

export function mount(shell, v) {
  const V = shell.viewer.three;
  // an item chosen: the menu's vessel no longer lit, then what it does, drawn
  const acting = (it) => (it.run ? { ...it, run: () => { MV.closeMenu(); it.run(); V.redraw(); } } : it);
  return {
    menuAt(e) {
      const at = MV.menuAt(e);
      if (!at) return [];
      if (!at.h) return v.edit.offerDrawing(e);
      const items = menuItems(at.h, { ...MV.menuKit(), splitAt: v.edit.splitAt }).map(acting);
      if (items.length) MV.menuShown(at.h);
      return items;
    },
  };
}

// Google's picker (apis.google.com's script and the window it opens), as the page tests' fake of it: the person selects
// every file it shows, which gives the signed-in user's page the per-file permission over them in the Drive fake, as
// Google does; or closes it, picking none.
//   googlePicker(ctx).closes()   the showings after it are closed unpicked; picks(), as at first, every file shown is picked
//   googlePicker(ctx).shown      what each showing offered: [{ids, appId, key, email}]
//   googlePicker(ctx).loads      how many times the page loaded its script
import { holder } from "./google_sign_in.mjs";
import { googleDrive } from "./google_drive.mjs";

const SCRIPT_URL = "https://apis.google.com/js/api.js";
const SCRIPT = `(() => {
  window.gapi = { load(name, o) { queueMicrotask(() => (o.callback || o)()); } };
  const g = (window.google ||= {});
  g.picker = {
    ViewId: { DOCS: "all" }, Feature: { MULTISELECT_ENABLED: "multiselectEnabled" },
    Action: { PICKED: "picked", CANCEL: "cancel", LOADED: "loaded" },
    DocsView: class { constructor() { this.ids = []; } setFileIds(s) { this.ids = String(s).split(",").filter(Boolean); return this; } },
    PickerBuilder: class {
      addView(v) { this.view = v; return this; } enableFeature() { return this; } setOAuthToken(t) { this.token = t; return this; }
      setDeveloperKey(k) { this.key = k; return this; } setAppId(a) { this.appId = a; return this; } setCallback(c) { this.cb = c; return this; }
      build() {
        const b = this;
        return { setVisible(on) {
          if (!on) return;
          b.cb({ action: "loaded" });
          window.__fakePicker({ token: b.token, ids: b.view.ids, appId: b.appId, key: b.key })
            .then((ids) => b.cb(ids.length ? { action: "picked", docs: ids.map((id) => ({ id })) } : { action: "cancel" }));
        } };
      }
    },
  };
})();`;

const fakes = new WeakMap();
export const googlePicker = (ctx) => fakes.get(ctx);

export async function fakeGooglePicker(ctx, world, outside) {
  let closing = false;
  const picker = { shown: [], loads: 0, closes() { closing = true; return picker; }, picks() { closing = false; return picker; } };
  fakes.set(ctx, picker);
  await ctx.exposeBinding("__fakePicker", (_, { token, ids, appId, key }) => {
    const who = holder(ctx, token);
    picker.shown.push({ ids, appId, key, email: who?.email ?? null });
    if (closing || !who) return [];
    const drive = googleDrive(ctx), mine = drive.granted.get(who.email) ?? new Set();
    for (const id of ids) mine.add(id);
    drive.granted.set(who.email, mine);
    return ids;
  });
  outside.route(SCRIPT_URL, (route) => (picker.loads++, route.fulfill({ status: 200, contentType: "text/javascript", body: SCRIPT })));
}

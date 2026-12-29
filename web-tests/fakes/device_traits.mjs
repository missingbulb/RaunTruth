// What the browser says of the device it runs on, as the page reads it: its memory (navigator.deviceMemory) and whether
// it is online (navigator.onLine). Each reads as the browser's own until a device says otherwise (world.mjs: a device
// withMemory(gb) or seemingOffline(), and seemsOnline(page, on) mid-visit), through window.deviceTraits, set before the
// page's scripts run. Seeming offline is the reading alone: the network stays as it is (goesOffline cuts it).
export const DEVICE_TRAITS = () => {
  const proto = Navigator.prototype;
  const memory = Object.getOwnPropertyDescriptor(proto, "deviceMemory"), online = Object.getOwnPropertyDescriptor(proto, "onLine");
  const said = (key) => window.deviceTraits && key in window.deviceTraits;
  Object.defineProperty(proto, "deviceMemory", { configurable: true, get() { return said("memory") ? window.deviceTraits.memory : memory?.get.call(this); } });
  Object.defineProperty(proto, "onLine", { configurable: true, get() { return said("online") ? window.deviceTraits.online : online.get.call(this); } });
};

export const fakeDeviceTraits = (ctx) => ctx.addInitScript(DEVICE_TRAITS);

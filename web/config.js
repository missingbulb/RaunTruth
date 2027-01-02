// Settings that belong to where the site is deployed, not to its code. The deploy overwrites this
// file (dev/tools/build/build.py) from the repository variables GOOGLE_API_KEY, which lets "Load from Google
// Drive" read files and folders shared by link (empty, the option is off), and
// GOOGLE_CLIENT_ID, the Google client that signs users in (empty, there is no sign-in), and
// DROPBOX_APP_KEY, the Dropbox app a person connects to (empty, Dropbox is off), and
// MICROSOFT_CLIENT_ID, the Microsoft app a person signs in to (empty, Microsoft is off). None of them is a secret.
window.RAUNTRUTH_CONFIG = {
  google: { apiKey: "", clientId: "" },
  dropbox: { appKey: "" },
  microsoft: { clientId: "" },
};

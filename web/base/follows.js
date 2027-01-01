// The browser keys whose settings follow a signed-in user to every device (req/shell/account/sign-in). The account keeps them in one
// file it replaces whole, so each page that signs in hands it all of them, whether or not it uses each. Their names predate studies,
// and a user's saved state lives in them.
"use strict";

export const THEME = "rauntruth-theme"; // "dark" | "light"; absent = follow the system
export const TIPS = "rauntruth-tips-closed"; // [tip id]: the tips the user closed, never shown again
export const TIPS_OFF = "rauntruth-tips-off"; // true: the user turned the empty viewer's tips off
export const SEEN_VERSION = "rauntruth-seen-version"; // the site version the user last saw, to tell them what changed since
export const MEMORY_TIP = "rauntruth-memory-tip-off"; // true: the user asked never to see the low-memory popup again
export const UPDATE_BUBBLE = "rauntruth-update-bubble-off"; // true: the user asked never to see the bubble after an update again
export const MOTION = "rauntruth-motion"; // false: the user turned the page's animations off
export const RESOURCES = "rauntruth-resources"; // the status bar's disk, memory, network and CPU: "auto" | "open"; anything else = "auto"
export const KEYS_LOOK = "rauntruth-keys-look"; // the keys over the image: "keyboard" | "laptop"; anything else = "keyboard"
export const KEYS_SIZE = "rauntruth-keys-size"; // their size, in percent
export const KEYS_CLEAR = "rauntruth-keys-clear"; // how see-through they are, in percent
// the last remote link pasted in the Image Viewer's own browser
export const REMOTE_LINK = "rauntruth-drive-link";
// [{id, name, path, study, at}], newest first: images opened from the remote store, path their folders under the link, study the one it was opened in, at when it was last opened (ms; absent for one kept before that was)
export const RECENT = "rauntruth-drive-recent";
// the person's own list of studies, as study_list.js keeps it: the copies of it merge, where of any other key the newest is used
export const STUDIES = "rauntruth-studies";

export const FOLLOWS = [THEME, TIPS, TIPS_OFF, SEEN_VERSION, MEMORY_TIP, UPDATE_BUBBLE, REMOTE_LINK, RECENT, STUDIES, MOTION, RESOURCES, KEYS_LOOK, KEYS_SIZE, KEYS_CLEAR];
// those of them that go with one account alone, never to another it is joined to: they name what is in its storage
export const APART = [REMOTE_LINK, RECENT];
// those the page writes by itself, which nobody chose
export const QUIET = [TIPS, SEEN_VERSION, REMOTE_LINK, RECENT, STUDIES];

// The systems the page reaches beyond its own code, each faked once, for every page test's browser context
// (harness.mjs), on the context's outside server (outside_server.mjs): the CDN, Google's sign-in, Drive and picker, Dropbox, Microsoft, the
// deploy's variables, the studies the site publishes, GitHub's new-issue page, the repo's public files, the browser's own file pickers, the clipboard, the mail program, new tabs, the tab's visibility and the site's service worker, the device's traits, the log's storage, the browser's randomness, and the real world's clock, as
// the page's quiet spells, its cadences and its motions read it. In this order: a fake set later answers first, so the
// sign-in's app folder is asked before the rest of Drive. A new one is the owner's call (nor-finder's
// fakes-for-outside-systems).
import { fakeCdn } from "./cdn.mjs";
import { fakeGoogleDrive } from "./google_drive.mjs";
import { fakeGoogleSignIn } from "./google_sign_in.mjs";
import { fakeGooglePicker } from "./google_picker.mjs";
import { fakeDropbox } from "./dropbox.mjs";
import { fakeMicrosoft } from "./microsoft.mjs";
import { fakeSiteSettings } from "./site_settings.mjs";
import { fakeStudies } from "./studies.mjs";
import { fakeGithubIssues } from "./github_issues.mjs";
import { fakeGithubRepo } from "./github_repo.mjs";
import { fakeFilePicker } from "./file_picker.mjs";
import { fakeRealWorldClock } from "./real_world_clock.mjs";
import { fakeMotionPace } from "./motion_pace.mjs";
import { fakeLogStorage } from "./log_storage.mjs";
import { fakeFixedChance } from "./fixed_chance.mjs";
import { fakeClipboard } from "./clipboard.mjs";
import { fakeMailProgram } from "./mail_program.mjs";
import { fakeNewTabs } from "./new_tabs.mjs";
import { fakeDeviceTraits } from "./device_traits.mjs";
import { fakeTabAndWorker } from "./tab_and_worker.mjs";

export const FAKES = [fakeCdn, fakeGoogleDrive, fakeGoogleSignIn, fakeGooglePicker, fakeDropbox, fakeMicrosoft, fakeSiteSettings, fakeStudies, fakeGithubIssues, fakeGithubRepo, fakeFilePicker, fakeClipboard, fakeMailProgram, fakeNewTabs, fakeTabAndWorker, fakeDeviceTraits, fakeLogStorage, fakeFixedChance, fakeRealWorldClock, fakeMotionPace];

# The page's requirements

What a person using the page sees and can do whichever study it runs: the shell (`web/`), Study Setup, then the repo's
checks. Each line is a requirement; its detail and its test fold under it. What one study's page does is that
study's own spec, `studies/<id>/requirements.md` (`req/checks/spec-layout`).

Each requirement is named by a tag, a path under its section's tag (`req/shell/offline/default`), and
cited by that tag wherever code, tests or docs point at it. Each section is sorted by tag, segment by
segment: a new requirement goes where its tag sorts, never at the end, and a related one shares its
branch. `web-tests/test_requirement_tags.py` holds every spec to this and fails a citation of a tag no
spec has.

A sentence opening **Tentative** is a call Claude made where the owner has not decided: it says what the page
does there, and stays open until the owner approves or changes it. One opening **Undecided** names a case
nobody has decided: what the page does there is not a requirement yet.

## `req/shell` The shell, whichever study it runs

- `req/shell/account/consent-guide` Before the page opens a Google window that will ask the user something, a guide shows its screens, framing what to click, and stays until Google answers.
  <details>

  Changed by the owner on 2026-12-31: "too much wordings". The sign-in's guide is three pictures of Google's screens as
  they show for this site, drawn and no longer other apps' screenshots: the unverified-app warning, its Advanced
  framed; the same opened, its Go to rauntruth.com (unsafe) framed; and the permissions, the boxes ticked and Continue
  framed. The dialog shows at a glance that it only plays what comes next (the owner, the same day: "The look of this
  popup should indicate it"): it is titled "Google will ask you this next", and the pictures are Google's own
  windows, one over the other down a diagonal, on a dark stage, and each comes forward in its turn while a pointer clicks there what the person will, over and over. With
  animations off they stand still, one below the other on a narrow window. Beside each rauntruth.com, which stays
  readable, a magnifying glass shows it large, lines leading to it from the words. There are no numbers and no words
  beside the pictures, whose descriptions tell a screen reader what to click. "Why do I need to do this?" at the foot
  answers in its hover help, on a press too: that there is no signing in without it, that it goes once Google has
  reviewed the site, what the boxes are for, and that Log & usage lists what the site does in Drive.
  The picker's guide stays one step in words.
  Tests: `web-tests/test_welcome_page.py`, `web-tests/test_account_page.py`.

  Set by the owner on 2026-12-30: the button opening Google's window carries Google's logo, in the sign-in's guide and
  in the picker's, for a feeling of safety. Test: `web-tests/test_account_page.py`.

  Set by the owner on 2026-11-17, since while the site is unverified Google hides the way in. Signing in when no
  one is signed in on this device (the welcome popup's Sign in with Google, the avatar menu's) first opens the
  guide: numbered steps, each with a screenshot of Google's screen and what to click framed. Signing in: choose the
  account; on Google's unverified-app screen, Advanced, then Go to rauntruth.com (unsafe); tick every box (both
  Drive ones among them, the per-file one shown) and Continue. The guide's
  Open Google's window asks Google in that click; the guide stays, saying it waits for Google, until Google
  answers, then closes; its Cancel asks Google nothing. A renewal Google answers by itself shows no guide. The
  screenshots are of other apps' screens on Google, published on help pages (owner, 2026-11-17, the source under
  each), and served from the site. Changed by the owner on 2026-11-20: sign-in asks for the per-file permission
  too, so no separate approval, Google's picker or guide for it is left (`req/shell/data/drive-access`). Test:
  `web-tests/test_welcome_page.py`.
  </details>

- `req/shell/account/flicker` After Google's window renews a sign-in, the status bar offers "Why the flicker?" for three seconds, which opens a short explanation with a box to stop offering it.
  <details>

  Set by the owner on 2026-12-15. Each time Google's window renews the sign-in of the user already signed in and
  gives a token (`req/shell/drive/renewal`), a "Why the flicker?" button slides open in the status bar between
  the report icon and the version, as the disk, memory, network and CPU unfold (`req/shell/status-bar/resources`),
  and slides shut three seconds later, or as soon as it is clicked; while it is open the icons to its left move over
  to make room (the owner's call, over `req/shell/status-bar`'s anchoring). Clicking it opens "Why the flicker?": that
  the site has no server, so the user's Drive is reached only from their own browser; that without one Google gives
  only a key lasting an hour; and that a new key comes only from Google's own window opened in a click, so it flashes
  open and closes by itself. Its "Don't show this again" box, ticked when the dialog closes, keeps the
  button from coming back, kept among the tips the user closed (`req/shell/account/sign-in`'s settings that follow
  the user), so clearing those brings it back. Test: `web-tests/test_drive_renewal_page.py`.

  Since 2026-12-31 each company's sign-in gives its own reasons: Dropbox's key lasts four hours. Microsoft's is renewed
  with no window for a day (`req/shell/onedrive/sign-in`), so nothing flickers there.
  </details>

- `req/shell/account/settings` The avatar's menu opens Settings: every setting that follows the user, to change and save.
  <details>

  Since 2026-12-30 a row that unfolds carries an arrow and unfolds where it stands, nothing sliding under the pointer;
  one remembering nothing has no arrow and does not open. Test: `web-tests/test_account_page.py`.

  Changed by the owner on 2026-12-30. An image listed in Settings is named by its study and its name, never by its
  Drive folder.

  Changed by the owner on 2026-12-19, the dialog groups what it holds by what a person comes to it for, each group under
  its heading: Looks (the theme, auto-hiding the status bar's resources, the empty viewer's tips); Keys on the image,
  added on 2026-12-30 (`req/shell/image/keys-look`); A slow computer (Animations, Unload Python
  after each run); Little disk space (Auto-save images, on this device, and Manage storage…, which opens the Storage tab
  in the dialog's place); Privacy (two folds: Remembered from your work, the last Google Drive link and the recent
  images, Clear clearing every tick; and Kept on this device only, as before, its Clear all forgetting at once); and
  Tips you missed (one fold, Popups and tips you dismissed: each tip by its words, the low-memory popup, the popup after
  updates, the answer to the opening question, the answer to installing the site as an app, and the version whose news
  was last shown, Show all again clearing every tick). A fold is folded shut, a line with its name, how many it holds
  and one action, opening onto a tick for each, cleared to forget it on Save; one with nothing in it says None and
  offers no action. No setting is a text box. Show thumbnails is gone: the Google Drive dialog always shows them, and
  what a device or a user's settings file kept of it is forgotten.
  Test: `web-tests/test_account_page.py`.

  Set by the owner on 2026-11-26, after the walk: Clear all, under what is kept on this device only, forgets those at
  once, with no Save, the dialog staying open, and the status line says "Cleared what this device alone kept."; a single
  tick cleared is still forgotten on Save. Edit History's window is no longer among the settings: it is the visit's
  (`req/shell/ground-truth/tasks`).

  Set by the owner on 2026-10-31. Settings… in the avatar's menu opens a dialog listing each setting
  that follows the user (`req/shell/account/sign-in`), whether or not they are signed in, each with a control to change it:
  the theme (follow the system, dark or light); Show thumbnails in the Drive
  dialog; whether the low-memory popup shows; the last Google Drive link, and the last one in each
  study; the tips closed, each with a tick to clear to see it again; the recent images from Google
  Drive, each with a tick to clear to drop it; Animations; and the version seen last. Set by the owner on 2026-11-07,
  it also holds Auto-save images from Google Drive (`req/shell/drive/kept-images`), which stays with the device and is
  saved there. A line says where they are
  kept: in the user's Google Drive when signed in, else on this device only. Below them, set by the
  owner on 2026-11-02, **Kept on this device only**: every other setting the page keeps here, the
  shell's and the study on show's, each with its size and a tick to clear to forget it, and a link
  that clears them all, since the Storage tab no longer lists them (`req/shell/storage/manage`). Save writes what changed,
  the theme at once, and when signed in saves the user's settings file; Cancel changes nothing. Set by the owner on
  2026-12-31, the header's switch between dark and light goes back to following the system when it lands on what the
  system uses anyway. Test:
  `web-tests/test_account_page.py`.
  </details>

- `req/shell/account/settings-apart` The user's settings go with their sign-in and never with a study's store: whatever store a study uses, they are read and written in the same place.
  <details>

  Set by the owner on 2026-12-30, before a second store. Google's settings file and a study's files are both
  reached through
  Google's Drive API, but the settings are in the hidden folder Google keeps for the site, under a permission of its
  own (`drive.appdata`). Each company's settings file has one module of its own (`web/shell/google_settings.js`,
  `web/shell/dropbox_settings.js`, `web/shell/microsoft_settings.js`)
  that finds, makes, reads and replaces that one file and can do
  nothing else: it is given no study, folder or store, so a study kept elsewhere cannot carry the settings with it. The
  sign-in (`web/shell/account.js`) names no store either; what a store needs of the token comes from the
  store. A study's store that answers nothing keeps no setting from being saved, and saving a study's files
  writes no setting. Test: `web-tests/test_settings_apart_page.py`. Checks: `settings-reach-no-store`, `sign-in-names-no-store`,
  `storage-vocabulary-in-its-home`.
  </details>
- `req/shell/account/settings-carried` One person's settings follow them between their accounts, of any company.
  <details>

  Set by the owner on 2026-12-31. With no server, the computer is where a person's accounts meet. Signing in with an
  account this computer has never seen, where somebody else's settings are kept, asks whether any of them are this
  person's too: each kept person by their accounts, this computer's own settings used while signed out, or none,
  which is chosen until they say otherwise. Emails are never compared: one person has different ones at two companies.
  Several accounts of one company are joined the same way.

  Each account keeps what it changed itself, and joined accounts read the newest change of each setting among them;
  the recent images and the last link stay each account's own. The settings file in each account's own storage names
  the accounts joined to it and holds what each changed, so another computer that meets the file carries on with no
  question. A wrong answer is therefore undone at any time, on any computer: Settings lists the accounts joined, and
  clearing one gives each account back what it changed itself, there and wherever the mistake had spread. Settings
  also joins an account later, and one cleared stays listed there, to be put back. The question left
  unanswered (the tab closed) changes nothing, and is asked again.
  Signing out shows this computer's own settings again.

  Not supported, each approved by the owner on 2026-12-31 and a test of how it behaves: accounts met only on
  different computers; a computer whose clock
  is wrong; a mistake undone where the other person never signs in again. Test: `web-tests/test_settings_carried.py`,
  `web-tests/test_settings_question.py`.
  </details>

- `req/shell/account/sign-in` Signing in with Google keeps the user's settings in their own Google Drive; not signing in changes nothing.
  <details>

  Set by the owner on 2026-10-31. The site has no server of its own for this: Google signs the user
  in, in Google's own window, and the page reads and writes their settings in their own Google Drive,
  in the app's hidden folder (`drive.appdata`), as one small file it reads whole and replaces whole.
  When the site has a Google client (the repository variable `GOOGLE_CLIENT_ID`, written into
  `config.js` by the build), the avatar's menu offers Sign In, whose dialog offers Sign in with Google, which
  asks Google for the
  user's name, email and picture, for the app's own folder in their Drive, and, set by the owner on
  2026-11-06, to read their Drive (`req/shell/drive/credentials`), and, set by the owner on 2026-11-20, Google's
  per-file permission (`drive.file`, `req/shell/data/drive-access`); it changes nothing in their Drive but its own
  folder and the site's files in a study's folders. A token from before, lacking `drive.file`, is renewed on the
  next click on a Drive control, Google then asking for it.
  Signed in, the avatar is the user's picture, the menu names them and offers Switch Account and Sign out. These
  settings follow the user: dark or light, the tips closed, the version last seen, the low-memory
  popup turned off, the last Drive link (in each study too),
  the images opened from Drive lately, whether animations are on (`req/shell/resources-dialog/animations`) and how the status bar shows its resources (`req/shell/status-bar/resources`). These stay with the device: the left bar's width,
  Auto-save images, and everything kept for images. Google's token lasts about an hour and is kept on
  this device for that hour. A new one can be asked for only in the user's own click or key press, so
  once it has run out the page asks only in one that needs Google: a change to a setting that follows
  the user, opening Drive's button or the image selector, or any click that reads Drive (`req/shell/drive/renewal`). Google's window then opens and closes by itself while
  Google still remembers the consent; any other click opens nothing. Whenever
  the page has a token it syncs: the file's settings replace this device's, the theme at once, except
  each one this device changed since it last synced, which is kept and saved over the file's, and each one the page
  wrote by itself, not the user (the version last seen, the images opened from Drive lately, a tip closed by using what
  it teaches), which is kept and saved only with the next save (set by the owner on 2026-12-19; test:
  `web-tests/test_settings_noted_page.py`); with no
  file yet, this device's start it; a file deleted in Drive while the page knew it (the app's hidden data cleared) is
  looked up again, or made, by the next sync or save, with no warning. While it has a token,
  each change the user makes to a setting that follows them saves the whole file. Sign out forgets the token
  on this device and shows this computer's own settings again (`req/shell/account/settings-carried`). A
  visitor who never signs in is asked
  once on opening the page (`req/shell/account/welcome`) and loads no script or account detail from Google for it; the one
  thing the page reads from Google signed out is the study's link-shared study file, by the site's key, for the study's stage
  (`req/shell/study/stage`; approved by the owner on 2026-11-22). Set by the owner on 2026-11-22: two tabs signed in at
  once, each changing settings, are not a requirement, and no test covers them; a change made in one may be lost to the
  other's sync. Test: `web-tests/test_account_page.py`, `web-tests/test_settings_sync_page.py`,
  `web-tests/test_site_config.py`.

  Set by the owner on 2026-12-31: the menu has one line, **Sign In** for nobody signed in and **Switch Account** for
  someone who is, and the company is chosen in the dialog it opens, which says who is signed in. Switched, the new
  account takes the old one's place with no signing out between, and a window that gives none leaves the old one
  signed in. The company they are with, chosen again, lets them choose another of its accounts. Test:
  `web-tests/test_settings_question.py`, `web-tests/test_account_page.py`.

  Since 2026-12-31 a person may sign in with Dropbox in place of Google (`req/shell/dropbox/sign-in`), one account at a
  time: what is said here of Google holds for whichever company they chose, its own window, token and storage in
  place of Google's.
  </details>

- `req/shell/account/sign-in-again` A Google sign-in that has run out asks for one click on a page-wide overlay, then the work that waited for it carries on as planned.
  <details>

  Approved by the owner on 2026-12-15. Google gives a new token only in the user's own click
  (`req/shell/account/sign-in`), so on both pages, the study's and Study Setup, one overlay asks for that click
  whenever work the user is waiting on needs Drive and the token has run out with no click behind it: the page's
  start, known from the token's expiry kept on the device (shown before any dialog opens or any read fails, an
  image named in the address included), and anything the user asked for (opening an image, Load Common Model, an
  upload, a batch run, Study Setup's checks and saves). Work in the background (keeping the site offline, reading
  the study list) shows no overlay: it waits, the status bar's Drive call saying so, and goes on once the user is
  signed in again. The page behind is blurred; centered, the heading "Sign-in expired" and one big button with
  Google's "G" on it, "Sign back in" (the owner, 2026-12-29), and no other line; below it a small Log Out, which
  signs out and reloads the page. Nothing else closes it: no close button, Escape and a click beside it do nothing. The
  button's click renews the token, and the overlay closes and every piece of work that waited goes on by itself as
  it would have with a live token, making the same requests (a request Google refused for a run-out sign-in, read or
  write, the page's own settings file's included, waits the same way and is sent once more: approved by the owner on
  2026-12-16, `req/shell/drive/outcomes`): an address naming an image and its model opens the
  study, the image and the model, with no Open Image dialog between. Google's window closed or refused leaves the
  overlay up, a short line under the button saying what went wrong. Offline nothing asks Google
  (`req/shell/drive/renewal`), so the overlay waits for the network. It replaces every message a flow showed of
  its own asking for another click or a Renew sign-in button.

  Changed by the owner on 2026-12-30: the page's start asks only where the study on show has a root to read. The
  Image Viewer has none, so it opens with no overlay, and the click that opens from the store renews the sign-in.
  Test: `web-tests/test_sign_in_again_page.py`.

  Since 2026-12-31 a Dropbox sign-in run out asks the same way, under Dropbox's logo. Test:
  `web-tests/test_dropbox_study_saga.py`.
  </details>

- `req/shell/account/welcome` Opening the page asks, once, whether to sign in with Google or go on anonymously, and remembers the answer if asked to.
  <details>

  Set by the owner on 2026-11-02. Where the site has a Google client (`req/shell/account/sign-in`), opening the page
  fades it behind a popup offering **Sign in with Google** or **Continue anonymously**, with
  **Remember this choice** below them, unticked. Ticked, the answer stands: signed in, the next
  visits open signed in with no popup, and anonymously, with no popup either, but a tip beside the
  avatar suggesting signing in to keep the settings on every device and reach the user's data files
  as themselves, until closed by its × (`req/shell/account/settings` lists it with the tips);
  a press anywhere else puts it, like every tip bubble, away for that visit only. Unticked, the popup comes back on the
  next visit, signed in or not; there Continue anonymously signs out as the menu's Sign out does,
  and Sign in with Google goes on as the user signed in. A remembered answer the sign-in on this
  device contradicts (anonymous, yet signed in from another tab) is asked again. Signing in from the
  menu counts as a remembered choice; signing out there forgets it, and every open tab follows a
  sign-in or sign-out made in another. Closing the popup (Escape) changes nothing for this visit.
  Set by the owner on 2026-11-02 after a review: Sign in with Google keeps the popup up until Google
  answers; a Google window cancelled or blocked leaves it up, saying which sign-in did not finish, to try
  again or continue anonymously. Google's script loads as the button is pressed, never on hover or
  focus. The popup deletes nothing and stops nothing the page is doing. Offline (`req/shell/offline/default`), a user
  signed in is not asked: the page opens signed in and the settings waiting for Google Drive keep
  waiting, to be asked on the next visit online. Anyone else offline still gets the popup: Sign in
  with Google is held, as everywhere offline, and a line says signing in can wait until the network
  is back, from the avatar's menu; Continue anonymously works. The sign-in tip, like every tip,
  follows what it points at when the window resizes. Test: `web-tests/test_welcome_page.py`.

  Set by the owner on 2026-12-31, in place of what is said above of someone signed in: someone still signed in is never
  asked, whatever was ticked; the page opens. **Remember this choice** keeps going on anonymously alone.

  Since 2026-12-31 the popup, and the dialog the avatar's menu opens, hold a button for every company a person
  may sign in with. A study that needs a sign-in asks for that one in the popup's place (`req/shell/dropbox/sign-in`).
  </details>

- `req/shell/analysis/area-key` In edit mode, key T, the shell's, shows the whole image while held, and a click
  on its row keeps it, in place of the area being worked; it changes what is framed, never the mode.
  <details>

  Changed by the owner on 2026-12-30: the key is **T**, Tile, the numbers being the channels'
  (`req/shell/image/channel-keys`).
  Where what follows says 4, it now reads so. Test:
  `web-tests/explore/test_explore_saga.py`, and in the tests of each study that has tiles.

  Changed by the owner on 2026-11-30 (`req/shell/image/views-2d`): the framing is the shell's viewer's in 3D too, as in 2D: a
  study names its area's box, and the 3D view's `frame(box, fill)` shows it alone from straight above, `fit()` the whole
  stack again.

  Changed by the owner on 2026-11-29, correcting what follows: the key is **4**, in the one numbering of the view keys
  (`req/shell/image/keys`), and like every numbered view it shows the whole image only while held, the area framed again
  as it is let go; a click on the Area row keeps the whole image, and another frames the area. Where what follows says
  5, or pressed and pressed again, it now reads so.

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes), §3): the whole-image /
  current-area switch is a plain view toggle on key **5**, in edit mode, the same in every study that walks its model
  area by area; it takes the place of the button back to the whole image a study drew of its own, which is gone. The
  study says what the current area is and how it is framed, handing the shell a way to frame it or the whole image (an
  area zoomed to in 2D, an area alone from straight above in 3D), or none; the shell owns the toggle, its key and
  its row in the keys legend, Area, filled blue while the area is framed. The row and the key act only in edit mode
  and only while the study has a current area. Pressed, it frames the whole image, and pressed again the area; the
  analysis stays in edit mode, the tasks and the walk where they were. **Tentative**: each area the walk enters opens
  framed, whatever 5 last left, as entering an area framed it before; and the Show and Model menus stay in the
  toolbar while an area is framed, now that no study's button takes their place.
  </details>

- `req/shell/analysis/from-file` Load from File, the Load menu's From File... (the Load button itself where the store
  holds no model), draws an analysis file of the image open from this computer in view mode.
  <details>

  Changed by the owner on 2026-11-30 (`req/shell/annotate/choice`): Open file is Load from File, an icon in the row.

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes)): loading a model from Drive, from
  this computer, or making one with the algorithm are peers at the start of the Analysis box. Open file asks for a JSON
  file (one Download Analysis saved, say) and draws it as an Analysis File of the store is drawn, read-only, the line
  under the choices naming the file; Enter Edit Mode then edits it with its history. A file naming another image (its
  `image.sha256`) is refused, the status line saying so, and nothing is loaded; one that is not JSON is refused too.
  Changed by the owner on 2026-12-08: a model drawn read-only, from a file or the store, says on the status line that it
  is loaded, so the line never keeps what it said before (a stale "Press Start" or a refusal).
  **Tentative**: the button's label, Open file. Test: `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/analysis/modes` An analysis is in none, view or edit mode, held in the page state; Enter Edit Mode in the toolbar takes the model on view into edit mode, and Back to View Mode back.
  <details>

  Changed by the owner on 2026-12-17: Edit History, Undo and Redo leave the mode button's row for a bar of their own
  over the image (`req/shell/ground-truth/history`); the row holds the mode button alone.

  Changed by the owner on 2026-11-29: the mode button is in the Analysis box, across it under its header, with Edit
  History, Undo and Redo beside it, not in the image's toolbar. Where what follows says the toolbar, read the Analysis
  box. Test: `web-tests/test_tagger_saga.py`.

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes)). Having a model on the image is
  one thing, editing it another. **None**: no model on the image. **View**: a model drawn on the image, from Start,
  Continue or an opened Analysis File; Summary and Unload analysis show, and no tool for editing does. **Edit**: the
  model being edited; it is annotation mode as `req/shell/annotate/choice` describes it (the tasks, Undo, Redo, Edit
  History, Save Draft, Upload and the study's tools), and the root carries `data-annotating`. The page state's
  `analysis` holds which. In a stage that lets its users annotate, the image's toolbar carries one button drawn from
  that state: **Enter Edit Mode** while a model is on view, **Back to View Mode**, lit, while it is edited, and nothing
  with no model; a study keeping no GT actions has none. Either press changes the mode in place: the study is not
  mounted again, nothing is run again and Python is asked nothing, and the model, its history, what of it was saved and
  what only the run gave the study (a study's outlines, the steps done) all stay. The shell's own parts follow the mode (the
  tasks, Undo, Redo, Edit History, Save Draft, Upload, the area map, the keys and the Model menu's controls), and the
  study is told through its tasks' tagging, showing its edit glyphs only in edit mode. Back to View Mode keeps any
  unsaved actions as this device's draft first (**Tentative**: so that leaving edit mode loses nothing). Enter Edit Mode
  on a model shown read-only (an Analysis File of the store, or a file of this computer) loads it into the session in
  place as well: what the study drew of it read-only goes (the study's `dropTruth`, beside its `showTruth`), the
  document becomes the session's model, and the study is not mounted again; where the user declines to replace unsaved
  actions, the model stays on view as it was. **Tentative**: an analysis Start began counts as a model on view from
  Start on, so that, where a study's spec allows, it can be edited from the image alone before the run answers.
  The toolbar's button takes the place of the Analysis box's Edit this analysis. Test:
  `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/analysis/others-model` Entering edit mode on the store's model that another person saved last says so once first, and the user may stay in view; in edit mode on it the Analysis box's edge is red.
  <details>

  Set by the owner on 2026-11-29 (phase E of [the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes), its section 3, Someone
  else's model). Who saved the model last is the author of its history's last action
  (`req/shell/ground-truth/history-file`); when, that action's time. Enter Edit Mode on the model of the
  store shown read-only (`req/shell/extractions/model`), where that author is not the signed-in user (anyone, while nobody
  is signed in), first asks, in the page's confirm box: "yael@lab.org saved this model last, on 29/11/2026. Make sure you
  are not working over their edits." OK goes on into edit mode; Cancel stays in view mode. It asks once per model loaded:
  entering edit mode again on the same one goes on. Someone who is not a member (`req/shell/study/members`) is told
  "Another person" in place of the email (`req/shell/extractions/outsiders`). A model a batch run made names no one, and
  nothing is asked. While in edit mode on such a model the Analysis box's edge is red (`req/shell/left-bar/edges`), until
  the user's own upload makes them its last author, or the model on Drive moved ahead and its newer author is someone else
  (`req/shell/extractions/save-safe`). Tentative: the sentence of the question, word for word; and the date in the
  browser's own short form. Test: `web-tests/test_model_to_lock_saga.py`.
  </details>

- `req/shell/analysis/start` Where the stage lets the user annotate, Start enters edit mode on the study's empty model, running nothing; elsewhere it starts the analysis with the study's default algorithm, with no dialog and no choice of algorithm on the page.
  <details>

  Changed by the owner on 2026-11-30: "Start over, which currently also runs the algorithm, should let the user execute
  the algorithms by themselves. It should also allow the users to not run the algorithm and start marking elements. So
  clicking it should probably automatically enter edit mode." Start and Start over are one button, read Start over
  where the device keeps a draft of the image. Where the stage lets the user annotate (Setup, Develop, Analyze), it runs
  nothing and enters edit mode on the study's empty model, the study's `blank()`: the image with nothing marked on
  it, or none where the study cannot make one before a run. The study's own tools mark on it at once, and Run algorithm stays offered until an algorithm has
  run or something is marked (`req/shell/processing/runner`; since 2026-12-13, `req/shell/ground-truth/run-first`). In a stage that does not annotate (Review, Public), Start runs the default
  algorithm as before. Run algorithm pressed before Start still starts the analysis in view mode with the algorithm's
  model. Test: `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-29 (`req/shell/analysis/modes`): Start enters no annotation mode in any stage; the
  model it makes is in view mode, and Enter Edit Mode takes it on. Where what follows says Start enters annotation
  mode, it now leaves the model in view mode, the runner shown.

  Changed by the owner on 2026-11-29 (`req/shell/processing/runner`): the runner is the shell's one Run algorithm button,
  which runs every step of the algorithm in order, so Start presses it for every study, one step or several; a study
  with several steps no longer has its runner opened with no step pressed.

  Set by the owner on 2026-11-25, after the walk: "we don't need the algorithmic options in the UI. There shouldn't be a
  selection, algorithm names, or anything fancy. We can keep the explanation, we can keep the scoring explanation, and the
  precision/recall numbers, but the user will just get the 'most current' algorithm, as deemed by the repo's 'default'."
  Start, in the Analysis box (`req/shell/annotate/choice`), opens nothing: it starts the analysis with the algorithm the
  study's list marks default (`req/shell/processing/algorithms`). Where the stage lets the user annotate, the page enters
  annotation mode; the study's runner shows in the Analysis box and its first step is pressed for the user as soon as
  its button can be, so the run needs no second press. Under the runner a fold, How the analysis works, holds how the
  algorithm works, its precision and recall and how they are scored. The page names no algorithm as a choice and lists
  none. The rest stands as set on 2026-11-24: Start shines while the study's first step waits behind it
  (`req/shell/steps`); a study naming no algorithms, or with no first step to press, enters annotation mode at once;
  tentative, a study whose analysis is several steps, each with a button, has its runner opened and no
  step pressed, and in a stage that does not annotate (Review, Public) Start runs the algorithm with no annotation mode.
  What follows is the dialog as it was set before, kept for the record.

  Set by the owner on 2026-11-24. Start, in the Analysis box (`req/shell/annotate/choice`), opens the Start Analysis
  dialog: the study's algorithms in a box of rows (`req/shell/processing/algorithms`), the first chosen, under it how
  the chosen one works and how it scored, and two actions, Cancel and Run. Cancel closes it and nothing changes. Run
  closes it and starts the analysis with the algorithm chosen: where the stage lets the user annotate, the page enters
  annotation mode; the study's runner shows in the Analysis box under a line naming the algorithm that ran, and the
  study's first step is pressed for the user as soon as its button can be, so the run needs no second press. The box
  holds no list of algorithms, before a run or after it. While the study's first step waits behind Start, Start is the
  button that shines (`req/shell/steps`). A study naming no algorithms, or with no first step to press, has no
  dialog: Start enters annotation mode at once. Tentative: a study whose analysis is several steps, each with a button
  of its own (a Find step, then a Read step, say), has its runner opened by Run and no step pressed, so
  its user sets what the runner offers and presses each step; in a stage that does not annotate (Review, Public) Start
  runs the algorithm with no annotation mode, and stays on show to run another. Test:
  `web-tests/test_tagger_saga.py`, `web-tests/test_algorithm_choice_page.py`.
  </details>

- `req/shell/analysis/whose` Retired: no line under the Analysis header names where the model on view came from or its last edit.
  <details>

  Retired by the owner on 2026-11-30: "the label saying 'Made by the algorithm.' is redundant", and with it the whole
  line, for every source. A model shown read-only keeps its own line, Showing … read-only. Test:
  `web-tests/test_tagger_saga.py`. As it was set before:

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes) §2): once there is a model, the
  box shows which model is loaded. The line reads where it came from, **Made by the algorithm**, **From this
  device's draft**, **From Google Drive's model** or **From a file of this computer**, then, once anyone has edited it,
  ` · last edit by <who>, <when>`. Who is **you** for the signed-in user, their address to a member of the study,
  and **another person** to anyone else; when is said as Continue says it (the time alone for today). A model shown
  read-only keeps its own line, Showing … read-only. **Tentative**: every word of the line. Test:
  `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/annotate/choice` Once an image is open the Analysis box offers, as icons with a word each in one line,
  Resume where the device keeps a draft of the image, Start New (New), and Load, a button with a menu of Common Model
  and From File...: the button loads the common model, and reads Load File..., opening a file, where the store holds
  none.
  <details>

  Set by the owner on 2026-12-30: New's tooltip reads "Start a new analysis. Others see it only after Update Common
  Model."; the Load menu's Common Model, greyed where the image has none, says "This image has no common model yet"
  when hovered. Test: `web-tests/test_annotate_mode_page.py`.

  Changed by the owner on 2026-12-22 (issue 1753), the four buttons being too wide for the box: "Let's make Common and
  File into a dropdown button named "Load" and the dropdown offers "Common Model" and "From File...". Clicking the
  button will load the common model, and so would clicking the dropdown's "Common Model", and clicking "From File..."
  would open the file selection. The Dropdown button's face would always read "Load", and would always default to load
  the common model (even if the last time the user clicked on "File"). Only if a common model doesn't exist - change
  the button face to "Load File..." (and disable the Common Model option in the dropdown)." The row fits the box at
  the left bar's default width; the button keeps Load Common Model's lead, its lock badge and its spinner, and Load
  File... never leads.
  Test: `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-12-22 (issue 1753): one name, Resume, on the button, in its tooltip and to a screen
  reader, which had said Local and Resume work. Resuming says "Your work is back: 3 edits."; a model loaded from a file
  or the store says "<name> loaded: 3 edits.", and a load over the user's edits asks whether to replace their 3 edits.
  Test: `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`): the GT and Official badge on Load Common Model's
  corner is the lock icon, shown where the study's owner locked the model, its tooltip adding "locked by the study's
  owner". **Tentative**: the model loaded is named "the common model, locked". Test: `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-30: "the buttons probably need some text after all. 'Local', 'New', and 'Load' sound
  right." Each icon carries its word beside it: Local, New, Common (the owner's choice for Load Common Model the same
  day) and File (the owner's change from Load the same day); the tooltips and the names a screen reader hears are as before. Test:
  `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-30: "The 'Resume' button should be shining if there's a local file that's different from
  common, 'Common' should be highlighted when there's no local draft file, 'New' should be shining where there's no local
  draft or common model on drive. 'Load from file' should never be shining." One of the row leads, the primary and the
  one the step shines on: Resume where the device's draft differs from the common model, else Load Common Model
  where there is one, else Start New; Load from File never. A draft counts as the same as the common model where it was
  kept, or Update Common Model was pressed, with the model as this device uploaded it and the store's file has not changed
  since, by its SHA-256, which the image's opening reads in the request it makes already; a draft with no common model
  to compare leads. Test: `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-30: "Clicking 'common', when loading the model from drive - there's no good indication
  of loading, and blocking the main image view, or showing the network call to drive with the spinning logo." While Load
  Common Model reads the model, its button is held with its spinner, the image is held under the page's busy cover, and
  the store's logo turns on the status bar saying it loads the common model. Test: `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-30: "the wording for the 4 actions should be Resume work (if draft available locally),
  Start New, Load Common Model (from drive, only if available, and we should denote if the shared model is tagged GT or
  Official), and Load from File. All these should probably be using icons, not words, and fit in one line of buttons."
  Each is an icon button named in its tooltip and to a screen reader; Resume's tooltip says when its draft was saved
  and how many edits it holds, and it leads as the primary where it shows. Load Common Model shows only where the image's
  opening found its model on the store, and loads it at once, read-only, with no dialog and no list (the owner's choice
  the same day): the list of the image's Analysis Files, and loading anyone's file of before from it, are gone. A GT or
  Official mark the study file puts on the model shows as a badge on its corner and in its tooltip. Signed out, the
  store is not asked as the image opens, so Load Common Model shows and asks at its press, saying where there is none.
  Load from File is Open file renamed (`req/shell/analysis/from-file`). Tests: `web-tests/test_tagger_saga.py`,
  `web-tests/test_model_to_lock_saga.py`. What follows is the choice as it was.

  Set by the owner on 2026-11-26, after the walk: the button beside Start reads Open saved analysis, and so does its
  dialog, whose action is Open, since Load named three things on one screen. Where the device keeps unfinished work of
  the image, Continue leads: it is the primary button and the one the step shines on, and says when the work was saved
  (the time alone for today, else the date too) and how many edits it holds, as "Continue · saved today 07:34 · 2
  edits"; Start is then plain and reads Start over. What follows reads with those names.

  Set by the owner on 2026-11-21, in place of the role menu (the header has none: one page for everyone, to which
  what Drive's sharing lets a person do only adds) and of Start GT tagging; changed by the owner on 2026-11-24, who
  named the box Analysis, took out the line asking how to get annotations and the line saying the work started from
  scratch, and named the buttons. In a study whose stage lets its users annotate (Setup, Develop and Analyze;
  `req/shell/study/stage`), once an image is open the Analysis box offers, for that image: **Continue local work**,
  only when this device holds a draft of the image (`req/shell/ground-truth/save-draft`), entering annotation mode
  with it loaded; **Start**, which enters edit mode on the study's empty model, Run algorithm offered
  there (`req/shell/analysis/start`); and beside it **Load**, on only where the image has an Analysis
  File to load (`req/shell/extractions/list`), which opens the Load Analysis dialog: the image's Analysis Files, one to
  choose, and Cancel and Load. The one loaded shows read-only, as the study's final results with no tool and no
  algorithm run (`req/shell/ground-truth/view`), a line saying which is shown; the toolbar's **Enter Edit Mode**
  (`req/shell/analysis/modes`, which took the place of Edit this analysis on 2026-11-29) enters annotation mode with it
  as the base. Annotation mode is the page an annotator had, for the one image: the
  study opens afresh on it (on a model already on view, read-only or not, the mode changes in place instead), Analysis Tasks, Undo, Redo, Save Draft, Upload and every tool show, the study's
  postprocessing shows, and the walk of the tasks is open from the first model on
  (`req/shell/ground-truth/tagging`); the root carries `data-annotating`. Nothing of it shows outside the mode. Opening
  another image leaves the mode and offers the choice again, so does Unload, and the mode is not kept across a reload.
  A study whose stage does not annotate (Review, Public) is offered Start alone. Test:
  `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/annotate/clear` Unload analysis, a link on the Analysis box's header, takes the model off the image, the page back as just after the image opened; the device's draft and the store are untouched.
  <details>

  Changed by the owner on 2026-11-30 (`req/shell/ground-truth/save-draft`): it asks nothing, the work in hand written as
  the device's draft first.

  Changed by the owner on 2026-11-29: the link reads Unload analysis, like the Image box's Unload image, and shows
  whenever a model is on the image, one shown read-only as well as one being annotated. It asks only where actions
  are unsaved, naming how many would be lost; nothing unsaved, it asks nothing. **Tentative**: the draft kept on
  this device is no longer discarded, so the image then offers Continue again, as unload image leaves it; Start over
  still replaces it. Test: `web-tests/test_tagger_saga.py`.

  Before:

  Set by the owner on 2026-11-21 as the button Clear all annotations from image; changed by the owner on 2026-11-24:
  it is not a top-level action but a link, "Reset analysis", on the Analysis box's header, shown while the user
  annotates and the box is open, as the Image box's "Unload image" is. It asks first, naming how many unsaved actions
  would be lost; accepted, annotation mode ends, the page is as it was just after the image opened, with Start and Load
  offered again, this device's draft of the image is discarded, and nothing in the store is touched. Test:
  `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/annotate/held` While the study comes in again on the image open, the page stays on screen as it was until the image is open in it.
  <details>

  Changed by the owner on 2026-11-29 (`req/shell/analysis/modes`): Enter Edit Mode and Back to View Mode on the model
  on view change the mode in place, with no study coming in again and so nothing held, and so does Enter Edit Mode on a
  model shown read-only.

  Changed after the walk of 2026-11-25: unload image holds the page the same way, until the study is back with no image,
  so the box's controls do not show for a moment as those of a study that opens from this computer.

  Set by the owner on 2026-11-24, on seeing the page clear nearly everything after Start, and after the clearing of
  annotations, before the algorithm loaded. Entering annotation mode, and Unload analysis, mount the study afresh on the
  same image; the browser keeps showing the page as it was until the image is open again in the study come in, and
  then shows the new page at once, with no motion between. A browser without view transitions, or one that gives the
  hold up after its own time limit, shows the page as it then is. While held the page takes no press. Test:
  `web-tests/test_tagger_saga.py`, which checks that the hold begins and ends with the image open, never how it
  looks on the way.
  </details>

- `req/shell/annotate/no-save` Someone the store lets save nothing gets the same choices and tools, with no Upload, Download Analysis on the box's header, and a line saying what to do.
  <details>

  Changed by the owner on 2026-11-24: there is no Download button beside Upload and no export in a dialog; the
  download is Download Analysis, the icon on the Analysis box's header (`req/shell/extractions/save`), which is there
  for everyone once the image carries a model, and for someone who cannot upload it is the last step.

  Set by the owner on 2026-11-21, and moved from the removed tagger-access requirement (set by the owner on
  2026-11-05, changed on 2026-11-07). Whether the user may save to the study is what Drive's sharing gives them: signed
  in and able to add to the study's extractions folder. Someone who may not sees every choice and every tool of the
  mode, but Upload does not show; and at the top of the Analysis Tasks a line says to
  sign in (signed out), or to ask the study owner for access (signed in without it); for a sign-in without the
  per-file permission, to sign out and in again ticking its box (`req/shell/data/drive-access`); for a study that has
  set up no extractions folder, the same. Someone who may save is told nothing, the line taking no room. A sign-in that
  ran out, or a store that did not answer, is not a reason to take Save away (`req/shell/annotate/survives`). Corrected by the owner
  on 2026-11-29: the line gives no verdict that is not Drive's. Where the sign-in ran out before Drive said whether the user may save,
  the line says nothing until the user signs back in (`req/shell/account/sign-in-again`); where Drive did not answer, it says so. Set by
  the owner on 2026-12-15: where the access to the image's folder could not be read, the line says what is wrong, never a
  sign-in: offline, that the work stays on this device and an upload waits for a click online; after an error, the error.
  With no image open it says nothing. Test: `web-tests/test_tagger_saga.py`, `web-tests/test_gt_drive_page.py`.
  </details>

- `req/shell/annotate/survives` Annotation mode and unsaved work survive the token running out and going offline; a save waits for the next click, and a count says how many images wait.
  <details>

  Set by the owner on 2026-11-21. Neither Google's token running out (it lasts an hour, `req/shell/account/sign-in`) nor
  the network going leaves annotation mode or drops the actions made: the mode and Undo's count stay. Save's popup,
  when the store cannot be reached or no live token is held, says so, keeps the ground truth on this device (a draft
  saved, an upload waiting) and counts, beneath Save, how many images are waiting to upload. The waiting uploads go with
  the next click of the user, online, which renews the token as `req/shell/drive/renewal` has it; a refusal by the
  store itself is final and is said, as before (`req/shell/extractions/save`). Test:
  `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/batch` Batch run…, in the avatar's menu, runs the study's default algorithm over the images picked in its dialog and saves each result as the image's model where it has none.
  <details>

  Changed by the owner on 2026-12-15, after the build was verified. The dialog lists the study's images as Open Image
  does, one flat list sorted by name, with no grouping (`req/shell/load/study-images`), under one checkbox that picks or
  unpicks them all, labelled "All images" (approved by the owner on 2026-12-15). What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-07, moving the batch run off Study Setup (`req/setup/batch`) onto the study's own page. The
  avatar's menu holds **Batch run…** for whoever may save a model (signed in, and a tagger of the study,
  `req/shell/annotate/no-save`), while the study's stage opens it (Setup, Develop and Analyze, `req/shell/study/stage`) and the
  study can be run over its images (it keeps ground-truth actions and has a step to press). It opens a dialog that reads the
  study's index afresh and lists its images grouped exactly as Load study images groups them (`req/shell/load/study-images`):
  by the tags the owner set in Study Setup, not by folder, an image a hide rule hides listed only to a study owner. Each
  image has a checkbox and each group a checkbox that picks or unpicks all of it, showing part-ticked while only some
  are. **Run** runs the study's default algorithm (`req/shell/processing/algorithms`) on each picked image in turn, as the
  page's user runs it (`req/shell/processing/runner`), and saves the document it makes to Drive as the image's model
  (`req/shell/extractions/model`), naming no one; an image that already has a model is left as it is and not run, so a
  run stopped for any reason goes on from where it was. While it runs Run reads Stop, which stops after the image being
  run; the checkboxes, Close and Escape wait until it ends. Leaving the study stops a run and closes the dialog. There
  are no run records (`req/shell/extractions/layout`) and no batch approvals: what a run saves is a model like any
  other, which counts as ground truth only once the study's owner locks it (`req/shell/extractions/lock`).

  Set by the owner on 2026-12-10 (missingbulb/RaunTruth#1408): Run leaves the page's address as it was. The images the
  run opens are not named in it and push no browser history entry (`req/shell/image/address`).

  Approved by the owner on 2026-12-08: batch run is closed in Review and Public, as locking and the study's data are; each
  image's line in the dialog ends with what it came to, "running…", "model saved", "already has a model" or "its
  SHA-256 is not known"; the dialog's line says "Reading the study's images…" while the index is read, "Running 2 of
  5: <image>…" while it runs, and "Done: 3 models saved, 2 already had one." or "Stopped: …" at the end; a sign-in run
  out holds the run until the user signs back in (`req/shell/account/sign-in-again`), and it goes on from the image it
  was at; any other failure stops it, "The run stopped: <why> (…). Click Run to try again from there."; a study with no
  Analysis folder set up runs nothing and says so; the status line says each image as it runs and "The batch run is
  over: 3 models saved." at the end. Tests: `web-tests/test_truth_folders.py`, `web-tests/test_batch_run_page.py`.
  </details>

- `req/shell/browsers/supported` The page names the browsers it supports; in any other, the status bar's report icon is a warning sign.
  <details>

  Set by the owner on 2026-11-03. The page supports Chrome, Edge, Firefox and Safari on a desktop or laptop computer, each
  from the version `web/browsers.json` names, the one place the list is kept; the floor is the first version with
  CSS anchor positioning (Chrome and Edge 125, Firefox 147, Safari 26), which places the page's notice over the
  view; its popups the page places itself (`req/shell/popups/placement`). Firefox and Safari joined on 2026-11-03, the owner's call once the nightly
  run on their engines (`req/checks/other-engines`) was green. A phone or tablet, iPhone and iPad included, is not supported, nor is any
  other browser (Opera, Samsung Internet), whatever engine it runs; one that names
  itself as Chrome (Brave, Vivaldi) counts as Chrome. In a browser not supported, the status bar's report
  icon (`req/shell/report/bug`) is a warning sign in the warning colour instead of a bug, named Unsupported browser, its
  tooltip saying why and that clicking it reports a problem; the report it opens is titled "Unsupported browser: ". The site's landing page (`req/shell/site/landing`) lists the
  same browsers, written in by the build from `web/browsers.json`. Test: `web-tests/test_problem_report_page.py`,
  `web-tests/test_published_site.py`; a phone-sized window, `web-tests/test_phone_width_page.py`.
  </details>

- `req/shell/channels/rows` Each channel has its row: shown or not, its black and white points, its name and its description.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Built: the study page and Study Setup's Image View
  Defaults draw their rows with the shared control, from what the settings file says of the channels, `study.json`'s
  standing in; two mounts on one page keep their checkboxes' labels apart. The rows are one control the study
  page and Study Setup share (`req/setup/settings/view-defaults`): the same rows, drawn by the same code, wherever
  they show. What a study says of its channels (name, colour, whether it shows at first, its first points, depth
  colouring and description) is read from the study's settings file (`req/shell/study/settings`), no longer from
  `study.json`; the brightest projection and whether a study hides the rows (`view`) stay `study.json`'s.

  Changed by the owner on 2026-12-30: the file's own name for a channel the study names is not in its row, being noise
  there; the image's details say it (`req/shell/image/file-info`).

  Set by the owner on 2026-10-31; one line per row, a colour picker, triangle points and a value bubble
  on 2026-11-03. One row per channel of the image, all on one line: a checkbox that shows or hides it, drawn
  since 2026-12-12 as an eye, open or struck through, as the areas' eyes are (`req/shell/data/annotations`),
  its name, a (?) whose hover shows the study's description of it (at most 100 words), one slider holding two points, and right of the slider
  a colour picker, a small menu button holding its colour and an arrow (owner, 2026-12-30),
  that recolours it. At or below the black point the channel is dark, at
  or above the white point its full colour, in proportion between; the black point stays below the
  white. Only the colour picker carries the channel's colour: the checkbox and the slider, a ramp from
  black to white, look the same on every row. The slider's track is centred in its row and each point is
  a right-angled triangle sitting on it, the black one left of its value and the white one right, so
  that the two meeting make one larger triangle over one value and neither hides the other: each can
  still be dragged away from there. While a point is dragged or has the keyboard's focus, its value
  (0–255) shows in a small bubble above it, gone once it is let go. A double click on the slider puts
  the points back. The channels are added together, each in its colour. A channel's name, colour,
  description, whether it shows at first and its first points come from the study's `channels` for the
  channel at that place, the study's rule having put the file's channels in its order
  (`req/shell/image/open`), else from what the file says, else from its place: red,
  green and blue, then more colours, a lone channel grey; a channel the file colours but does not name
  is named for its colour. A study may leave a channel's colour to the file (set by the owner on
  2026-12-09). The rows start over with every image, and before any image there are none (set by
  the owner on 2026-11-04). Test:
  `web-tests/test_image_box_page.py`, `web-tests/test_image_channels.py`.
  Set by the owner on 2026-11-10, a study may show no channel rows at all, naming `channels` in its
  `study.json`'s `view.hide`, for images in a camera's colours with nothing to unmix.
  </details>

- `req/shell/controls/one-look` The page's controls of one kind share one look for their place: two button heights, one icon button, one field, one link.
  <details>

  Set by the owner on 2026-11-26, after the designers' walk measured buttons of one rank at 28, 30 and 32 px, four shapes
  of icon button and three looks of text field. The stylesheet names the sizes once (`--ctl-h`, 32 px; `--bar-h`, 28 px;
  `--field-pad`) and every control takes them. A button with words is 32 px tall where it stands in a panel or a dialog,
  and 28 px where it sits in a bar or in a row among other things: the toolbar, a box's header, the stage band, an
  image's tile or row. A button of an icon alone is a square of its place's height with the controls' corners, bordered
  (but for a row's own small actions, a tag's × and an area row's + and bin, frameless by the owner's call of 2026-12-12);
  the header's dark and light switch too. A text field or a menu is 32 px tall with one padding and one background.
  A link, the page's own or one leading away, has the accent colour and is underlined only under the pointer. Every
  control's words begin with a capital. A status is a pill and an action is a button, never alike. In a dialog the
  primary button is the last of its row; what dismisses a dialog before it acts reads Cancel, and once it has acted the
  one button left reads Close. A row of actions keeps its buttons' widths when a count appears beside them. Rows of a
  list, tabs, the cells of a map, the rail's entries, the zoom's pair and the status bar's items are not buttons of a
  rank and keep their own looks. Test: `web-tests/test_control_styles_page.py`.
  What stands in a row lines up as it is seen, not as its boxes are: a control whose face is a symbol draws it in its
  middle (`data-glyph`), and words beside one are centred on their capitals (`beside-glyph`), after the owner on
  2026-12-29: "You repeatedly make a graphic design mistake of misaligning controls. Mostly on the horizontal."
  Check: `typed-glyph-control`.
  </details>

- `req/shell/data/annotations` Under the image picked, the Image box shows the image's tags and areas; its tags are edited there by the study's owner, its areas by whoever the study lets mark them, and an image with neither adds nothing for anyone else.
  <details>

  Changed by the owner on 2026-12-17 (approved by the owner on 2026-12-17). Add Area and the bin show to those the store lets
  write the study's root, as below, and, where the study's setting says taggers mark the areas (`areas_by` is `taggers`,
  `req/shell/study/settings`), also to anyone who may save to its data folders (`req/shell/data/roles`). The stage's freeze
  holds for both: in a stage that freezes the study's data no one sees them. The tags stay the owner's: a tagger never sees the
  tag field. Drive still decides what a save may do, so a tagger whom Drive does not let write the image's folder is told
  Drive's refusal on the status line, as a model's save is. An image whose name another in its folder shares shows Add Area
  disabled, its hover help saying "Another image in this folder has this name. Rename one in Drive so each can have its own
  areas." (approved by the owner on 2026-12-17). Test: `web-tests/test_image_study_data_page.py`.

  Changed by the owner on 2026-12-17. An area marked or removed is written to the image's areas file
  (`req/shell/data/areas-file`), no longer to the study file's tags or the index: changed, written and checked
  (`req/shell/drive/save-check`),
  shown at once, put back where the write fails, and shown as written once it is in, so an area another person added
  meanwhile appears. The image's tags and description stay in the study file's tags and its index entry, in one write, as
  below. Test: `web-tests/test_image_study_data_page.py`, `web-tests/test_shared_writes_page.py`.

  Changed by the owner on 2026-12-15, after the build was verified. There are no multi-value tags
  (`req/shell/data/tags`): an image's own tag taken off takes off only that tag.

  Set by the owner on 2026-12-08 (missingbulb/RaunTruth#1320, step 2), in place of Study Setup's image dialog (`req/setup/image`):
  the areas are marked on the study page, in the Image box, and the box also shows every tag the image carries in the study,
  its own and those its folders give it (`req/shell/data/tags`). Changed by the owner on 2026-12-12: the box runs, top to
  bottom, the image picked, then, untitled, its tags and areas, then a rule, for everyone, then its channels, then its Image
  Properties...
  (`req/shell/image/file-info`). For an image opened from the study's store:

  - To the study's owner (the store lets them write the study's root), while the stage lets the study's data change
    (`req/shell/study/stage`): the tags as one field, the only place they show and are edited: the image's own carry a ×,
    those its folders give it show dashed, and the field's text, Add a tag, adds one of the image's own on Enter or on its
    Add, shown once there is text to add. Under it a row each for Damaged areas (`req/shell/data/damaged`) and Area of
    interest (`req/shell/data/area-of-interest`), low, their parts in the channels' columns below so that eyes, names and right
    edges line up down the box: its eye; the kind's name with its count after it, "Damaged areas (2)" (the owner's call of 2026-12-12); a large +, named Add Area, which lassoes one on
    the image itself, never on its preview ("Load Original to mark the image's areas: they are drawn on the image itself." says
    so while a preview shows); and at the right, while it has any, a bin, "Remove the damaged areas" or "Remove the area of
    interest" (approved by the owner on 2026-12-12). The + and the bin are icons free of a button's frame, as a tag's × is.
  - To anyone else, and to the owner in a stage that freezes the data: the tags read only, a little larger than the box's
    small print, and a row only for each kind the image has, with its eye, name and count and no + or bin; an image
    with no tags and no areas adds no control at all.

  The eye is a checkbox drawn as an eye, open and in the accent blue while the areas show and struck through and dim while hidden, as a password field's show
  toggle is, the same control as each channel's (`req/shell/channels/rows`); ticked as the image opens, greyed while the row has
  none, it hides or shows those areas on the image and says it changes nothing counted ("Hide the damaged areas on the image;
  the summary and analysis still leave them out", "Hide the area of interest on the image; the summary still counts inside
  it", Show in place of Hide while hidden; approved by the owner on 2026-12-12). Every removal, a tag's × or an area's bin,
  asks first, and does nothing unless the user agrees: "Remove the tag <tag> from this image?", "Remove the damaged areas of
  this image?", "Remove the area of interest of this image?" (approved by the owner on 2026-12-08; Study Setup's own removals
  do not ask). Each change is written into the study file's tags and into the image's entry in its study index in one write
  (an image's own value of a multi-value tag taken off leaves the index without the one its folder gives until Study Setup
  writes the index again), shown at once and put back where the write fails. Tentative: the eyes are not kept; each image opens
  with both open. Test: `web-tests/test_image_study_data_page.py`.
  </details>

- `req/shell/data/area-of-interest` An image's area of interest is marked; the summary counts inside it, and a viewer's own area comes with a warning.
  <details>

  Changed by the owner on 2026-12-17. The area of interest is kept in the image's areas file (`req/shell/data/areas-file`),
  no longer in the study file or its study index. The warning on top of the summary while it counts a mask of the viewer's
  own reads exactly "This isn't the study's area of interest." (the owner, 2026-12-17). Test:
  `web-tests/test_study_index_page.py`, `web-tests/test_image_study_data_page.py`.

  Set by the owner on 2026-11-17, and moved on 2026-12-08 into the study page's Image box (`req/shell/data/annotations`),
  where it is marked now, in place of Data Management's Tags box. A study owner lassoes an
  image's area of interest, drawn and combined as the summary's mask is (`req/shell/summary/mask`), on the image itself
  once Load Original has opened it, never on its preview, whose pixels are not the image's; Clear takes it off. The
  page keeps it in the study file and its study index (`req/shell/data/index`). Opened by anyone, the image shows the
  area outlined, whether or not the summary shows, and its summary's mask starts as the area. A viewer may draw their
  own mask in its place; while the summary counts a mask of the viewer's own, a warning line on top of the summary
  says so, and Clear mask, named "Use the study's area" then, puts the study's area back. Tentative: an image with no
  area of interest counts the whole image, with no warning, until the viewer draws a mask of their own, which is
  warned of. Test: `web-tests/test_study_index_page.py`, `web-tests/test_image_study_data_page.py`.
  </details>

- `req/shell/data/areas-file` An image's damaged areas and area of interest are kept in one file beside it, `<stem>_areas.json`, each area with its outline, who marked it and when; the study's setting says whether taggers mark them too.
  <details>

  Changed by the owner on 2026-12-30: emptying a kind takes off the areas the person saw, and one marked on another
  device since stays and shows. A file that is not JSON is still read as no areas, but a save never writes over it:
  the save fails and says the file is damaged. Test: `web-tests/test_image_areas.py`,
  `web-tests/test_image_study_data_page.py`.

  Set by the owner on 2026-12-17. An image's damaged areas (`req/shell/data/damaged`) and area of interest
  (`req/shell/data/area-of-interest`) are kept in a file of the image's own, named for it without its extension and ending
  `_areas.json` (`acme_areas.json` for `acme.png`), in the image's own folder beside its model (`req/shell/extractions/model`), so
  marking them needs no write to the study's own files, only to that folder. Tentative: the file's format is
  `rauntruth-areas/1`: `{format, image: {name, sha256 where known}, damaged: [...], interest: [...]}`, each area
  `{outline, by, at}`, its outline `[[x, y], ...]` in the image's pixels, `by` the email of who marked it and `at` the time; the
  email is readable by anyone with the folder's link, which the owner accepted. Nothing outside the file carries `by` or `at`:
  the page, the study's Python and the lab are handed the outlines alone. Reading is tolerant: a file that is not JSON is no
  areas, an area without an outline of at least three points is left out, and a key the page does not know is kept when the
  file is written again.

  The file is made only when a first area is marked; taking off every area of a kind writes the file with that kind empty
  and never trashes it, since Drive lets only a file's owner trash it, the file's id stays the one a person picked
  (`req/shell/data/drive-access`), and Drive keeps the removed areas in the file's revisions. The file is found by its name
  in the image's folder, as the model is; where several files have the name (two first marks made at once), the one modified
  last is read and written, the tie going by id. An image whose name another image in its folder shares once the extension
  is dropped (`req/shell/extractions/unique-names`) has no areas file and cannot be marked.

  Opening an image looks the file up by name, one request, and downloads it only where there is one, and not again while the
  visit already holds it unchanged (approved by the owner on 2026-12-17). Tentative: the device keeps the outlines last read
  for each image, which an image opened offline, or whose read fails, shows. The study's Python is handed the damaged areas
  only once the read has ended. A save reads the file afresh, applies the one change and writes it back; the last write
  wins, and Drive keeps the one replaced as a revision. Who marks the areas is the study's setting, `areas_by`: its owners
  alone, or also anyone who may save to the study's data folders (approved by the owner on 2026-12-17); the file and its
  place are the same either way. A save Drive refuses because another person's page made the file opens Google's picker on
  that one file (`req/shell/data/drive-access`). The areas kept in the index file before are not carried over. Test:
  `web-tests/test_image_areas.py`, `web-tests/test_image_names.py`, `lab/tests/test_lab.py`.
  </details>

- `req/shell/data/damaged` A study owner marks an image's damaged areas; the study's Python is handed them, the summary leaves them out and every viewer sees them marked.
  <details>

  Changed by the owner on 2026-12-17. An image's damaged areas are kept in its areas file (`req/shell/data/areas-file`), no
  longer in the study file or its study index; the study's Python is handed them only once that file's read has ended, a
  call asked for before then waiting for it. The lab reads an image's damaged areas from its areas file, found by listing by link the data folder that holds the image, and stops rather than score
  without them where a folder cannot be listed (approved by the owner on 2026-12-17).

  Set by the owner on 2026-11-17. In place of Edit Image's imperfections (Edit Image is gone), a study owner lassoes
  the damaged areas of an image, on the image itself once Load Original has opened it, in the study page's Image box
  since 2026-12-08 (`req/shell/data/annotations`);
  Clear takes them off. The image is never changed: the outlines are kept in the study file and its study index
  (`req/shell/data/index`), in the image's pixels, running through every slice of a stack. The image, opened by
  anyone, shows them darkened inside a dotted line. The summary's mask leaves them out: a point in one is not inside
  (`req/shell/summary/mask`). Set by the owner on 2026-11-18: each study's Python is handed the damaged areas with
  every call, as its Session's `damaged` (`req/shell/python/one-call`), and decides itself what to leave out;
  TestStudy leaves out the pixels whose centres lie in one. Set by the owner on 2026-11-19 (missingbulb/RaunTruth#1024):
  each study's spec says what it leaves out of a damaged area (no pixel of it analysed, or what lies in it left out
  of its model's measurements, say), and each study's scorer leaves what lies in one out of both the answer and the
  ground truth. The lab reads the damaged areas from the tags in the study root's study file, without signing in, and hands them
  to the versions and the scorers as the page hands them to its Python, an answer kept for the areas it was run with.
  Test: `web-tests/test_study_index_page.py`, `web-tests/test_image_study_data_page.py`, `web-tests/test_study_runs.py`, `lab/tests/test_lab.py`.
  </details>

- `req/shell/data/drive-access` A study owner sees, in the folder tree, which of the study's folders the site may write for them.
  <details>

  Changed by the owner on 2026-12-17. An image's areas file (`req/shell/data/areas-file`) joins the site's files in a study
  that anyone may change as far as Drive's sharing lets them write there; a save of it Google refuses because another
  person's page made it opens Google's picker on that one file alone. Test: `web-tests/test_shared_writes_page.py`.

  Set by the owner on 2026-11-02. In Data Management (`req/shell/data/mode`), the tree shows, for each
  folder: writable, as Drive's sharing lets the user add files there, or view only. The site writes with Google's
  per-file permission (`drive.file`), asked at sign-in (`req/shell/account/sign-in`); a sign-in without it, its box
  unticked, reads every folder as No permission, saying to sign out and in again ticking that box (owner,
  2026-11-20). The per-file permission lets a person's page change only the files that person's own page made, or
  that the person picked for the site in Google's picker. Set by the owner on 2026-12-13 (full Drive access
  rejected: a token reaching a person's whole Drive must not live in a page that runs studies' own code): every
  person may change any of the site's files in a study, whoever's page made it (the study file, the images file, a
  folder's previews and model summary, an image's model), as far as Drive's sharing lets them write there. A save
  Google refuses because the person's page did not make the file opens Google's picker on exactly the files that
  save writes, shown alone (a study's save: its study file and images file together); once they select them and press
  Select, the save goes through, and a file picked is never asked for again. Closing the picker leaves the save undone, saying so. The
  page only creates files and changes or trashes the site's own; it never changes a file made outside the site.
  Test: `web-tests/test_model_to_lock_saga.py`, `web-tests/test_shared_writes_page.py`. Changed by the owner on
  2026-11-20: no approval of folders, no
  Google picker (but the one a refused save opens, above) and no button asking for the permission. Real Drive lets the per-file permission create files in
  any folder the user may add to, picked or not, and a pick gave the site nothing it used
  (missingbulb/RaunTruth#1042). Test: `web-tests/test_data_mode_page.py`.
  </details>

- `req/shell/data/folder` A folder chosen shows its images as a grid or a list, and the left bar sums it up.
  <details>

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`): an image's cell shows the lock icon where its model
  is locked, in place of the Ground truth and Official tags, and the folder's sums count the images with a locked model
  in place of those with ground truth.

  Set by the owner on 2026-11-02. Choosing a folder in the tree fills the main area with its images,
  a grid of previews or a list, a button switching them, one fading into the other (changed by the owner on 2026-11-26, the tiles no longer sliding over one another). A folder's images, in the tree and the
  folder view, are the kinds the study opens, those its `files.accept` names (set by the owner on 2026-11-07:
  a study's JPEG photos among them). A photo's preview, in the tree and the folder view, is Drive's own
  small picture of it, linked from the folder's listing; only a TIFF's comes from the folder's previews file (set by
  the owner on 2026-11-10: the page's stretch, made for fluorescence, darkened photos). The left bar's Selected Folder
  box replaces the Image box and counts its images, how many have a preview, how many previews are
  out of date (the image's SHA-256 differs from the preview's), how many have ground truth beside
  them (`<name>.ground_truth.*`, `<name>` the image's name without its extension) and how many are
  marked as needing it (`req/shell/data/preview-images`). The toolbar's tools stay over the folder's
  images, waiting for an image (set by the owner on 2026-11-04: the viewer's basic ones may sit there). Test: `web-tests/test_data_mode_page.py`,
  `web-tests/test_shell_states_page.py`.
  </details>

- `req/shell/data/folders` The study file lists the study's image folders; adding a folder is a study owner's explicit act, adding an image is not.
  <details>

  Set by the owner on 2026-11-17. The study file in its Drive root (`req/shell/ground-truth/setup`, `req/shell/study/one-file`) lists
  the folders the study's images come from, by id, under `folders`; a study file naming none has the data folder its
  root names, else the root itself, as its one listed folder. A study owner adds a folder there, or takes one out, as
  an act of its own: Data Management's tree shows each listed folder with Remove from study, and under it the folders
  of the Data folder no listed folder holds, each with Add to study, never the root's other folders (its Literature
  folder among them); a folder elsewhere in Drive is added by pasting its link,
  and the page says so when that folder is not shared as "Anyone with the link", which a viewer needs to read it. An
  image added to a listed folder in Drive changes nothing in the study file. An image is in the study while it is in a
  listed folder, a folder under one included. A folder beside an image of its name, a `.vsi`'s `_<name>_` folder
  (`req/shell/image/cellsens`), is part of that image and not listed. The page writes the study file only where it made
  it; one made by hand it leaves alone, and says to delete it in Drive to let the page manage it. Every other key of
  the study file stays as it was. The Image Viewer, with no root, has the folder whose link was pasted.
  </details>

- `req/shell/data/hidden` A study owner hides an image from members in Study Setup, as a property of the image; hidden images are left out of Open Image.
  <details>

  Changed by the owner on 2026-12-16. Hidden is a property of the image, `hidden: true` in its record in the index
  file's tags and on its index entry, set and cleared from the detail pane's Hidden from members for the images
  selected (`req/setup/batch`); to hide images by a tag, the owner selects them by the tag (`req/setup/tags-panel`) and
  hides them. No tag hides anything and no hide rule is written any more: the first time Study Setup writes the index
  of a study holding hide rules, each image a rule hid is made hidden itself, the `hidden` tag the Hide of before gave
  is taken off where a rule named it, and the rules are dropped, in that one write. Open Image and the study page leave
  out an image hidden either way, while a rule of before is still in the file. Study Setup still lists hidden images,
  each card marked. Test: `web-tests/test_setup_images_saga.py`, `web-tests/test_study_index_page.py`. What follows is
  the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15, after the build was verified. A hide rule names one tag exactly and hides the
  images carrying that tag; no rule stands for a family of tags. Taking a tag off every image (`req/setup/tags-panel`)
  takes the rule naming it away in the same save. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15. A hide rule is set and cleared from a tag's menu, Hide these images from members
  (`req/setup/tags-panel`), in place of the Hide images tagged field; a rule names a tag, never a hidden tag
  (`req/shell/data/hidden-tags`). What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Hide images tagged is set on Study
  Setup's Images & Models, as a setting of the image list (`req/setup/images-models`).

  Set by the owner on 2026-11-17. The study file keeps tag rules (`req/shell/data/tags`), under `hide`, set in Data
  Management's Study images: an image carrying a tag or a tag value a rule names is hidden (a rule naming a
  multi-value tag alone, `group`, hides every image holding any value of it), and Load study images
  (`req/shell/load/study-images`) does not list it outside Data Management. A study owner in it still sees
  hidden images, marked so. Tentative: a hidden image a user opened before stays in their recent images. Test:
  `web-tests/test_study_index_page.py`, `web-tests/test_tags.py`.
  </details>

- `req/shell/data/hidden-files` The files the page itself keeps beside a study's images are never listed as images: those named `RaunTruth-…`, in any letter case, and those ending `_model.json` or `_areas.json`.
  <details>

  Changed by the owner on 2026-12-17. Each image's areas file (`req/shell/data/areas-file`), whose name ends in
  `_areas.json`, is left out too, by the same rule of the name alone.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). A study's data folders hold, beside the
  images, what the page keeps there: each image's model (`req/shell/extractions/model`) and the folder's previews file
  (`req/shell/drive/previews`). Study Setup's lists and counts and the study page's image loader (Load study images,
  the Image Viewer's own browser, the recents) leave out every file whose name starts with `RaunTruth-`,
  compared without regard to letter case, which also covers a `rauntruth-previews.tiff` of before, and every file
  whose name ends in `_model.json`. The study index (`req/shell/data/index`) lists none of them. The rule is the
  name's alone: the page reads no file to apply it. Test: `web-tests/test_image_names.py`,
  `web-tests/test_setup_images_saga.py`, `studies/viewer/web-tests/test_image_browser.py`.
  </details>

- `req/shell/data/hidden-tags` A study keeps hidden tags beside its tags, set in Study Setup alone; the study page never reads, shows or uses one.
  <details>

  Changed by the owner on 2026-12-16. A tag is made hidden, or a hidden tag one members see, with its eye in the tags
  pane (`req/setup/tags-panel`), in one save over every image and folder holding it; nothing else chooses a kind. A
  string the study holds nowhere is added as a tag, and one it holds as the kind it holds it as; the Hidden tag boxes
  are gone. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15, a third time. Hidden is a property of the tag, study-wide: a string is a hidden tag
  on every image and folder holding it, or a tag on every one, and is listed once (`req/setup/tags-panel`). Adding a
  string the study holds, to an image, a selection or a folder, adds it as the kind the study holds it as, the Hidden tag
  box showing that kind and not changing it; the box decides only for a string the study holds nowhere, which then is
  that kind study-wide. Renaming a tag onto a string the study holds makes it that string, of that string's kind.
  Nothing is refused for its kind any more. The file keeps the two lists as before; a string some record of before holds
  as both counts as hidden. The study page still never sees a hidden tag. What follows is the requirement before it,
  kept for the record.

  Changed by the owner on 2026-12-15, after the build was verified. Tags and hidden tags are one set of tag strings,
  each written as a tag is (`req/shell/data/tags`), with no name and value. An image or a folder holds a string as a tag
  or as a hidden tag, never both: adding one it holds as the other kind is refused, saying so. Renaming a tag, or taking
  it off every image, acts on the string whichever kind holds it; renaming onto a string an image or folder already
  holds merges the two, in the kind it already held. A folder's hidden tags join an image's own. There is no grouping
  (`req/shell/load/study-images`), so nothing groups by a hidden tag, and a hide rule still names tags only. What
  follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-15. A study's images and folders carry two kinds of tag: the tags of
  `req/shell/data/tags`, and **hidden tags**, kept for the study-wide batch analysis to come and kept from those who
  tag, so that no tagger's work on an image is led by them. A hidden tag is written as a tag is (a word, or
  `name:value`, one value of a name per image). **Storage** (owner: "kept off the screen"): the index file's `tags`
  section holds them in a key of their own beside `tags`, `hidden_tags`, on an image's record and on a folder's:
  `{"images": {"<id>": {"tags": ["group:sick"], "hidden_tags": ["cohort:b"]}}, "folders": {"<id>": {"tags": ["day:1"],
  "hidden_tags": ["litter:3"]}}}`. The key is there only while it holds something; a file without it holds none, so
  every file written before reads as it did. The study index's entries (`req/shell/data/index`) never carry a hidden
  tag: an entry's `tags` are the image's tags alone. No file is added and no request. **The study page**: what reads
  the study's root for it drops `hidden_tags` from every record before anything else on the page holds it, in one
  place, so Open Image's cards, chips and groups (`req/shell/load/study-images`), the hide rules
  (`req/shell/data/hidden`), the Image box (`req/shell/data/annotations`), Batch run's list (`req/shell/batch`) and
  the stage's counts show and use none, for the owner as for anyone. The hidden tags do reach the browser in the
  file: the owner's accepted trade-off. A save the study page makes (an image's own tags, its areas, a lock, a
  request) keeps every hidden tag the file holds. **Study Setup** sets both kinds and shows them apart
  (`req/setup/tags-panel`). A hide rule and the grouping tag name tags only, never a hidden tag. The two kinds are
  two sets: the same word may be a tag and a hidden tag, and nothing turns one into the other. **Folders** (decided
  in planning, 2026-12-15): a folder carries hidden tags as it carries tags, each applying to every image in it and
  under it, a nearer folder's value of a name over a farther one's and the image's own over both. **Tentative**: the
  key's name, `hidden_tags`. Test: `web-tests/test_tags.py`, `web-tests/test_study_root.py`,
  `web-tests/test_hidden_tags_page.py`, `web-tests/test_setup_images_saga.py`.
  </details>

- `req/shell/data/index` The study index, generated from the listed folders, holds every image with its number, its tags and description, in a file of its own that the settings file names; the settings file and one read more get it all.
  <details>

  Changed by the owner on 2026-12-30: opening Study Setup asks nothing. Where the index, or a folder's model summary,
  is a file someone else's page made and Google would ask this person to pick it, what opening writes waits, unsaid,
  for the first thing they save there; that save asks for the study's files at once (`req/shell/data/drive-access`),
  and what waited is written after it. A manager Google asks nothing of has the index written on opening, as before.
  Test: `web-tests/test_shared_writes_page.py`, `web-tests/test_study_root.py`.

  Changed by the owner on 2026-12-30: saving a tag, a description or an image's hiding in Study Setup keeps the images
  the index file lists by then, with their numbers and what was asked of them, and changes only their tags,
  descriptions and hiding; the list itself is built from the folders as Study Setup opens or the study's folders
  change. Test: `web-tests/test_setup_images_saga.py`.

  Set by the owner on 2026-12-16 (missingbulb/RaunTruth#1636). An index file deleted behind the page, which Drive answers
  as missing, is forgotten as the study's settings are read: the next ordinary write, Study Setup's open among them, makes
  it anew and shares it as a new one is, and the settings file names the new one. An index file Drive failed to give for
  any other reason is kept, never made twice. Test: `web-tests/test_study_root.py`, `web-tests/test_setup_page.py`.

  Changed by the owner on 2026-12-17. The index and its tags hold no areas: an image's areas are kept in its areas file
  (`req/shell/data/areas-file`). The `damaged` and `interest` an index file of before holds, on an index entry or an image's
  tags record, are not read, are not carried over, and leave the file with its next ordinary write, with no write of their
  own. Test: `web-tests/test_study_root.py`, `web-tests/test_image_study_data_page.py`.

  Changed by the owner on 2026-12-15. The index's entries carry no hidden tag: an entry's `tags` are the image's tags
  alone, the hidden tags staying in the file's `tags` section (`req/shell/data/hidden-tags`). Study Setup no longer
  says the index's state while all is well (changed by the owner on 2026-12-30: not in the image count's hover help
  either), and a failure (an index not written, or not made by this page) stays a line
  (`req/setup/images-models`). What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The index leaves the settings file,
  which stays small, for a second file at the top of the study's root, the index file (Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): named
  `RaunTruth-images.json`, format `rauntruth-images/1`), which the settings file names by its id; the page and the lab reach it through that id, at once with everything else the settings file names
  (`req/shell/study/reads`), so it is shared by link as the settings file is (`req/shell/study/one-file`). It holds the
  listed folders, every image with its id in the store, name, folder, path, size, SHA-256 and time of last change, and
  the tags, descriptions, damaged areas and areas of interest that went with them; the grouping tag and the hide rules
  stay in the settings file. Each image also carries its number, a short whole number the index gives it the first
  time it is indexed and never gives to another, which the image keeps through a rename and a move since it goes with
  the image's id in the store (`req/shell/image/address`); the index file keeps the next number to give. Only a study
  owner's page writes it. The files the page keeps beside the images are not in it (`req/shell/data/hidden-files`). An
  index held in the settings file itself is not read (`req/shell/study/one-file`).

  Set by the owner on 2026-11-17; moved into the one study file on 2026-11-21 (`req/shell/study/one-file`). The study
  file keeps, under `index`, a generated copy of the study's images, the study index: the listed folders
  (`req/shell/data/folders`), each by id and name, and every image in them with its Drive id, name, the folder it is in,
  its path of folder names from the listed folder down, size, SHA-256 and when Drive last changed it; its tags,
  description, damaged areas (`req/shell/data/damaged`) and area of interest (`req/shell/data/area-of-interest`) join it
  as those are built; the study file's grouping tag and hiding rules, kept beside it, come with it, so the study file
  alone draws Load study images offline. Only a study owner's page writes it: each time Data Management has listed the
  study's folders, and after a folder is added or taken out, a tag or a description changed, or the grouping or hiding
  set, it writes the index when what it holds differs from the one there, saying when it was built and by whom; an index
  the same as the one there is not written again, and a tag edit and the index it changes are one write. A study file
  the page did not make is left alone, and the page says to delete it in Drive. Anyone else reads the
  study file, one read, and lists from it; an image added in Drive since the index was built is not listed until a Study
  Manager's page rebuilds it. The tags, descriptions and areas are kept here, in the file the page made, never on the
  images (`req/shell/data/drive-access`). Undecided: whether the index replaces each folder's previews file or sits
  beside it. Test: `web-tests/test_study_index_page.py`, `web-tests/test_study_root.py`, `web-tests/test_world_page.py`.
  </details>

- `req/shell/data/mode` Data Management: Study Setup's column of the study's folders, left of the left bar, open until folded.
  <details>

  Set by the owner on 2026-11-02, changed on 2026-11-03: Data Management is a view of its own that nobody
  but those Drive lets write the study's root sees any of. Changed by the owner on 2026-11-21, with the role menu gone
  (`req/shell/annotate/choice`): it was entered from an item of the avatar's menu. Changed by the owner on 2026-11-22:
  it is Study Setup's (`req/setup/page`), the study's own page holding none of it, and it is on whenever that page is
  open for someone Drive lets write the root. In it the tree of the study's folders sits left of the left bar, open; its
  chevron folds it to a narrow strip and opens it again. The tree shows every folder and subfolder, open,
  each with its access (`req/shell/data/drive-access`); a folder's images stay folded under it until
  its image count is clicked, each with a small preview. In the mode the left bar keeps the Image box
  and hides the study's own drawers, its item view
  and the steps; Load vanishes in a puff, Unload in its line with it: choosing another image or folder
  replaces the one open (set by the owner on 2026-11-04). The steps hidden are the shining buttons, with the item
  view's switch and its tasks' bar (set by the owner on 2026-11-04). Set by the owner on
  2026-11-04, and on 2026-11-05 how it meets working offline (#768): offline, the avatar's Study Setup item is listed
  but says it needs the internet, and choosing it does nothing (`req/shell/offline/default`); Study Setup opened
  offline says so and asks Drive nothing (`req/setup/page`). Going offline
  inside Data Management keeps what is open: the column and the folder's box say they need the internet and do
  nothing until the network is back, and what reaches Drive (Approve, Update previews, Needs
  GT) is held with them; the Image box, the shell's own, stays usable. Set by the owner on 2026-12-15: a folder whose access
  could not be read says what is wrong, never a sign-in: Offline when the network went as it was asked, Not known with the
  error otherwise. Test: `web-tests/test_data_mode_page.py`, `web-tests/test_shell_states_page.py`.
  </details>

- `req/shell/data/preview-images` An image chosen in Data Management opened from its preview; since 2026-12-08 choosing opens nothing.
  <details>

  Changed on 2026-12-08 (missingbulb/RaunTruth#1320, step 2): choosing an image in Study Setup reads nothing of it, its Open image…
  leading to the study page, which opens the image itself (`req/setup/image`), so no preview opens anywhere and Load Original is
  never offered; what follows on opening a preview is as it was. Set by the owner on 2026-11-02. Choosing an image in the tree or the folder view opens its preview
  in the study's viewer, a stack in 3D, quick and the same for everyone; the Image box's Load, or its
  top line (`req/shell/load/selector`), gives way to Load Original, which opens the image itself from the copy kept on this device when it has one,
  else from Drive. A preview that cannot be read (a damaged previews file) shows as no preview, and the image,
  chosen, opens itself instead. A study owner can mark an image as needing ground truth (Request GT, reading GT requested once it is
  marked: set by the owner on 2026-11-26, where it read Needs GT and looked like the status pills beside it), once the study's ground
  truth is set up (`req/shell/ground-truth/setup`): the page creates an empty `<stem>__<sha8>.needs_gt`, named as the image's ground-truth subfolder
  (`req/shell/ground-truth/layout`), in the extractions folder,
  never in the data folder (set by the owner on 2026-11-10); unmarking trashes only a marker the page made. Two
  images of one name are marked apart. Once the image has ground truth the marker stays and is no longer shown. Test:
  `web-tests/test_data_mode_page.py`, `web-tests/test_previews_writer.py`.
  </details>

- `req/shell/data/roles` A study names its Drive root; Drive's own sharing decides who sees it, who hands in work and who manages it.
  <details>

  Changed by the owner on 2026-12-17 (approved by the owner on 2026-12-17). Where the study's setting says so (`areas_by` is
  `taggers`, `req/shell/study/settings`), handing in work includes marking and removing an image's damaged areas and area of
  interest (`req/shell/data/annotations`, `req/shell/data/areas-file`); otherwise those stay with who manages the study. Test:
  `web-tests/test_image_study_data_page.py`.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). There are three levels, each Drive's
  sharing alone: seeing the study is reading its root; handing in work is writing its data folders, every listed
  folder (`req/shell/data/folders`), since a model is saved beside its image (`req/shell/extractions/model`); managing
  is writing the root. A tagger's write access to the data folders lets them change or delete images there too, which
  the owner accepts: Drive's bin keeps a deleted file for 30 days. Opening a study asks Drive whether the signed-in user may write the root and each listed
  folder, the folders in one batched request (approved by the owner, 2026-12-09); Update Common Model is offered for an image where Drive lets them
  write that image's folder. There is no Analysis folder to write. Test: `web-tests/test_study_root.py`, `web-tests/test_gt_drive_page.py`.
  Where Drive did not answer whether the user may write (offline, throttled, a failure), the page says it could not
  check and offers nothing either way, never "may not" (`req/shell/drive/outcomes`, set by the owner on 2026-12-16).

  Set by the owner on 2026-11-02; moved to the study's root on 2026-11-07. A study's `root` is a link to its
  Google Drive root folder, the only folder the repo names; who may read it is Drive's sharing of it, members only
  until the owner shares it by link (`req/shell/study/members`). The
  folders under it are named by the root's study file (`req/shell/ground-truth/setup`), and until it has
  one, by name: `Data`, its images, and `Extractions`. Signed in, opening
  a study asks Drive, with the user's token, whether they may write to the root (Study Setup is offered) and
  to the extractions folder (they may save, `req/shell/annotate/no-save`); each is offered only where Drive says so. Nobody is
  listed in the repo, and what anyone can change is still what Drive lets them. Changed by the owner on 2026-11-21: who
  may read the root decides who sees the study at all (`req/shell/study/members`). Tests:
  `web-tests/test_study_contract.py`, `web-tests/test_study_root.py`, `web-tests/test_gt_drive_page.py`.
  </details>

- `req/shell/data/tags` A study owner tags images and folders and describes each image; a folder's tags apply to every image in it.
  <details>

  Changed by the owner on 2026-12-30. A folder is no longer tagged from its heading's menu: an owner selects the
  images, all of them with one key, and tags them. The tags folders carry from before stay, apply to the images in
  them as before, and are taken off from the folder's heading by the × on each. A field a tag is typed in takes at
  most 40 characters; a longer tag of before stays as it is. What follows is the requirement before it, kept for the
  record. Test: `web-tests/test_setup_images_page.py`.

  Changed by the owner on 2026-12-15, a third time. Whether a tag is hidden is the study's, not an image's or a folder's:
  a string is a tag everywhere or a hidden tag everywhere, a folder's as an image's (`req/shell/data/hidden-tags`). What
  follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15, after the build was verified. A tag is a simple string: words of lower-case
  letters and digits joined by hyphens or colons, a colon an ordinary character with no name and value in it, so
  `group:sick` of before stays a tag as it was. There are no multi-value tags: an image holds any tags, adding one never
  replaces another, and a folder's tags join an image's own. No tag is ever made from a folder's name or path, and
  `folder` is a tag like any other. The tags a folder's owner sets still apply to every image in it and under it, named
  "from folder Day 1" in words. An image or a folder never holds one string both as a tag and as a hidden tag
  (`req/shell/data/hidden-tags`). What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15. In Study Setup a folder is tagged from its heading's menu, Tag every image in
  this folder…, in place of the field in its heading (`req/setup/images-models`); tags are also added to and taken off
  a selection (`req/setup/batch`), and renamed and taken off every image study-wide (`req/setup/tags-panel`), each one
  save of the index file. Beside the tags, an image or a folder may carry hidden tags (`req/shell/data/hidden-tags`).
  The words "from folder Day 1" of 2026-11-26 stand in Images & Models' detail pane and on its cards alike: the
  owner kept that rule on 2026-12-15, declining a dashed chip named only in its hover help. What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-11-17. A tag is a single hyphenated word (`damaged-slide`) or a value of a multi-value tag, written
  `name:value` (`group:wild-type`, `group:sick`); an image holds at most one value of each multi-value tag. A Study
  Manager adds any tag to an image, or to a listed folder, where it applies to every image in it and under it, and
  writes a description of each image. Every image carries `folder:<path>`, its folder's path from the listed folder
  down, given by the page and never edited. What a file holds, "2D · 3 channels" or "3D · 24 slices"
  (`req/shell/drive/stacks`), is not a tag. In Data Management the Tags box, below the Image box, edits the tags of the
  folder or image chosen, and an image's description: Enter adds a tag, a tag's × takes it off, and a folder's tags
  show on its images, dimmed, naming the folder they come from. Set by the owner on 2026-11-26: the naming is in words beside the tag,
  "from folder Day 1", not a tooltip alone, and each image's cell in the folder's grid or list shows its tags, those a folder gives it
  dashed. Tentative: a tag is written in lower case, words of
  letters and digits joined by hyphens, and a multi-value tag's name and value alike; `folder` is the page's own name
  and no tag may use it. Tentative: an image's own value of a multi-value tag wins over one a folder gives it, and a
  folder's over one the folder holding it gives. The tags and descriptions are written by the page into the study file in the study's root, under `tags`
  (`req/shell/study/one-file`), never on the images, and from there into the study index (`req/shell/data/index`), each
  image with the tags it carries, in one write; a study file the page did not make is left alone. Set by the owner on
  2026-12-08: the image open on the study page shows all its tags, and its owner adds and removes its own there too
  (`req/shell/data/annotations`).
  Test: `web-tests/test_study_index_page.py`, `web-tests/test_tags.py`, `web-tests/test_study_root.py`.
  </details>

- `req/shell/data/update-previews` Update previews makes the folder's previews for the images that lack one or changed, and keeps the rest.
  <details>

  Changed by the owner on 2026-12-16. A model saved since the folder's summary no longer counts as a preview out of
  date: Study Setup reads it by itself (`req/shell/extractions/summary`), and Update previews shows, and counts, only
  while a preview is missing or out of date. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Update previews writes the folder's
  previews file into that data folder itself, as `RaunTruth-previews.tiff` (`req/shell/drive/previews`), replacing the
  one there where the page made it, and names its id in the settings file in the same act; it makes no Previews folder
  and writes to none. The same press brings the folder's model summary up
  to date (`req/shell/extractions/summary`).

  Changed by the owner on 2026-12-15: the page is the only maker of previews, the computer-side previews tool
  retired. Update previews opens each image it makes a preview of as the study's viewer opens it, with the study's
  view settings and its channel order (`req/shell/image/open`), and keeps each channel 8-bit on the viewer's own scale
  (`req/shell/drive/previews`).

  Set by the owner on 2026-11-02. Under the folder's summary, Update previews is on while a TIFF or a cellSens image
  lacks a preview or has an out-of-date one. It downloads only those images, a cellSens image with its `.ets`, makes their previews in
  the browser (`req/shell/drive/previews`; a flat image at
  most 256 px a side, a stack at most 96 px and 24 slices), keeps every still-valid preview of a TIFF as it was,
  and writes the folder's previews file (`req/shell/drive/previews`) into the study root's `Previews` folder, made
  there when the root has none: a new file, or the page's own one replaced. Nothing is written into the data
  folder, which may be one no study participant can write to (set by the owner on 2026-11-10). A previews file the
  page did not make is left alone, and the page says to delete it in Drive to let the page manage it;
  deleting the page's own makes it start over. Test: `web-tests/test_data_mode_page.py`,
  `web-tests/test_previews_writer.py`.
  </details>

- `req/shell/dialogs/close-as-opened` A dialog closes with the mirror of the motion it opened with, and what makes room on the page folds open and shut.
  <details>

  Changed by the owner on 2026-12-07 (`req/setup/batch`, `req/setup/promote`): a run's results and the list of images
  newer than their ground truth are gone from Study Setup, and with them their folds; the bar of a selection's actions
  folds as before.

  Set by the owner on 2026-11-26, after the designers' walk found dialogs opening with a motion and closing in a cut,
  and content jumping wherever it made room. A modal dialog a press opened shrinks back toward that control as it
  closes, fading, in the time it took to grow (`req/shell/dialogs/open-from-button`); one nothing pressed open, and every
  dialog with animations off or reduced motion asked for, closes at once; so does one closed by its own primary action,
  what that action started being what the page shows next. A confirmation opens where it stands, never
  from the page's corner. What makes room for itself on the page folds open and folds shut over a fifth of a second,
  through one fold the page's parts share (a part marked `data-fold`): the opened image's details, the line under the
  choice of an analysis, the bar of a selection's actions and a run's results, the list of images newer than their
  ground truth; and a finished task draws in to its ticked line. Not folded yet, and still a cut: a details under its
  heading (Show how, an explanation), an inline confirmation, a correction leaving the sharing list, and, in Firefox and
  Safari, the dimmed backdrop behind a closing dialog, which those browsers draw only while the dialog is open (left so
  by the owner on 2026-11-28). The line
  saying the study's stage keeps its place from the start, so nothing below it is pushed.
  Edit History shrinks back into its bar as it hides. Grid and List change by one fading into the other. The
  button of the step to do
  shines three times and then rests, still the primary. With animations off or reduced motion asked for each of these
  happens at once. Test: `web-tests/test_dialog_motion_page.py`, `web-tests/test_fold_motion_page.py`.
  </details>

- `req/shell/dialogs/first-focus` Every dialog names where the keyboard starts as it opens: in its list, at the
  list's first control, where it has one; else in its first field; else on its primary action. Escape runs the
  cancel each dialog names, as a click on it would.
  <details>

  Set by the owner on 2026-12-20, after a dialog opened a second time lost the keyboard to the page (issue 1716):
  "When opening a popup dialog the target focus should be explicitly stated (and at the same time - 'esc' should also
  be defined on the default cancel operation)." A list starts the keyboard so the arrow keys scroll it at once, on the
  item chosen in it (the Resources dialog's tab), else its first; a list still filling starts it on the cancel, and it
  moves into the list as its first item comes, unless the person acted in the dialog. A start that is disabled or
  hidden as the dialog opens (Upload with nothing to send, the tag dialog's field when it takes a tag off, which the
  owner chose on 2026-12-20 over its Take off) gives it to the cancel. A primary that destroys something is the
  owner's call, dialog by dialog: a stage change starts on its move, back or forward. The start shows no tooltip until
  the person moves there, by key or pointer (the owner's call, the same day). Welcome and Sign in again have no
  cancel, each of their buttons acting, and refuse Escape. Each `<dialog>` says both in its markup (`data-starts`,
  `data-cancel`). Tests: `web-tests/test_dialog_focus_page.py`, `web-tests/test_image_dialog_page.py`.
  </details>

- `req/shell/dialogs/focus-kept` When the control holding the keyboard is redrawn, hidden, disabled or no longer a
  place for it (a list emptied so it no longer scrolls), the keyboard stays on the page. A control that lets the
  keyboard go while it is still there and usable leaves it on the page itself, in every browser.
  <details>

  Set by the owner on 2026-11-26 (issues 1101, 1107, 1108). A control can go while it has the keyboard:
  its list or tree redraws, it hides or disables itself, or its dialog closes with nothing on the page
  having opened it (the Welcome on arrival). The keyboard then goes to the control in its place (the
  redrawn one), else to the nearest one still there (the next control of its box or dialog, of the box
  around that, out to the page's first), never to the page's body. A click on nothing that takes the
  keyboard leaves it on the body, and the page keeps it there. Log Out on the "Sign-in expired" overlay, which reloads
  the page (`req/shell/account/sign-in-again`), leaves it on the avatar menu's button.
  Tests: `web-tests/test_dialog_focus_page.py`,
  `web-tests/test_welcome_page.py`, `web-tests/test_sign_in_again_focus_page.py`.
  </details>

- `req/shell/dialogs/focus-returns` When a dialog or menu closes, keyboard focus goes back to the control that opened it.
  <details>

  Set by the owner on 2026-11-23. Closing any modal dialog, the shell's or a study's, by its Close or
  Cancel, its ×, Escape or a choice in it, and closing any menu (Escape, a choice), puts the keyboard on
  the control that opened it, not on the page's body. Where that control is gone or hidden by then (a
  menu item whose menu closed, a button its list redrew), it goes to the one that leads back to it: the
  menu's own button, or the redrawn button in its place. One shared piece of the shell does this, so a
  new dialog or menu does it too. Test: `web-tests/test_dialog_focus_page.py`.
  </details>

- `req/shell/dialogs/open-from-button` A popup dialog a button opens grows out of that button.
  <details>

  Set by the owner on 2026-11-03. Every modal dialog on the page, the shell's and a study's, opened by
  a click on a button or a link (or the keyboard pressing one), grows from that button's place and size
  to its own in a fifth of a second, fading in, while its backdrop darkens. A dialog nothing pressed
  opens, the Welcome on arrival say, appears at once, as does every dialog with animations off
  (`req/shell/resources-dialog/animations`) or reduced motion asked for. Test:
  `web-tests/test_dialog_motion_page.py`.
  </details>

- `req/shell/drag/escape` Escape in the middle of any drag cancels it: what the drag changed goes back, and the rest of the press does nothing.
  <details>

  Set by the owner on 2026-11-15. Every drag on the page, the shell's and a study's, cancels on Escape
  pressed before the button is let go: a ground-truth handle, corner or lasso, the summary's mask lasso, the ruler, the left bar's width, the minimap, the image's pan and the 3D view's turn all go
  back to where they were when the press began. That Escape does nothing else, no dialog closes on it,
  and letting go afterwards is no click and no drop.
  Every drag goes through one wrapper, so a new one cancels the same way. Test:
  `web-tests/test_drag_escape_page.py`, `web-tests/test_drag_wrapper.py`; the mask's lasso,
  `web-tests/test_study_index_page.py`.
  </details>

- `req/shell/drag/hint` While something is dragged that is not a plain change of view, an Esc key shows over the
  keys legend.
  <details>

  Changed by the owner on 2026-12-30: "We can also use that layout to standardize the 'press esc to cancel'
  message into just
  showing an esc button on top of the buttons." The label at the page's bottom center is gone: an Esc key, its
  label Cancel,
  shows as the keys legend's top row (`req/shell/image/keys`) while a drag, or a gesture under way on the image
  (`req/shell/image/screen-layers`), can be cancelled. A click on it gives up the gesture, as the key does. What follows
  says when it shows.

  Set by the owner on 2026-11-16. It shows once the pointer pressed has moved, on every drag that Escape cancels
  (`req/shell/drag/escape`), and goes when the drag ends: released, cancelled or Escaped. A click that does not move
  shows nothing. Set by the owner on 2026-11-24: a drag that only changes the view, the image's pan, the 3D view's turn
  and pan, the minimap, shows no label, Escape cancelling it all the same. It sits above the status bar and takes no pointer. Test: `web-tests/test_drag_escape_page.py`.
  </details>

- `req/shell/drive/credentials` Signed in, the page reads Google Drive as the user, with their token alone; signed out, with the site's API key.
  <details>

  Set by the owner on 2026-11-06. Signed in, every Drive read the page makes (a folder's listing, a file's details,
  a download) carries the user's own Google token and never the site's API key, so a folder the user's account can
  see opens whether or not it is shared publicly, a shared drive's included, and one it cannot see is refused as
  Google refuses it. Signed out, the same reads carry the site's API key alone, and reach only what is shared as
  "Anyone with the link". A signed-in user whose token has run out is not read for with the key: the next click on
  a Drive control renews the token (`req/shell/drive/renewal`), and a read with none waits for the user to sign back
  in (`req/shell/account/sign-in-again`). Sign-in asks Google for read access
  to the user's Drive (`drive.readonly`) along with the rest (`req/shell/account/sign-in`); a token from before
  that, lacking it, is renewed on the next click on a Drive control. `drive.readonly` is a restricted scope: until
  Google verifies the site, Google shows an "unverified app" screen on signing in and lets in at most 100 new users
  (missingbulb/RaunTruth#803). Test: `web-tests/test_drive_reads.py`, and, of the page's own sign-in, `web-tests/test_drive_renewal_page.py`.
  </details>

- `req/shell/drive/dialog` Open Image picks an image by its tags from the study's index; a study bringing its own image browser shows that instead.
  <details>

  Accepted by the owner on 2026-12-31: a person may take the curved shade at the edge a list scrolls past for a smudge,
  and it stays, a common sign that there is more.

  Set by the owner on 2026-12-30. Where Drive refuses the signed-in account the study's folder, the dialog says
  "This study's images are not shared with name@lab.org. Ask a study owner for access.", naming the account; only a
  study that has no index reads that it has none yet. Test: `web-tests/test_study_members_page.py`.

  Changed by the owner on 2026-12-30. No row names an image's folder, not even for two images of one name or offline:
  their tags tell them apart, where the owner gave any. Test: `web-tests/test_image_dialog_page.py`.

  Changed by the owner on 2026-12-15, after the build was verified. The list is flat, sorted by name, with no group head
  (`req/shell/load/study-images`).

  Changed by the owner on 2026-12-15. The cards and their group heads are drawn by the module Study Setup's Images &
  Models draws its own with (`req/shell/image-cards`); what follows holds unchanged.

  Set by the owner on 2026-12-15: each row shows only what differs between a study's images, and reads as a card.
  Left, the thumbnail; beside it the image's tags, large and in the text's colour, wrapping onto as many lines as they
  take, and under them its name, small and dim (an image with no tags shows its name in the tags' place). Right, two
  lines: whether the image is kept on this device, then its size, the unit small beside the number and no decimals
  below 1 GB ("165 MB", "1.2 GB"); and under them, where either is known, how long since it was opened here, with a
  clock, and one model icon: a cube where the image has a model, a gold cube with a lock where its model is locked
  (`req/shell/extractions/lock`), its tooltip saying who last edited the model, where Drive says, and when. An image
  whose ground truth is wanted (`req/setup/batch`) draws the eye: its row shines as a step's button does when it is
  next (`req/shell/steps`), and a strip down its left edge reads "Wanted". Set by the owner on 2026-12-19: Wanted is
  drawn in the warning's amber, the strip, a faint tint and a frame, never in the blue a selected row takes, so a row
  that is both keeps the selection's fill inside the amber frame. The dialog no longer says what a file holds
  (2D, 3D, slices, channels): a study's images are alike in that. The rows' text is not selectable. Whether each image
  has a model is read by one batch request per open, a search of each image folder for its images' model files
  (approved by the owner on 2026-12-15). Test: `web-tests/test_image_dialog_page.py`.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1391), replacing the folder browsing and the pasted link of
  2026-11-04: the dialog, titled Open Image, lists the study index's images (`req/shell/load/study-images`), grouped by
  the study's grouping tag, with the study's tags as filter chips over the list; it has no folder trail, no folder rows
  and no link to paste. Each open reads the index file afresh, by the id the settings file gives
  (`req/shell/study/reads`; one request per open, approved by the owner on 2026-12-10), so an image indexed a moment
  ago is listed; where the settings file as last read names no index file, it is read again with the index, so an index
  built a moment ago is found. A study with a Drive root and no index yet lists nothing and says "This study has no image index
  yet: a study owner builds it in Study Setup." (owner, 2026-12-09); its recent images and the images kept on this
  device still open from the image selector. A study whose page brings an image browser of its own
  (`req/shell/study/sandbox/image-browser`: the Image Viewer's, `req/viewer/image-browser`) shows that in the
  dialog in place of the index's list, and the shell's index list is never drawn for it. A click only selects a row;
  Open (or a double click, or Enter) opens it. Each image row shows its size, a small colour thumbnail and, for one
  opened before in the study, how long since, as the image selector says it (`req/shell/load/selector`). Thumbnails are
  never read from Drive's files, which answers a burst of reads by refusing the browser for a while, the next image
  included: a TIFF's picture comes from its folder's previews file (`req/shell/drive/previews`); a study may ship
  ready-made thumbnails (its `thumbs`), fetched for the rows in view and the next 10 below them, more as the user
  scrolls; a row scrolled past before its turn is not fetched. Each thumbnail lands in its own row whatever order they
  arrive in. One fetched stays for the page's life: closing the dialog stops the rest, and reopening it shows those at
  once and fetches what the rows in view still lack. Test: `web-tests/test_drive_thumbs_page.py`. An image opened from
  Drive saves its own in the browser (the latest 100), shown from then on without a download; set by the owner on
  2026-11-17, it is kept as a JPEG in cache storage, not in the settings' storage (`req/shell/storage/manage`). The status bar's message
  says, while they load ("Thumbnails 3 of 10 · 1.2 MB"), how many have arrived and their size; once they are in, the
  message says again what it said before (set by the owner on 2026-11-05). It needs the site's Google API key, kept
  in the repository variable `GOOGLE_API_KEY` and written into `web/config.js` at deploy; without one the option is off
  (`web-tests/test_site_config.py`). Online, an image kept on this device carries the offline mark
  (`req/shell/offline/mark`). Offline, the dialog lists from the index this device last read, the latest five studies',
  an image not kept here greyed; with none read, it lists the images kept on this device (`req/shell/offline/default`).
  Set by the owner on 2026-11-30: each index is kept with whether it was read signed in, and signing out forgets those
  read signed in, and those kept with no word of how they were read, so a private study's images do not stay on show
  for whoever uses the device next; what the site's key read stays (`web-tests/test_drive_signed_out_listings_page.py`). Nothing else read
  from Drive is kept, apart from the image files Auto-save images keeps and the indexes Load read
  (`req/shell/storage/manage`, `req/shell/drive/kept-images`). Test: `web-tests/test_image_dialog_page.py`.
  </details>

- `req/shell/drive/kept-images` Images from Drive open again without a download.
  <details>

  Set by the owner on 2026-11-07, the Google Drive dialog holds neither Show thumbnails nor Auto-save images nor
  what they take on this device: both are in Settings (`req/shell/account/settings`), Auto-save images on at first and
  kept on this device, and Manage storage says what they take. While Auto-save images is on,
  an image downloaded from Drive is kept on this device. An image chosen in the image selector (`req/shell/load/selector`)
  opens from the copy kept here, with no call to Drive. One chosen from Drive itself, in the dialog's
  list or by its link, opens from the kept copy, whatever the checkbox says, only once its SHA-256
  matches the one Drive gives for the file now (from the folder's listing, or from the file's
  details for a link); otherwise it is downloaded: when the two differ (the file changed on Drive),
  and when Drive gives no SHA-256 or cannot be asked. A download replaces the kept copy while
  Auto-save images is on. Test: `web-tests/test_storage_page.py`, `web-tests/test_drive_cache_page.py`.
  </details>

- `req/shell/drive/outcomes` Every answer of the storage layer is one of a few outcomes, and every caller says what the page does for each one it can meet.
  <details>

  Set by the owner on 2026-12-16 (missingbulb/RaunTruth#1639). Drive, the sign-in or the
  network may change behind the page between two of its requests; the layer turns whatever the store answers into one
  of five outcomes, never an HTTP status: `ok` with what was asked; `missing`, the item is not there for this account
  (deleted, binned, or no longer shared with it), so the page stops trusting its id; `denied`, it is there and this
  account may not do that, with why (only a view, the sign-in's box unticked, not picked in Google's window, a file
  this page did not make, signed out); `changed`, a save that found the file changed since the page read it; and
  `unknown`, the store could not say now (offline, throttled, or a failure), which the page never shows as a no: a
  request Google refuses for one of its limits, which it answers as it does a forbidden one, is throttled. Each
  read or write answers only the outcomes it can meet, and a caller reaches the answer only by saying what it does for
  each of them, which the type check holds it to (`req/checks/types`). What no caller decides alone is the layer's:
  a run-out sign-in waits for the user to sign back in (`req/shell/account/sign-in-again`) and the request is then sent
  once more, a request the network drops ends at once, throttling is kept and counted once for every caller, and every
  page of a listing is read. A file in Drive's bin is `missing` where its details are read or it is listed, and to a save into it or into a binned
  folder, which reads the bin from Drive's answer to the save. A study's
  settings or model file the page holds the id of, whose name the page's lookup no longer finds (renamed in Drive), is
  asked for by that id once and met as `changed`, never written again beside it. Test:
  `web-tests/test_store_contract.py`, `web-tests/test_store_matrix.py`.
  </details>

- `req/shell/drive/previews` A folder's previews file gives every image it covers a preview at once, a stack turning on hover.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). A study's previews file is
  `RaunTruth-previews.tiff` in each data folder that holds images, beside them, and the settings file names it by id,
  per data folder, so it is read at once with everything else the settings file names (`req/shell/study/reads`); a
  file named `rauntruth-previews.tiff` is the same thing, the name compared without regard to letter case. The root's
  Previews folder and its `<folder id>.tiff` files are no longer read; the owner has removed them. The previews file is never listed as an image
  (`req/shell/data/hidden-files`). Beside the file's id the settings file holds its SHA-256 (`preview_shas`, by the
  file's id), written by Update previews in the same act and, for a file a listing showed, by the next ordinary write,
  so a page that lists no folder knows its kept copy without downloading the file again; a named file Drive holds no
  longer is no previews, with no warning.

  A data folder's previews file is `<folder id>.tiff` in the `Previews` folder of the study's root, named by the
  data folder's id so that renaming or moving the folder keeps its previews (set by the owner on 2026-11-10; a
  `rauntruth-previews.tiff` inside a data folder, where previews were kept before, is no longer read). The
  `Previews` folder is found in the root's listing the page already reads, and listed once a visit at most.
  The file is made by Update previews (`req/shell/data/update-previews`): a multi-page TIFF, its pages
  deflate-compressed, whose first page's description is a JSON index (version 3) naming each image, its SHA-256,
  its pages and what the file says of each channel (its name and colour). Changed by the owner on 2026-12-15: a preview
  follows the study's channel settings (`req/shell/channels/rows`, `req/setup/settings/view-defaults`) as the viewer
  does, drawn with them each time it is shown, so changing them needs no new preview: a hidden channel is not drawn,
  each other in the study's colour (else the file's, else its place's) between its black and white points. Changed by the
  owner on 2026-12-20: a stack's preview draws a channel coloured by depth (its `depth`, `req/shell/channels/rows`) in
  its depth palette as the 3D view does, each point of the picture in the palette's colour at the depth of the
  brightest point behind it, a channel whose `depth` names no palette taking one no other channel has. So each
  channel is kept apart, in the file's channel order and 8-bit on the viewer's own scale, the one the black and
  white points are set on: a flat image has one page per channel; a stack has a mini-volume, one page per
  slice and channel, each slice the brightest of its group. An image in a file of an older version has no
  preview, Update previews making it again (where before, set by the owner on 2026-12-09, a flat image had one
  colour page and a stack's channels came in the file's own colours). TIFFs and cellSens images have one, a cellSens image's SHA-256 its `.vsi`'s (set by the owner on
  2026-12-09: a study's cellSens images had no previews); a photo is shown by Drive's own small picture of it, and a
  picture of one in an older file is ignored (set by the owner on 2026-11-10). The dialog never lists the file; when a folder has one it downloads it at
  once, in one request, and keeps it in the browser until Drive gives the file a different SHA-256.
  An image the index names with the SHA-256 Drive gives for it now shows its preview and, a TIFF, what it
  holds (`req/shell/drive/stacks`; a PNG or JPEG shows no 2D or channel tags) with no read of its own: a flat image's colour picture, a stack's mini-volume drawn
  turned a little, its channels as the study's settings draw them, and turning while the pointer is over its row. A stack's
  mini-volume is as deep, for its width, as the stack is: its slices' spacing over its pixels' width, the file's
  spacing first and the study's (its study file's z-step, `req/setup/z-step`) when the file gives none, the slices as far apart as the pixels
  are wide while either is unknown (set by the owner on 2026-11-27: a study's stacks' previews did not look
  their z-step apart). So the index records each stack's width in pixels and its pixels' width in µm.
  An image the index lacks, or names with another SHA-256 (it changed since the file was made), is
  read as without the file (`req/shell/drive/dialog`, `req/shell/drive/stacks`). The download waits, like every other, while Drive
  throttles the site (`req/shell/drive/throttle`). Manage storage counts each folder's file with its study's thumbnails. Test:
  `web-tests/test_drive_previews_page.py`, `web-tests/test_previews_writer.py`, `web-tests/test_study_root.py`, `web-tests/test_data_mode_page.py`, `web-tests/test_study_settings_page.py`, `web-tests/test_stack_picture_page.py`.
  </details>

- `req/shell/drive/renewal` Any click that reads Google Drive renews a run-out sign-in and carries on with the new token; a click in the token's last ten minutes renews it early.
  <details>

  Set by the owner on 2026-11-10. Google gives a new token only within the user's own click or key press
  (`req/shell/account/sign-in`). So, signed in, a Drive read the user's click starts, from any control (a Drive button,
  a folder or image in Data Management, Update previews, an offline download, a ground-truth save), renews a token
  that has run out, silently for the same user, waits for Google's answer and goes on with the new token: one click
  does what it was for, never "press again". In the token's last ten minutes such a click renews it too, the read
  going on at once with the token it still has. Google is asked once however many reads the click starts. A read
  with no click behind it opens nothing and, with the token run out, waits for the user to sign back in, as does one
  whose click Google's window answered with no token (`req/shell/account/sign-in-again`, changed by the owner on
  2026-12-15). Offline, no click asks Google: its window could show only the
  browser's offline page (owner, 2026-11-29). Test: `web-tests/test_drive_renewal_page.py`.
  </details>

- `req/shell/drive/save-check` After a save, the file's version says whether someone else saved it at the same moment,
  and what then happens is set for each file.
  <details>

  Set by the owner on 2026-12-30: "switch to immediate update and check if the version moved more than expected, and
  deal with that flow. A majority of use cases is a single-user per study". Google Drive's answer to a write carries
  the file's version. Up by one from what the page last saw, the save was alone, and nothing more is asked. Up by
  more, Drive's past versions of the file are listed: the revision before the save the one it was made from, nothing was
  saved between, only the file's details changed; else someone saved, and it is dealt with.

  A storage system that refuses a write made from an older revision is handed that revision with each save instead,
  and one it refuses is the clash. The storage layer hides which of the two a system does. Set by the owner on
  2026-12-30: "Use the refusal but the storage system API should help Consumer code. To ignore the difference between
  the storage systems. That's a goal for the abstraction."

  By file, as the owner approved it:

  - **Tags, folders, locks, requests for a model, marked areas**: written first, from the copy the page holds, with
    nothing read. On a clash the other's version is downloaded from Drive and the one change made on it. A
    change that finds nothing to do in the copy reads the file before it says so.
  - **A folder's previews, its model summary**: written, then checked; on a clash made again from the folder as it is.
  - **One of a study's settings** (its name, a channel's colour, a drawing style): written first, as a tag is. On a
    clash it is made again beside what the other changed; where they changed the same setting, theirs stands and the
    person is told. A list, as the channels are, is one setting, so that no change in it is undone unseen. The file is
    read first where the page's copy of it does not hold what the person saw. Set by the owner on 2026-12-30: "Why not
    optimistically write the setting, and in case of a problem, load the previous version and apply that single
    setting again? [...] this is a common action and a small change, so it's solvable and valuable at the same time."
  - **A study's stage, an image's description**: read before the write, as before, and checked after
    it. Where the other changed the same value, theirs stands in the file and the person is told; where they changed
    something else in the file, both stay.
  - **A model**: read before the write, never checked after it, and never merged. Changed by the owner on 2026-12-30:
    "start with a read, make sure the user can update, and then send the update. And if there's a problem with same
    second update, then last one wins. Don't merge the files." (`req/shell/extractions/save-safe`)

  A study's settings, index and areas files say, under `made_from`, which revision they were made from, so that every
  device reads from Drive's past versions alone which saves count: one that was made from the last that counts. The edit
  history the app keeps inside a model is another thing, and no save reads or joins it. A file changed by
  another program, or by a page of before this one, counts as it is: the words of `made_from` hold a sum of the file
  they were written with, and say nothing of another. Whoever's does
  not makes its own change again, so each device answers for its own change and no two repair the same one. Before a
  write the page notes on the device the file's and the revision's ids, and nothing of what is saved; a tab closed
  before its check is thus finished by the next study page opened there for someone who may save. A save made over and
  over beside others' gives up after twelve times, and says so. How far each version moved past one is in the console,
  so that real use shows how often Google moves it by more with no one else saving. The two calls this adds, a file's
  list of revisions and one revision's download, go out only then and for a save cut short (approved by the owner on
  2026-12-30). Test: `web-tests/test_saves_crossing.py`, `web-tests/test_saves_checked.py`,
  `web-tests/test_saves_meeting.py`.
  </details>
- `req/shell/drive/save-policy` Every save says what it does with a file edited elsewhere since the page read it.
  <details>

  Set by the owner on 2026-12-30: "I want this decision on read-before-write to be a decision every consumer of
  the API to decide", and no save fetches a newer version and applies its changes over it as a rule. Whoever
  asks for a save names one policy (`web/formats/save_policy.js`), with no default: a save that names none fails
  the type check and the census of `req/checks/store-matrix`.

  - **Refuse**, the policy wherever a value a person saw is replaced: nothing is kept where the file no
    longer holds what they saw, and the page says so; the caller says whether the file is read before the write or,
    for one of a study's settings, looked into after it. A study's settings and its stage, an image's description,
    and a model, which is never merged (`req/shell/extractions/save-safe`).
  - **Reapply**, only for a change that names one thing (a tag, a folder, an area, a lock, a request for a
    model) and is right whatever else the file holds: made to the page's own copy of the file, and made again on
    another's save where the check after the write finds one (`req/shell/drive/save-check`).
  - **Rebuild**, for a file made whole from others: the study index, a folder's previews, a folder's model
    summary.
  - **Override**, written over whatever is there, only in a file the owner allows, listed with their word under
    `overrides` in `web-tests/store_matrix.json`: the user's own settings ("just override", as it is the same
    person), and a model once the person asked says so.

  A description refused is told with the one the study holds, and what was typed stays in its field; changed
  again, it is saved over that one. A new study's file is never written over one made in its root meanwhile.
  Google Drive offers no write that depends on what a file holds, so an edit that lands between a save's read
  and its write is found after it (`req/shell/drive/save-check`). Every change that is reapplied is tested against
  every other: a device whose copy is out of date leaves in the files what one that read them afresh would. Where a
  save does read first, its reads (the root's listing, the settings and the index file, or the look for an areas file
  and its text) are sent together where the visit knows the files.
  Test: `web-tests/test_saves_meeting.py`, `web-tests/test_study_root.py`,
  `web-tests/test_image_areas.py`, `web-tests/test_store_census.py`, `web-tests/test_data_mode_page.py`.
  </details>

- `req/shell/drive/stacks` A stack opened from Drive shows in 3D in the dialog's thumbnail.
  <details>

  Changed by the owner on 2026-12-15 (`req/shell/drive/dialog`): the dialog no longer says what a file holds, and
  reads no file's first 64 KB for it; a stack's thumbnail is still the small 3D picture below. What follows is the
  requirement before it, kept for the record.

  Each TIFF row in the Google Drive dialog says what the file holds, "3D · 24 slices" for a stack
  ("3D · 30 slices · 2 channels" when it has more than one channel) and "2D · 3 channels" for a flat
  image, read from the file's first 64 KB (its ImageJ header), for the
  rows in view and the next 10 as the thumbnails are (`req/shell/drive/dialog`).
  What each file holds is remembered in the browser, so it is read once. A file whose header says
  neither shows nothing. When a stack is opened from Drive, its thumbnail is a small 3D picture of
  the whole stack, turned a little to show its depth, as deep as `req/shell/drive/previews` draws a stack's mini-volume, its channels in their own colours (two in green
  and magenta), drawn from the file the page already has with
  no further download; a flat image's stays the one `req/shell/drive/dialog` describes. Test:
  `web-tests/test_drive_shapes_page.py`.
  </details>

- `req/shell/drive/storage` Every read and write of a study's files and images goes through one storage layer, which decides where each comes from; only a real request reaches Drive.
  <details>

  Set by the owner on 2026-12-10. One storage layer (`web/storage/storage.js`) is the page's only way to the study's
  files, images included, and one file under it (`web/storage/systems/drive.js`) alone talks to Google Drive, the file the tests
  fake Drive's answers for. The sign-in and the user's own settings file are another provider, not this layer
  (`req/shell/account/sign-in`), though that file is kept in Drive. The layer decides, per kind of file, where an answer
  comes from:

  - What Drive said is kept in memory for the visit: a folder's listing, a file's details, a study file's contents
    (the settings, index and model files and summaries). Reading again in the same visit sends nothing; reloading the
    page forgets it all, so a reload reads Drive afresh. Signing in or out forgets it too, and so does coming back online.
  - A write the page makes updates what the layer keeps: the file's new contents, and the listing of the folder it
    is in, read again when next asked. Nothing is read back after a write to learn what was written.
  - A save of the study's files reads them afresh first, as another manager may have changed them, and merges into
    what it finds (`req/shell/study/one-file`). Saves asked for while one is under way go out together, as one more
    write, not one each.
  - Two reads of the same thing at once share one request.
  - An image is kept on this device once downloaded, while Auto-save images is on, which it is at first
    (`req/shell/drive/kept-images`); a folder's previews file is kept on this device while Drive gives it the same SHA-256
    (`req/shell/drive/previews`); and offline, these kept copies are the layer's to answer from.
  - A read the requirements ask to be made afresh asks Drive whatever the layer keeps: Open Image's read of the study
    index (`req/shell/drive/dialog`), and a press that checks what the person changed in Drive (Study Setup's Check
    and Results, the sharing check, Add my Study's check).

  The status bar's Drive logo turns only while a request is out to Drive (`req/shell/status-bar/calls`): a read the
  layer answers from memory or this device shows nothing. Test: `web-tests/test_drive_storage_page.py`,
  `web-tests/test_study_root.py`.
  </details>

- `req/shell/drive/systems` A study is on the storage system its root link belongs to; Google Drive is the first.
  <details>

  Set by the owner on 2026-12-30, before Dropbox is added.
  Each system answers one contract (`web/storage/store_contract.d.ts`) and is listed in one place
  (`web/storage/systems/list.js`); a link says which system it belongs to, and so does an image's source. Each
  has a storage layer, a throttling wait and kept answers of its own. The user's settings and sign-in are no
  storage system's (`req/shell/account/settings-apart`).

  A study lives in one system. Everything a page asks for its study goes to that study's system
  (`web/storage/study_store.js`), and a study of another system chosen in the switcher comes in on a page
  loaded anew, so one page never serves two. The site lists studies of every system: the switcher asks each
  study's own system about it, and only that one.

  The owner asked that each system "answer a few questions about those limitations and throttlings": the
  contract holds them as `facts`: what someone not signed in may do, whose allowance a listing, a download and a
  write use up, how a refusal is told, how long to wait and what stops meanwhile, and how names, ids and writes
  behave. Each answer says where it comes from and on what day, or that it is not known, with the cautious
  answer the page goes by. A question left unanswered fails the type check. Test:
  `web-tests/test_storage_systems.py`. Check: `storage-system-behind-registry`.
  </details>

- `req/shell/drive/throttle` When Google throttles the site's Drive downloads, the Drive dialog says so and waits 15 minutes.
  <details>

  Google answers a burst of downloads by refusing the site's for a while, with no word the page
  can read, so the page knows it by a download failing while Drive still answers for the same
  file's details (a failure where both fail is shown as the error it is). From then on, for 15
  minutes, the Drive dialog shows a large notice, "Google is throttling this site's downloads. Try
  again in 15 minutes.", with a red countdown from 15:00, and makes no call to Drive: its link, Go,
  Open, the list, its thumbnails and its search for models all wait. The wait is kept in the browser, so reloading
  the page does not end it. An image kept on this device (`req/shell/drive/kept-images`) still opens, from the device. When
  the countdown ends, the notice goes and the dialog lists its link again. Test:
  `web-tests/test_drive_throttle_page.py`, and, of telling throttling from another failure, `web-tests/test_drive_reads.py`.
  </details>

- `req/shell/drive/traffic` What a visit asks of a study's storage system is counted for each system side by side,
  and nothing is asked twice without a reason.
  <details>

  Set by the owner on 2026-12-30: "There needs to be a way to examine that our storage access patterns fit all of the
  storage systems." One visit, from opening a study to its Study Setup, is made on a study in each system;
  `web-tests/store_traffic.json` says the most requests each step may make there, and the reason for each read asked
  again with nothing written between. A system where one listing answers several questions answers those of one act of
  the person's from it, but a read that must see what is there now. The systems' fakes turn away a request the
  site was not approved to make. Test: `web-tests/test_store_traffic.py`.
  </details>

- `req/shell/dropbox` A study, and an image opened by its link, may be in Dropbox as well as in Google Drive.
  <details>

  Set by the owner on 2026-12-30. A study lives in one storage system alone, the one its root's link belongs to
  (`req/shell/drive/systems`), and is opened by the sign-in of that system's company
  (`req/shell/dropbox/sign-in`). What the page does for a study is the same in both: the store answers for
  what differs. Dropbox says a file's contents by a sum of its own, so a file's SHA-256 is told once this device
  has read it. It refuses a save made from an older file, and a second file of one name; the page then does the
  person's change again on what the file holds now (`req/shell/drive/save-check`), which nobody sees. Test:
  `web-tests/test_store_contract.py`, `web-tests/test_dropbox_store.py`.
  </details>

- `req/shell/dropbox/checksums` The study index keeps the SHA-256 of each image the page has read.
  <details>

  Set by the owner on 2026-12-30. An image's address, its marks and its model go by its SHA-256, which Dropbox
  does not say. Study Setup writes it in the study index when it reads an image to make its preview, and when it
  reads a model saved since its image last changed, which names it; it stays there while the file is unchanged,
  for a device that read none of them too. An image nobody has read has no address yet. Test:
  `web-tests/test_dropbox_setup_saga.py`.
  </details>

- `req/shell/dropbox/pictures` A photo in Dropbox shows Dropbox's small picture of it.
  <details>

  Set by the owner on 2026-12-30: asked for the images in view and the next 10, more as the list scrolls, in a
  folder's list and in Study Setup's Images & Models, each once a visit. A TIFF's comes from its folder's
  previews file, as in Drive (`req/shell/drive/previews`). Test: `web-tests/test_dropbox_setup_saga.py`,
  `studies/viewer/web-tests/test_stores_link.py`.
  </details>

- `req/shell/dropbox/sharing` A Fix closes or opens a Dropbox study folder's link.
  <details>

  Set by the owner on 2026-12-31. Study Setup's Fix and Add my Study's change whom the link lets in, on the
  owner's press and, in Study Setup, their confirmation: anyone, or the people invited alone. What is under the
  root has no link of its own there, so before Review a Dropbox study's images are read by its named people alone,
  where a Drive study's data folders are open by link (`req/setup/sharing-check`). Dropbox lets no one change what
  a link once made allows, so a link that may edit is changed at Dropbox, the page saying so. Someone who signed in
  before the site asked to change sharing signs in once more. Test: `web-tests/test_dropbox_setup_saga.py`,
  `web-tests/test_dropbox_store.py`, `web-tests/test_study_request_dropbox.py`.
  </details>

- `req/shell/dropbox/sign-in` A person may sign in with Dropbox in place of Google, for their studies and settings.
  <details>

  Set by the owner on 2026-12-31, in place of the connection beside Google's sign-in of 2026-12-30. One sign-in at a
  time brings its own storage: signed in with Dropbox, the studies listed are Dropbox's, and a Drive study opens as
  for anyone with its link. Dropbox answers nobody unknown, a public link's reader included, so a study kept there says
  so: opened signed out, it offers Sign in with Dropbox, and signed in with Google, Switch Account to Dropbox,
  naming whose place it takes;
  taken, the study comes in at once, and put aside, it is asked for again by the next click that needs it. The window
  opens in the person's click, comes back to `rauntruth.com/connected`, which hands its answer to the page,
  and closes. The
  sign-in lasts about four hours, and the page then asks for a click (`req/shell/account/sign-in-again`). The person's
  settings are one file in their own Dropbox, `Apps/RaunTruth/rauntruth-settings.json`, where they can see it; one they
  break is met as one that says nothing. Test: `web-tests/test_dropbox_study_saga.py`,
  `web-tests/test_settings_question.py`.
  </details>

- `req/shell/extractions/file` An extraction is one file about one image, by its SHA-256: the model, the runs that made it with the version of each, and the manual actions, who made it and when.
  <details>

  Set by the owner on 2026-11-21 (WP4 of `dev/requirements/study-stages-spec.md`). Every annotation of an image, a person's
  or a batch run's, is the same kind of file in one store: the study's model as its `document` gives it, one more key,
  `history` (`req/shell/ground-truth/history-file`), holding the actions in force, and `tagger`, `created` and `image`.
  `image` is the study's block about the image, to which save adds its name, SHA-256 and source; the hash that checks a
  file against its history leaves it out, and a stored file the log starts from keeps it, so a study's calibration
  there survives (set by the owner on 2026-11-30, #1208). Changed by the owner on 2026-12-08
  ([the model-format design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-format)): the file is one envelope, the shell's, its keys in this order:
  `format` (`rauntruth-model/2`), `study` (the study's id and its model's version, `<id>/<n>`), `image`, `model` (the
  study's document, and nothing of the shell's), `history` and `snapshots` (`req/shell/ground-truth/history-file`).
  `tagger` and `created` are no longer written: who saved a model and when is its history's last action. One function
  writes every file, each item of the model and each action on a line of its own, so a file nobody changed is written
  as the same bytes and one edit changes the lines it is about. A file whose `format` is an envelope of a later major is
  refused, never written over. Changed by the owner on 2026-12-13, every model file in every study's store having been
  read as an envelope: a file that is no envelope, one of before it with the study's keys and the shell's side by side
  among them, is refused as the page refuses any file it cannot read, in the store, a draft or a file of this computer;
  the files of before it are no longer read. A `run` action records `version`, `{site, code}`: the site's version string and a hash of the
  study's Python as the release's offline list names its files (the page reads it from the list it fetches to find the
  study's modules, so no call is added). A file written before has no `version`: it loads
  as before, its run's version is unknown, and none is guessed. Tests: `web-tests/test_truth_actions.py`,
  `web-tests/test_python_files.py`, `web-tests/test_model_to_lock_saga.py`.
  </details>

- `req/shell/extractions/layout` Each image's model is `<stem>_model.json` beside the image in its data folder; the Analysis folder of before, with its `Runs` and `Earlier`, is no longer read.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). A study has no Analysis folder. Each
  image's model sits beside the image, in the image's own folder, as `<stem>_model.json`, the image's name without its
  extension (`req/shell/extractions/model`). The page no longer reads the Analysis folder, its `Runs` or its
  `Earlier`, or any subfolder of before, and nothing on the page lists, counts or loads from them. Test:
  `web-tests/test_truth_folders.py`, `web-tests/test_model_to_lock_saga.py`.
  </details>

- `req/shell/extractions/list` An image opening asks the store once whether it holds the image's model, so Load Common Model shows only where it does; the page lists no Analysis Files.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The one request as an image opens
  asks the image's own folder for `<stem>_model.json` by name; nothing else is asked for, and no other folder. Test:
  `web-tests/test_model_to_lock_saga.py`, `web-tests/test_tagger_saga.py`, `web-tests/test_truth_folders.py`.

  Changed by the owner on 2026-11-30 (`req/shell/annotate/choice`): Load Common Model loads the image's model directly, with
  no dialog; the list of an image's Analysis Files, and loading one of them, are gone. What follows is the list as it was.

  Changed by the owner on 2026-11-29 (`req/shell/extractions/layout`): the one request as an image opens asks the extractions
  folder for the image's model, its subfolder of before and `Runs` by name, and Load's press lists the subfolder and `Runs`
  where they are. What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-11-25, who allowed one request as an image opens: as an image from the store opens, signed
  in and online, the page asks the store once, in one request, whether the extractions folder holds the image's
  subfolder: a listing of that folder narrowed to the subfolder's name and to folders. Drive answers no query reaching
  two levels down, so the files themselves cannot be had in that one request. Load is on where the subfolder is there.
  Load's press lists the subfolder, one listing, with the study file read afresh for its marks, and its dialog shows
  what that found; a subfolder found to hold nothing to list turns Load off, saying so. Starting to annotate looks for
  the user's own file (`req/shell/ground-truth/draft-offer`) in that same subfolder: one listing, none where Load's
  press already made it, and none at all where the image has no subfolder. Nothing of it is kept between openings.
  Signed out, the store is not asked as an image opens: Load stays on and asks at its press, as it did. An image from
  this computer, or one opened offline, has Load off, saying why.

  Set by the owner on 2026-11-21. Load annotation from Drive (`req/shell/annotate/choice`) lists, from the
  extractions folder's listing and the image's subfolder's, two in all and no file read, every extraction of the image:
  the user's own first ("Yours"), then those the study file marks GT or official (`req/shell/study/one-file`, a mark
  names its extraction by file id and follows that file's latest content), then the others, folded under "Others". A
  member (whoever Drive lets read the study's root, `req/shell/study/members`) sees each labelled "by hand" or by the
  algorithm and version that ran, from its file's name, never by a person, since the name holds only a hash; the mark is
  added to the label ("by hand · GT"). The click
  on a row reads that one file and shows it read-only; **Edit this annotation** enters annotation mode on it, and the
  next Save writes the user's own extraction with `base`, the id of the file it was edited from, leaving that file
  unchanged. Tests: `web-tests/test_tagger_saga.py`, `web-tests/test_model_to_lock_saga.py`,
  `web-tests/test_truth_folders.py`.

  Set by the owner on 2026-11-28, after a tagger's three Analysis Files, saved before 2026-11-23 as `gt_<email>.json`,
  listed as none. A file of that older name is read as that person's, the key of its email as for `x_<key>.json`, labelled
  the same and never by the email; where the person also has an `x_` file the older one is passed over, so a save after it
  lists one file, not two. Saving still writes the `x_` file only. Test: `web-tests/test_truth_folders.py`.
  </details>

- `req/shell/extractions/lock` The study's owner locks an image's model, saying it is correct: a locked model can't be updated, only locked models count as ground truth, and a lock icon shows wherever the page shows a locked model.
  <details>

  Set by the owner on 2026-12-07, merging the GT and official marks (`req/setup/marks`) into one lock. The study file's
  marks are `marks: {<image's SHA-256>: {locked: {file, by, sha256}}}`: the model's Drive id, the email of the owner who
  locked it and the model file's SHA-256 as it was locked (`req/shell/study/one-file`). An image's marks hold its lock alone: any other key is read by neither
  the page nor the lab, and the next save drops it (set by the owner on 2026-12-13). Locking is not a setting; every study works this way. Beside Update Common Model, on
  the study's own page, a lock icon button locks the image's common model (`req/shell/extractions/model`) or unlocks it,
  for the study's owner (whoever Drive lets write the root), one write merged into the study file as it is now; the
  owner may lock a model whose ground-truth tasks are not all done. Anyone else sees the closed lock, disabled, where the
  model is locked. A (?) beside it says: "Locking the model says it is correct. A locked model can't be updated, and only
  locked models count as ground truth in the lab and in the study's results. The study's owner locks and unlocks it."
  While the model is locked Update Common Model is disabled, its tooltip saying the study's owner locked it; an Upload
  that finds the model locked in the study file writes nothing and says so, and a save waiting on the device
  (`req/shell/annotate/survives`) for a locked model is not uploaded, kept on the device, the status line saying why. The
  lab scores the locked models alone (`req/lab/gt-marks`) and Study Setup's Results read them
  (`req/setup/results`).

  The lock icon shows wherever the page marks a locked model: on Load Common Model's corner, its tooltip adding "locked
  by the study's owner" (`req/shell/annotate/choice`); on an image's cell in Study Setup's folder view, and the folder's
  sums counting "With a locked model" (`req/shell/data/folder`); on the locked row of Study Setup's Analysis Files
  (`req/setup/marks`); and as the tag of the image's row in Load study images (`req/shell/extractions/marks-shown`).

  **Tentative**: locking opens in the stages marking did, Develop and Analyze (`req/shell/study/stage`), the lock's
  button not shown to the owner in Setup, Review and Public. **Tentative**: the button's tooltips ("Lock the model",
  "Unlock the model", "The model is locked by the study's owner") and the status lines "Locked the model of <image>."
  and "Unlocked the model of <image>.".

  Set by the owner on 2026-12-08: a locked model is "ok to use for algorithmic improvements, algorithm rating, and
  published study results", so the lab scores it whatever tagging task it left undone (`req/lab/gt-tasks-done`). Nobody
  can try to update a locked model: Update Common Model is disabled, and the upload never opens however it is reached,
  the status line saying "Not uploaded: the study owner locked this model"; a lock set between
  opening the upload and sending it gets the same line in the upload. Tests: `web-tests/test_truth_folders.py`,
  `web-tests/test_model_to_lock_saga.py`, `web-tests/test_model_lock_page.py`.

  Changed by the owner on 2026-12-15: a lock promises the content the owner saw. The lock also records the model
  file's SHA-256 as the store gave it when the owner locked it, `{locked: {file, by, sha256}}`, from the image's model
  listing the page already holds, else from one lookup of the model's name in its folder; where the store gives no
  SHA-256 the lock holds none. A lock without `sha256`, as every lock before this change, names its file alone and
  keeps working as it did. Every upload of a model, the Upload dialog's and a save waiting on the device, reads the
  study file afresh just before it writes, one request for that file alone, so a lock set since the page read the
  study file, from another page or another device, refuses the save as a lock read at load does; that same read
  gives the stage that says whether an upload after the freeze counts (`req/setup/promote`), which the page no longer
  reads again after the upload. Any save of the page keeps the `sha256` of every lock it does not change. The lab
  refuses a lock whose file no longer has the SHA-256 the lock recorded, saying the model changed since it was locked
  (`req/lab/gt-marks`). Tests: `web-tests/test_study_root.py`, `web-tests/test_model_to_lock_saga.py`,
  `lab/tests/test_lab.py`.
  </details>

- `req/shell/extractions/marks-shown` Load study images shows, per image, a lock where its model is locked, else whether you saved its model from this device, else whether ground truth is wanted.
  <details>

  Changed by the owner on 2026-12-15 (`req/shell/drive/dialog`): in Open Image, an image's model and its lock are one
  icon, shown for every image that has a model, and ground truth wanted marks the whole row; the image selector's
  recents keep their tag as below.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Whether an image has a model is read
  from its folder's listing, a file named `<stem>_model.json` beside it (`req/shell/extractions/layout`).
  Whether ground truth is wanted is read
  from the image's entry in the study index, where a request is kept (`req/setup/batch`). Test: `web-tests/test_gt_drive_page.py`.

  Changed by the owner on 2026-12-08: the lock is gold, wherever it shows (`req/shell/extractions/lock`), and the image
  selector's recents draw each one's tag at once, as this device last read it, the study file then read again to
  correct it. Test: `web-tests/test_model_to_lock_saga.py`, `web-tests/test_model_lock_page.py`.

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`): GT and official marks are gone, so an image's tag
  is the lock icon where its model is locked, its tooltip "Its model is locked by the study's owner"; else "yours:
  saved" where this device saved its model; else "GT wanted" where its Needs GT marker is. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): the dialog's
  line counting what is yours and what another's is marked is gone with the marks. What follows is the requirement
  before it, kept for the record.

  Set by the owner on 2026-11-21. Each image's row in the Drive dialog and the image selector's recents carries a tag
  read from the study file's marks (`req/shell/study/one-file`) and this device's record of the images it saved:
  "yours: saved", "yours: GT" or "yours: official" (a mark whose extraction is the user's own), and "GT marked" or
  "official marked" for a mark on another's extraction, joined by " · "; an image none of them touch keeps "GT wanted"
  where its Needs GT marker is (`req/shell/data/folder`). One line of the dialog counts them: "Yours: 2 saved, 1 GT. 1
  with another's marked." Tentative: "saved" is known from this device's record, not from Drive, which would take a
  listing of every image's subfolder; an extraction saved from another device shows as saved here once it is saved or
  marked here. Tests: `web-tests/test_study_index_page.py`, `web-tests/test_gt_drive_page.py`,
  `web-tests/test_model_to_lock_saga.py`.
  </details>

- `req/shell/extractions/migration` Retired: the move to models beside their images is made, and no tool proposes it.
  <details>

  Retired by the owner on 2026-12-13, every study's storage having moved: the tool that listed what to move by hand is gone.
  </details>

- `req/shell/extractions/model` Each image has one model, `<stem>_model.json` beside the image in its folder, the same file for everyone, which every Upload adds to.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The model is `<stem>_model.json` in
  the image's own folder, beside the image, the same file for everyone; it is found by that name there and by nothing
  else. Test: `web-tests/test_truth_folders.py`, `web-tests/test_model_to_lock_saga.py`,
  `web-tests/test_image_names.py`.
  </details>

- `req/shell/extractions/outsiders` Retired with the list (`req/shell/extractions/list`): someone who is not a member loads the common model like anyone, its line naming no one.
  <details>

  Retired by the owner on 2026-11-30 with the list of Analysis Files. What follows is how the list was for them.

  Set by the owner on 2026-11-26, after the walk: someone signed in who is not a member is listed their own file too,
  first, as Yours, so that what they uploaded can be opened again; nobody else's unmarked file is listed to them. The
  requests are the ones made before: the one as the image opens and the one listing at the press.

  Set by the owner on 2026-11-21. Signed out, or signed in with an account that cannot read the study's root, the
  list of an image's extractions (`req/shell/extractions/list`) holds the marked extractions alone, each labelled by
  the algorithm and version that ran or "by hand", with the mark ("by hand · GT"), and no email anywhere in it or in the
  line that follows a click. Files are named by a hash of their author's email (owner, 2026-11-22), so listing the
  link-shared folder names no one; the email stays inside each file, which anyone with the folder's link can open. Tests:
  `web-tests/test_model_to_lock_saga.py`, `web-tests/test_truth_folders.py`.
  </details>

- `req/shell/extractions/save` Upload writes the image's one model beside the image in its folder, keeping Drive's old revision; Download Analysis saves it as a file; a count says how many images wait to upload.
  <details>

  Changed by the owner on 2026-12-29: handing in has one name. Update Common Model opens a dialog of that title, whose
  button is Update; it says "Saves your model as the common model of <image>, beside it in its folder", and "adding to
  the one there" where the page knows of one; then the dialog and the status line say "Updated the common model of
  <image>.". Not written, it says "The common model was not updated" and why. A model waiting on the device, and one
  refused before the dialog, are still said to be uploaded or not. Test: `web-tests/test_model_to_lock_saga.py`.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Update Common Model writes
  `<stem>_model.json` into the image's own folder, which Drive must let the person write (`req/shell/data/roles`), and
  refuses for an image whose name repeats in its folder (`req/shell/extractions/unique-names`). The batch run writes
  there too (`req/shell/batch`). Test: `web-tests/test_model_to_lock_saga.py`, `web-tests/test_batch_run_page.py`.

  Changed by the owner on 2026-12-13: whether Update Common Model is on is judged by the model loaded against the
  store's copy, never by what was done in the page: a model loaded from the device's draft, from a file or from the store
  carries the run it stands on, so a study's first step not done in this visit (its finder, say) does not keep the
  button off. Test: `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-30: the button reads **Update Common Model**.

  Changed by the owner on 2026-11-29: the task row's button reads **Update Model**, not Upload, and it is on only while
  the model in hand differs from the store's copy: off on a model just loaded from the store or just sent there, on
  once it is changed, off again once the change is undone. Test: `web-tests/test_tagger_saga.py`,
  `web-tests/test_model_to_lock_saga.py`.

  Changed by the owner on 2026-11-29 (phase E of [the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes)): what Upload writes is
  the image's model, the same file for everyone (`req/shell/extractions/model`), never over newer work
  (`req/shell/extractions/save-safe`), and no longer the person's own `x_<key>.json`. The dialog says it goes "as the model
  of <image>", "adding to the one there" where the page knows of one, and once uploaded "Uploaded to the study's Analysis
  Files, as the model of <image>." Tentative: those words. What follows is the requirement before it, kept for the record.

  Corrected after the walk of 2026-11-25: before the press the dialog says where the analysis goes and of which image, and that it
  replaces the person's earlier one where the page knows of one (its listing found it, or this device uploaded it); once uploaded,
  the status line says so after the dialog is closed.

  Changed by the owner on 2026-11-24: the last task's button reads Upload and opens the Upload Analysis dialog, the
  checklist with two actions, Cancel and Upload, and no Export file; once uploaded, or kept waiting on this device,
  Cancel reads Close. The file itself is Download Analysis, a download icon with that tooltip on the Analysis box's
  header, there whenever the image carries a model: it saves the model's document with its history as
  `<image name>_analysis.json`, and where nothing can be uploaded, by this user or of this image, it is the last
  step. Set by the owner on 2026-11-25: a study may hand the shell tables of its own to offer there
  (`shell.tables.set([{key, label, suffix, head(), rows()}])`, or `set(null)`), each read as it is saved, as the CSV
  `<image name><suffix>`; with more than one thing to download the icon opens a menu, "Analysis (JSON)" then the
  study's tables by their labels, and a choice downloads it and shuts the menu; with one, a press downloads it. A
  table is offered whenever the study hands one, the analysis whenever the image carries a model.

  Set by the owner on 2026-11-21, in place of Submit. Save (the left bar's task row and its popup, which also holds
  the checklist and Export file) writes the user's extraction of the image, `x_<key>.json`, into the image's
  subfolder `<stem>__<first 8 hex of its SHA-256>` of the study's one `Extractions` folder (named by the study file,
  made by Set up extractions in Data Management and shared by link to view), making the subfolder when it lacks one.
  Saving again replaces the user's own file, keeping Drive's earlier revision (`keepRevisionForever`), and writes
  nothing else. Only an image opened from Drive can be saved, and Save is not shown to someone Drive lets write nothing
  there (`req/shell/annotate/no-save`). A save the store did not take waits on this device and goes with the next click
  online, counted beneath Save ("2 images waiting to upload"), keyed on no HTTP status: the store refusing is final
  (`req/shell/annotate/survives`). Saving also keeps the draft (`req/shell/ground-truth/save-draft`). Approved by the
  owner (study-stages-spec.md, approvals): the write of the person's extraction is the one call Save makes beyond the
  listings. Tests: `web-tests/test_model_to_lock_saga.py`, `web-tests/test_tagger_saga.py`,
  `web-tests/test_truth_folders.py`.
  </details>

- `req/shell/extractions/save-safe` Upload writes the model the person sees and nothing else; where Drive holds a model of the image that this page did not last load or save, the person is asked before it is replaced, and nothing is ever merged.
  <details>

  Changed by the owner on 2026-12-13, after a save replayed a researcher's whole day of edits onto another model of the
  image and scrambled it: "Saving the model means taking the model the user sees and persisting that. If the user saves
  something by mistake - that mistake proliferates, not some voodoo magic we create that we try to fix." No edit is ever
  replayed onto a model other than the one it was made on. Upload asks the extractions folder for the image's model by its
  name (`req/shell/extractions/layout`) and reads it, if any. It writes at once where that model's history is the one this
  page last loaded or saved for the image, or where the history being saved holds it (the store's lines are the first lines
  of ours, `req/shell/ground-truth/history-file`), asking for the model again just before the write and judging one that
  changed meanwhile again. Of two saved in the same second the last one wins, whole (the owner, 2026-12-30). Otherwise the page asks "WHO saved a model of this image on DATE. Replace it with yours? Theirs stays in
  Drive's version history.", WHO the email of whoever made its last action to a member, else "Someone". Yes writes the
  model on screen over it, Drive keeping the one replaced as a past version for good; No writes nothing, downloads the
  person's analysis as a file and says "Nothing was uploaded. Your analysis was downloaded as a file." A save waiting on
  this device (`req/shell/annotate/survives`) that finds such a model is taken off the waiting count unwritten, the status
  line saying so and the work kept in the device's draft, where Continue and Upload ask. Tentative: every sentence of the
  question and the status line's. Tests: `web-tests/test_truth_folders.py`, `web-tests/test_model_to_lock_saga.py`.
  </details>

- `req/shell/extractions/summary` Each data folder keeps one summary of its models, written only by Study Setup, which brings it up to date by itself as it opens, so its rows show every count and drawing from one read per folder.
  <details>

  Changed by the owner on 2026-12-30: the summary is written with nothing read first, neither it nor the settings
  file, as it is made of the models alone. The entries are those the visit opened with and those of the models it
  reads; where the visit could not read the summary, every model is read and it is made whole again. Where another
  device wrote it in between, the folder is listed again and what is missing is read
  (`req/shell/drive/save-check`). Test: `web-tests/test_setup_images_page.py`, `web-tests/test_data_mode_page.py`.

  Changed by the owner on 2026-12-16: "Updating models sounds like a banal, quick action that the app can do at will.
  No approval needed, no button, no clicks. Just update." Study Setup, opening a study for one the store lets write a
  folder, reads each model saved since the folder's summary entry, drops the entries of models gone, and writes the
  summary once, naming it in the settings file where it is new, unasked. A visit with nothing newer reads no model and
  writes nothing. Update previews no longer counts models: its button and its count are the previews' alone. What
  follows is the requirement before it, kept for the record. Test: `web-tests/test_setup_images_page.py` with
  `web-tests/setup_images_summary_driver.mjs`.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The owner approved Study Setup showing
  each model on its row on the condition that the models are not read row by row ("batch read", 2026-12-09); Drive
  carries no file contents in a batched request, so what a row needs is kept ready, and the owner chose how: "Summary
  file, like the image previews, but for models. Similarly to images - it's only ever updated in the management site,
  not on every model save." Each data folder that holds a model holds `RaunTruth-models.json`, the folder's model
  summary, which the settings file names by id (`req/shell/study/reads`): per image, by its id in the store, the time
  of the model's file the entry was made from, each of the study's result measures as the model counts it, what the
  model started from, how many of its areas are reviewed, and a small drawing of the model for the image's thumbnail,
  the study's own reduction of its model, where the study gives one. Only Study Setup writes it, the study owner's
  page, as only it writes a folder's previews: the study page's Update Common Model and the batch run neither read nor
  write it. It is updated by the press that updates the folder's previews (`req/shell/data/update-previews`): the page
  reads the models whose file, as the folder's listing dates it, is newer than their entry or has none, those alone,
  writes the summary once, and names it in the settings file in the same act; an entry whose model is gone is dropped.
  The summary is derived and never the truth: the model's file is. An image whose model is newer than its entry, or
  has no entry, is shown by what the listing and the settings file say alone (`req/setup/images-models`). The summary
  is never listed as an image (`req/shell/data/hidden-files`). The lock is not in it: locks are the settings file's.
  Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): the file's name and format (`rauntruth-models/1`); the drawing is at most 2 kB per image, and a study
  that gives none shows a small mark that the image has a model; Update previews keeps its name while it updates both.
  Test: `web-tests/test_setup_images_page.py`, `web-tests/test_model_to_lock_saga.py` (a save touches no summary).
  </details>

- `req/shell/extractions/unique-names` An image's name is unique in its folder: the page refuses to save a model for an image whose name repeats there, and says why.
  <details>

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). A model is named for its image, so two
  images of one name in one folder would share one model. Drive lets a folder hold two files of one name; the page
  does not rename them. Update Common Model, and the batch run for that image, write nothing for an image another
  image in its folder shares its name with, and say so, as the owner approved on 2026-12-09, in the words of the
  image's mark on Study Setup
  (`req/setup/images-models/repeated-names`): "Another image in this folder has this name. Rename one in Drive so each
  can have its own model." Load Common Model loads nothing for such an image. The owner renames the images in Drive
  first; once the names differ the page saves as for any image. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): the owner asking, on that day, that such names be pointed out in Study Setup as names repeated whole are, which `req/setup/images-models/repeated-names` already does by this same rule: two images share a name when their
  names are equal once the extension is dropped, letter case kept, since `<stem>_model.json` is then the same file for
  both (`r_4.tif` and `r_4.png`). Test: `web-tests/test_truth_folders.py`, `web-tests/test_gt_drive_page.py`.
  </details>

- `req/shell/ground-truth/area-map` While the user annotates, the areas of the walk show as a map, each done, begun or not started; clicking one opens it.
  <details>

  Changed by the owner on 2026-11-26: the areas are what the minimap is for; it shows for nothing else
  (`req/shell/image/minimap`).

  Set by the owner on 2026-11-24, after one study's minimap was not repurposed to show the area progress as
  another's was. The shell draws the map once, for every study that walks by areas (`req/shell/ground-truth/areas`): a
  button per area laid out as the field is cut, tinted green lightly once begun and strongly once done, the picture
  seen through the tint, the walk's own area outlined in white, each with a tooltip saying how far it is; the study
  says how far each area is, which one the walk is in, and what a click on one does. On a flat image the map is the
  minimap (`req/shell/image/minimap`): while the user annotates its title reads Areas, the areas lie over its picture,
  it shows even when the whole image is in view, and a click on an area opens it in place of moving the view; outside
  annotation mode it is the minimap as ever. Changed by the owner on 2026-11-29 ("The GT 'Areas' should use a supplied
  shell control (what used to be the 'minimap'). I think each study doesn't add anything special to the navigation with
  the grid or coloring 'done' areas"): in the 3D view the map is the same minimap, over the shell's own picture of the
  stack seen from above, every slice flattened; no study draws a map, a box or a picture of its own for it. What it set
  before: a study in the 3D view drew the map into a floating box of its own, over its own picture of the stack
  (a study's own spec). Test: `web-tests/test_study_contract.py`.
  </details>

- `req/shell/ground-truth/areas` A study whose ground truth is walked area by area takes how many areas from the shell's Areas menu.
  <details>

  Set by the owner on 2026-11-19 (missingbulb/RaunTruth#747): the field is cut into n × n areas, and n is the
  tagger's to choose in an Areas menu at the top of Analysis Tasks, the same for every study: the whole field,
  2 × 2, 3 × 3, 4 × 4, 5 × 5, 6 × 6, 8 × 8 and 10 × 10, the list one study offered of its own since
  2026-11-07. A study that walks by areas names the count it starts at in its `study.json`
  (`groundTruth.areas`); one that names none has no menu. The shell owns the walk's order: the
  rows of areas top to bottom, each row the way back from the last, so the next area always borders the one just
  done, and hands the study each area's place and box and the area a point lies in. The count only divides the work:
  what is checked is the field it covers, whatever count it was checked under, and an area is done once all of it is
  (owner: "all pixels need to be approved"). The study hears each change of count and walks again from its first area
  not done. Test: `web-tests/test_gt_areas.py`.
  </details>

- `req/shell/ground-truth/draft` A tagger's draft of the image open is their GT actions kept on this device, saved by Save Draft and offered by Load draft.
  <details>

  Set by the owner on 2026-11-10, a shell feature, not a study's: a tagger comes back to an image with their progress on
  it. Changed by the owner on 2026-11-17: every study keeps its ground truth as GT actions (`req/shell/ground-truth/history`),
  so the shell keeps no progress of a study's own and there is no Continue GT tagging. The draft is the log and its model,
  saved by Save Draft (`req/shell/ground-truth/save-draft`) and offered by Load draft (`req/shell/ground-truth/draft-offer`);
  Continue local annotation work, in the Annotations box (`req/shell/annotate/choice`), loads it and enters annotation
  mode, the walk beginning at the first item not done. Manage storage lists a draft among its image's selections; one an earlier version kept in the settings' storage
  (`gt-draft|…`) is deleted (`req/shell/ground-truth/old-stores`). Tests: `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/ground-truth/draft-offer` Opening an image that has a draft on this device offers Continue in the Analysis box; nothing is loaded unasked, and edit mode offers no load of its own.
  <details>

  Changed by the owner on 2026-11-30: edit mode shows neither Load draft nor the offer of the person's own file on the
  store ("Load the model · saved …"): "I'm not sure what these buttons do. Do we need them? Isn't this just confusing?"
  The draft is offered by Continue before editing starts (`req/shell/annotate/choice`), the store's model by the Analysis
  box, and the page no longer looks up the person's own file as an image opens or edit mode starts. What follows is
  the offer as it was.

  Set by the owner on 2026-11-17. When the image open has a draft on this device, by the study and the image's SHA-256
  (`req/shell/ground-truth/save-draft`), the Annotations box offers Continue local annotation work (`req/shell/annotate/choice`) and, once the image is
  opened in annotation mode, the Analysis Tasks box opens with it and shows Load draft above its tasks, before the study has listed them too, saying when it was saved and how many actions it holds ("Load draft · saved 14:08, 212 actions").
  Only that click loads it: the model and its history come back with no step of the study run again, the replay checked
  (`req/shell/ground-truth/history-replay`) and its outcome said on the status line. Loading over actions not yet saved
  asks first. A draft that could not be looked up is said on the status line. The page's root carries `data-gt-lookup`,
  `pending` from the image's opening and `done` once the looks for its draft, and for the person's own extraction, have ended, for tests to wait on. Tentative: the button stays while the
  draft on the device is not the one loaded. Approved by the owner on 2026-11-16: for an annotator, on an image
  from the remote store, the offer also names their own extraction there ("Load your extraction · saved 12 Nov,
  14:08"), found from two listings as the image opens (the extractions folder, then the image's subfolder, when it has one), the
  file read only on that click, checked as a draft is, and one from before the log loaded as a base with no history.
  Nothing is cached, and no other call is made. Set by the owner on 2026-11-17: those two listings, and the one download
  on the click, are the only calls this adds. Tentative: both offers show when the device holds a draft too, and
  an extraction saved or loaded in this visit withdraws its offer. Tests: `web-tests/test_tagger_saga.py`,
  `web-tests/test_truth_folders.py`.
  </details>

- `req/shell/ground-truth/final` A model is Final once the study's own rule says its work is complete; it is computed from the model, never set by hand.
  <details>

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes) §4). Each study's GT actions module
  says it, `final(model)`, a pure function its tasks use too, so the page in view mode and in edit mode agrees with
  the tasks:
  - **Each study**: the rule its own spec states, such as, for a cell counter, a verdict on every cell it found and
    every pixel of the image checked for missed cells.
  - **TestStudy**: its count checked.

  An algorithm's output saved without approvals is not final, nor is a model with any open task. Every approval is a GT
  action like any other, so a session that only approves is unsaved until saved (`req/shell/ground-truth/save-draft`),
  and Submit stays possible for a model that is not final. The page says **Final**: never "verified" (a second person may
  verify a final model later) and never "ground truth". The Analysis box's edge shows it
  (`req/shell/left-bar/edges`). Tentative: for a document shown read-only, the shell asks the study about the model it
  loads from it; where the study cannot tell, the model is not final. Tests: `web-tests/test_truth_actions.py`,
  `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/ground-truth/folders` Retired: a study's models live beside its images (`req/shell/extractions/layout`), in no folder of their own.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). There is no Extractions or Analysis
  folder: a study's models live beside its images, in its data folders, read by whoever reads those and written by
  those Drive lets write them (`req/shell/extractions/layout`, `req/shell/data/roles`).

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`): a model becomes ground truth when the study's owner
  locks it, on the study's own page; nothing is marked GT or official, in Study Setup or anywhere.

  Set by the owner on 2026-11-05 as a submissions folder and a curated folder; replaced on 2026-11-21 by one store
  (`req/shell/extractions/file`): the folder the study file names by id (`extractions`), found by name `Extractions` while
  it names none. Who may write it is what Drive's sharing of it allows; viewers, the file dialog and the study's lab read
  it, so it is shared by link to view. There is no submitted and no curated copy and no accept or reject in the main app: an
  extraction becomes ground truth or official when the owner marks it (`req/shell/study/one-file`), in Study Setup.
  Ground truth is never sent to GitHub. Tests: `web-tests/test_study_root.py`, `web-tests/test_truth_folders.py`.
  </details>

- `req/shell/ground-truth/history` A tagger's ground truth is an ordered log of GT actions, undone and redone one at a time down to the algorithm's run.
  <details>

  Changed by the owner on 2026-12-17, choosing between mock-ups after neither the image's toolbar nor the Analysis box
  read as their place: Undo, Redo and Edit History's switch are one small bar floating over the image at its bottom
  right, in that order, the switch set apart by a divider, its buttons icons alone; the bar is there while any of its
  buttons is. Corrected by the owner the same day, as the avatar's menu opens around the avatar: the switch expands
  the bar into the Edit History window and collapses it back. The bar stays where it is, as the window's bottom-right
  corner, and the window grows out of it up and to the left and shrinks back into it, animated where animations are
  on; the window's ✕ collapses it too. Its foot is the bar's row, with no hint line (the switch's tooltip says a row is
  clicked to go back to it), and no Clear all history (`req/shell/ground-truth/shared`).
  Test: `web-tests/test_left_bar_page.py`, `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-29: Edit History's switch, Undo and Redo are in the Analysis box, in the row of its
  mode button (`req/shell/analysis/modes`), no longer in the image's toolbar. Test:
  `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-24: Edit History's switch is not a checkbox in the left bar but a button among the
  toolbar's tools, after the minimap's, a small numbered list, pressed while the window shows, as the minimap's button
  is; it shows while the user annotates a study that keeps GT actions.

  Set by the owner on 2026-11-17. Each change to an image's ground truth is one GT action, `{at, type, …}`: when, and
  the least data that says what happened, with no label, no inverse and no number; `at` is only ever the time, so a
  place in an action has another name. One gesture is one action, done whole by the study (a drag is one action, at its
  drop; a drag Escaped is none, `req/shell/drag/escape`). The shell keeps them in order in the action log, after its
  own: `open` (the image and the study), `run` (the algorithm, its settings and what it emitted) and `base` (stored
  ground truth that has no log). A study keeps a module of pure functions where its layout says (`req/shell/study/layout`):
  `start(output)`, the run's output as a model; `run(model,
  action)`, the next model, or `{skip}` when its target is not there, never changing the one it was given;
  `describe(action, count, model)`; `where(action, model)`; `document(model)`, the study's file; and `load(document)`,
  its inverse. The study records an action with `shell.gt.act` and draws the model the shell hands it; the log, replay,
  undo and redo are the shell's, the same in every study. Undo takes the last action off the log and replays the rest
  (`req/shell/ground-truth/history-replay`); Redo puts it back; a new action forgets what was undone. Undo stops at the
  first run or base, and there is none to undo before one; undoing a later run goes back to the model on the run before.
  Two runs with no action between them are one, the later.

  The log is shown as Edit History, a tool window floating over the image at its bottom right, framed and headed as the
  minimap is, 2.5 times the minimap's height and never taller than the view less its margins, 1.4 times its width. Show
  Edit History, in Analysis Tasks, shows it (remembered on this device), and its ✕ hides it; it shows once the image
  has a run or a base. Newest on top, a dot at the current state; what was undone sits above the dot, dimmed and struck,
  until a new action clears it. A click on a row goes to it, the run's row back to the algorithm's output; the image's
  opening closes the list and is no row to go to. A row's words are the study's `describe`, its time at the right. Runs
  of one type fold into one row with its count and its span of time, unfolded by its chevron; Undo still takes one
  action. A day rule breaks sittings. The list scrolls inside the window, the current row pinned to its edge while
  scrolled away, and past 1,000 rows only those in view are drawn. A log a mismatch set aside is greyed ("earlier
  history, not replayable in this version"), the image's opening apart: it was never history to replay.
  Hovering a row rings its item on the image, from the study's `where`; when the item is out of view the row's title says
  "Off screen — click to go there" and nothing is ringed, and a click pans there
  (Tentative: in the 3D view the ring sits at the stack's middle depth and nothing pans). The ring is yellow, or the
  colour a study names for it in its `study.json` (`groundTruth.ring`) where its image or its own marks carry yellow.
  Undo's tooltip names what it
  will undo. Tests: `web-tests/test_truth_actions.py`, `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/ground-truth/history-file` The saved file is the study's model with one more key, `history`, the log that made it; a file without it still loads.
  <details>

  Set by the owner on 2026-11-17. Save and Export write the study's document of the model and add
  `history`: the actions still in force, in order, each with its time; what was undone is not written. A reader that
  knows only the study's own fields is not disturbed, and the shell takes `history` off before it hands a file to a
  study. A file without `history` loads as a base, with no history. Changed by the owner on 2026-11-29
  ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes) §6): the history names who made each action and is deflated
  whole, `history: {format: "rauntruth-gt-history/2", replay, deflate}`, `deflate` the base64 of the deflated JSON
  `{people, sessions}`. `people` lists each author's email once; a session is
  `{by: index into people, from: ISO start, parent, actions: [[seconds since from, type, fields]]}`, `parent` the SHA-256
  of the sessions before it (null for the first). A new action is by the person signed in; signed out it is by
  `unknown`, never an email the page made up, and a batch run's file names everyone `unknown`
  (`req/shell/batch`). A session begins at the first action after the log is loaded, and a new author begins a new one.
  A history of format `rauntruth-gt-history/1` (`{format, replay, actions}`, its runs' outputs deflated one by one), in a
  file or a draft, was read, and written as version 2 at its next save; a draft keeps its log in the same form as
  the file. Tentative: `format` and `replay` stay outside the deflated part, so a reader tells the format before it
  inflates anything; an action whose time is not a whole ISO time keeps it as the string it was, in place of the
  seconds; Edit History names who made an action in the tooltip on its time. Changed by the owner on 2026-12-08
  ([the model-format design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-format)): the history is plain text in the file, `history` a list of lines
  appended to. A session line is `[when it began, who]`, the only absolute time and the only place an author is named
  (`[when]` alone where nobody is: signed out, or a batch run's file). An action is
  `[whole seconds since the line before, type, fields]`, the fields left out where it has none; a time is whole seconds,
  made so when the action is recorded. A run is `[seconds, "run", algorithm, params, version, snapshot]` and a base
  `[seconds, "base", snapshot, fields]`: what a run output, or the model a base stands for, is kept once under
  `snapshots`, a key of the file beside `history`, deflated and in base64, by the first 8 hex digits of its SHA-256,
  and never rewritten. The image's opening is not written, nor `replay`, `people` or a session's `parent`. A draft
  keeps its log in the same form as the file. Changed by the owner on 2026-12-13, every history in every study's store
  being plain: a history in any other form, versions 1 and 2 and a draft's log of before them among them, is read as
  none. A study names the columns of its common actions (`COLUMNS` of its GT
  actions, by type), and such an action is written by position, `[seconds, type, value, value, ...]`: values left off
  from the end where it has none, and any field that is no column in one object after the columns, all of them written
  then. Four types are the shell's, the same in every study, and a study defines none of its own for either: `approve`
  and `unapprove`, `[seconds, "approve", id]`, a person saying this item is right or taking that back; `checked` and
  `unchecked`, `[seconds, "checked", kind, x0, y0, x1, y1]` (`x0, y0, z0, x1, y1, z1` in a stack), a person saying
  they looked through this area for that kind of omission or error. An action whose type has no columns keeps its
  fields as one object, and a reader that does not know a type's columns keeps the values as they are written and
  writes them back so. An action is kept as its study says it (`recorded(model, action)` of its GT actions, where it
  names one): the page may hand an action in its own units, and the log holds, replays and writes the study's form, its
  values rounded there. Tentative: an action whose time is not a whole ISO time keeps it as an
  `at` among its fields; an algorithm that is not `{key, params}` is kept whole among a run's fields. Tests:
  `web-tests/test_truth_actions.py`, `web-tests/test_model_envelope.py`, `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/ground-truth/history-replay` The model and its log are both kept; replaying the log must give the stored model, and where it does not the stored model wins.
  <details>

  Changed by the owner on 2026-12-08: a mismatch is no error. The status line says the model loaded, and that its earlier
  edits cannot be undone one by one because an earlier version of the study made them, in the line's plain colour; a
  model with no log says only that it loaded. Test: `web-tests/test_tagger_saga.py`.

  Set by the owner on 2026-11-17. A replay is the model of the last run (or base), then the study's `run` for every
  other action in order, those from before a later run too, by id: no algorithm, no page, no clock, the same under Node
  as in the page. An action whose item the new run no longer has is skipped and stays in the log. When a stored model is
  loaded with its log, the shell replays the log and compares the two as the study's documents, by SHA-256: `verified`,
  the replayed model with its whole history undoable; `mismatch`, the stored model taken as a base and the earlier log
  kept but no longer replayed; `none`, a model stored without a log, taken as a base. No study version is kept: a study
  whose code changed what an action does shows as a mismatch, as does a log whose replay fails. Tests:
  `web-tests/test_truth_actions.py`.
  </details>

- `req/shell/ground-truth/layout` Retired: the page reads no Analysis folder, no `Runs` and no subfolder per image (`req/shell/extractions/layout`).
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Retired with the Analysis folder
  (`req/shell/extractions/layout`): the page reads no such folder, no `Runs` and no subfolder per image.
  </details>

- `req/shell/ground-truth/old-stores` What a page from before 2026-11-17 kept of a tagger's edits in the browser's own storage is deleted, and nothing of it is offered.
  <details>

  Set by the owner on 2026-12-13, in place of Load earlier edits (2026-11-17), which offered such a store once as a base
  or as the GT actions it implied: edits a browser kept then and never saved are let go. The shell deletes the drafts it
  kept in the settings' storage (`gt-draft|…`) as the page opens, and the keys a study kept as that study mounts, each
  study's spec naming its own and its `study.json`'s `keeps.old` listing them for the shell, a key ending in `:` standing
  for every key that begins so. An old key that starts like a key of the shell's or of another study's, or is the start of
  one, is not deleted, and the page warns of it. Analysis Tasks shows no Load
  earlier edits. Tests: `web-tests/test_storage_page.py`, `web-tests/test_old_keys_js.py`.
  </details>

- `req/shell/ground-truth/run-first` The algorithm runs only as the first action of an image's history; its model is its output alone, and nothing done before it is carried onto it.
  <details>

  Set by the owner on 2026-12-13, replacing the rule of 2026-11-17 that replayed the edits made before a run onto its
  output by their ids: "'run algorithm' should only be allowed as the first action in a model action history
  list." A run lands where the history holds only the image's opening, or the study's empty model with nothing marked on
  it, which it takes the place of. Run algorithm is offered only then: once anything is marked on the image alone, the
  person tags by hand, and running the algorithm is Unload analysis, then Start New (the owner's choice of the same day); a run that answers once anything else is on the
  image is dropped, its model unused, and the status line says "Answer not used: this image already
  has a model". A stored history of before this, holding a later run, replays that run from its output alone; where that
  is not the stored model, the stored model stands (`req/shell/ground-truth/history-replay`). Tests:
  `web-tests/test_truth_actions.py`, `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/ground-truth/save-draft` The tagger's work keeps itself on this device as the image's draft, a moment after each edit and at once as the image, the study or edit mode is left; there is no Save Draft and no count of unsaved actions.
  <details>

  Changed by the owner on 2026-11-30: "we shouldn't have explicit Save Draft, we should autosave any edits (ok to save
  every 5/10 seconds, not sure there's a need to really save to disk every edit). The indication for unsaved changes
  goes away, the Save Draft goes away." The draft is written half a second after the last edit, so a run of edits (a
  drag, a burst of answers) is one write, and at once as edit mode is left, the analysis unloaded, another image or study
  opened, or the page hidden. Nothing asks about unsaved actions then; leaving the page while a write cannot be sure to
  land still asks. Loading other work over the user's own actions asks first, naming how many. A write that fails is
  said, never swallowed. Tests: `web-tests/test_tagger_saga.py`. What follows
  is Save Draft as it was.

  Set by the owner on 2026-11-17. The log and its model live in the page while the tagger works, so they can try
  things without touching what is saved. Save Draft writes the log, as a file's `history` holds it
  (`req/shell/ground-truth/history-file`), and the model to this device (IndexedDB database
  `gt-drafts`, one record per study and image SHA-256), replacing the image's draft; Save saves the draft too. Actions
  not yet saved are counted beside Undo ("· 6 unsaved", shown signed in or out: nothing is kept on this device until Save Draft, set by the owner on 2026-11-23), and leaving the page with any asks first. A write that fails is
  said, never swallowed. Manage storage lists a draft under its image and deletes it (`req/shell/storage/manage`).
  Tentative: replacing a draft that was not loaded in this visit asks first, saying when it was saved and how many
  actions it holds. Once a draft is saved or loaded, an algorithm run after it counts as unsaved too. Opening another
  image, or unloading this one, with actions not yet saved asks first. Tentative: so does choosing another study from the
  study menu, and Unload analysis, which names them (`req/shell/annotate/clear`). What no question can stop gives up the
  unsaved actions without asking, and the spec says so plainly here: the browser's Back and
  Forward buttons, which swap the study at once. A sign-in that runs out gives up nothing (`req/shell/annotate/survives`).
  The count beside Undo and Save Draft are the guard against all of them. Test: `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/ground-truth/selection` While the user annotates, what is selected on the image is the open task's item: picking a thing opens its task there.
  <details>

  Set by the owner on 2026-12-02. Nothing on the image is selected apart from the tasks: a thing picked, by a click, a
  double-click or a press that drags it, opens the task and step it is an item of, at it, and a tool that acts on "the
  selected" one acts on the open task's item alone. Where a thing is the item of more than one task (a candidate vessel
  is a doubt and a width), the pick opens the first of them not done, else the first. A pick on nothing changes nothing.
  Every task worked item by item has its items pickable on the image; an area's check for what was missed, and Save,
  have none. The right-click menu stays apart: it acts on the thing under the pointer and the walk stays where it is
  (`req/shell/image/menu`). A study says, for a thing it lets be picked, the task items it is, goes to one when asked and
  says which is the open one; the shell decides which a pick opens, and a study that lists tasks but names no items on
  the image is an error as annotating starts, as is a pick that leaves another item open. TestStudy's marks are its
  Marks task's items. Test: `web-tests/test_task_selection_page.py`.
  </details>

- `req/shell/ground-truth/setup` Retired: there is no Set up Analysis Files; a study has no Analysis folder to make.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Set up Analysis Files is gone, its
  button, its dialog and the folder it made: a study needs no Analysis folder (`req/shell/extractions/layout`), and
  its settings file is written by Study Setup the first time a study owner opens it there
  (`req/shell/study/settings`).

  Set by the owner on 2026-11-07, changed on 2026-11-21 (one store, `req/shell/extractions/file`). For a study owner of a study in Setup, Develop
  or Analyze, Data Management offers Set up extractions, which asks to confirm and then makes `Extractions` in the root,
  shares it with anyone with the link to view, and writes `rauntruth-study.json` in the root, the one study file
  (`req/shell/study/one-file`), naming the data folder and the extractions folder by id, who set it up and when. Without the
  page's per-file permission it says the site may not write to the root. Run again, it makes only what is missing and rewrites
  the file; it never makes a second folder of a name. Google's own words show when it refuses. It sits at the top of Data
  Management's column, highlighted while the root has no such folder, and is no longer offered once the study file names
  it. There is no review of submissions to choose: nothing is submitted. Set by the owner on 2026-11-26: the folder is made as `Analysis`,
  and where the study file names none it is found by that name, or by `Extractions`, the name of before, which the owner renames in the
  store; the page says "the Analysis folder", adding "named Extractions in Drive" while that is its name there. Tests: `web-tests/test_study_root.py`,
  `web-tests/test_model_to_lock_saga.py`.
  </details>

- `req/shell/ground-truth/shared` Edit History tells the Common Model's edits from this device's own: their times blue and orange, the Common Model's folded into one row that goes back to it.
  <details>

  Set by the owner on 2026-12-17, in place of Clear all history, which forgot the image's draft on this device and which they
  found scary: each edit's time, at the row's left, is blue where the Common Model holds the edit and orange where it is
  only a local edit, with no icons; its tooltip says which ("Local edit, only on this device", "In the Common Model"),
  then who made it. The Common Model's edits fold into one row, folded at first, "Common Model · N edits", its chevron
  unfolding them and a click on it, Go back, returning to the last of them: users care most for their own edits. The
  algorithm's runs, the image's opening and a base stand apart, each in its own row. The Common Model is the
  one this device last loaded or updated, kept with the draft; nothing more is fetched to mark the rows. Corrected by
  the owner the same day: what lies under the Common Model is in it too, so the run and the image's opening under it are
  blue; the times are one column, a fold's chevron in the column of the current row's dot, and only the edits unfolded
  from the Common Model's row indented, a little; the count after "Common Model" greyed a little. Tests:
  `web-tests/test_model_to_lock_saga.py`, `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/ground-truth/summary` Retired: no box says where models are saved; Study Setup counts the images with a model and with a locked one.
  <details>

  Changed by the owner on 2026-12-15. The counts leave the settings (`req/setup/settings/tagging`): they are the
  chips of Images & Models alone (`req/setup/images-models`). What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The box is gone with the Analysis
  folder. How many images have a model and how many a locked one is said on Study Setup's Models sub-tab
  (`req/setup/settings/models`) and by the bars and chips of Images & Models (`req/setup/images-models`).

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`): the box, and a chosen folder's sums, count the
  images with a locked model in place of those with a GT mark. **Tentative**: the words "n images have a locked model."
  and the sums' row "With a locked model".

  Set by the owner on 2026-11-07, changed on 2026-11-21. In a study in Setup, Develop or Analyze whose study file names an extractions
  folder, an Extractions box sits above the folder tree in Data Management. It says everyone's saved annotations of the
  study's images are kept there, one file per person for each image, and counts, from the folder's one listing, the images
  with an extraction and, from the study file's marks, those with a GT mark. A chosen folder's summary counts the same.
  It reads again whenever a folder is chosen. Test: `web-tests/test_model_to_lock_saga.py`.
  </details>

- `req/shell/ground-truth/tagging` Annotating is the walk of the tasks: it opens with annotation mode, with no Start or Stop.
  <details>

  Set by the owner on 2026-11-07, changed on 2026-11-21 (`req/shell/annotate/choice`). The Analysis Tasks box
  counts each task all the while. Annotation mode, which the choice of how to get annotations enters, is the walk: it
  begins at the walk's next item not done as soon as the study has a model for it (an algorithm run, a draft or an
  annotation loaded), a task's name opens it at that task, and it ends with the mode, when another image opens, the
  study leaves or all annotations are cleared; there is no Start GT tagging or Stop tagging. What tagging alone shows, the
  current item's ring, the area's frame and what is cut out of the image, is shown only in the mode, and the Show
  menu's rows for them are off out of it. Set by the owner on 2026-11-10, what is cut out can be the viewer's: a study
  gives it the shapes its tagger has decided, and the viewer cuts them out of the image while the tagger tags, black
  where it is cut out, and gives the image back whole out of the mode; changed by the owner on 2026-11-19, no picture
  shows behind it; since 2026-11-29 no study cuts anything out (owner, study by study that day), so the viewer cuts nothing out of the image and offers no way to. A study hears the mode through its tasks' `tagging` hook, which runs when the mode begins, which
  may be before it has a model, and `tasks.tagging()`. Test: `web-tests/test_model_to_lock_saga.py`.
  </details>

- `req/shell/ground-truth/task-tools` The open task's row carries its walk's tools, drawn by the page as the study says: the options' cogwheel, Back and Skip.
  <details>

  Set by the owner on 2026-12-31 (missingbulb/RaunTruth#1879): the row is the page's, so the page draws what stands on
  it, in every study with a walk alike. For the step at hand the study says whether Back and Skip are there and can be
  pressed, and whether the item has options, open or shut, with the cogwheel's hover help in its own words; a press is
  told to the study, which moves the walk or shows its options in its own panel. Nothing it does not name is there, and
  the tools go with the row. The options shut on a second press, on Escape and on a press elsewhere on the page, and take
  the page's keys while open, as a menu does. Tentative: options that are words to choose from may be said as a menu
  instead, which the page opens under the cogwheel, the one chosen told to the study. A study's keys for Back and Skip are its declared actions on
  `#task-back` and `#task-skip` (`req/shell/image/keys`). Test: `web-tests/test_panel_frames_page.py`,
  `web-tests/test_protocol_js.py`.
  </details>

- `req/shell/ground-truth/tasks` The shell shows the study's tasks in the Analysis box, split by purpose: progress in a strip under the header, the open task under the runner, Upload last; how a task is worked through is the study's.
  <details>

  Accepted by the owner on 2026-12-30: a person may take a finished task's check for a sign of its state, and pressing
  it takes the task back.

  Changed by the owner on 2026-11-30: a study walked by areas (`req/shell/ground-truth/areas`) has a task per area, and
  the bar keeps a part per area, as wide as the area has steps and filled as far as they are done, a click on one going
  there; the list shows the open area's row alone, "Tile 23", no counter per area, and at the head of its work the
  area's steps, which the study names and the shell draws, each with how far it has come ("Finalists 2/5", "Missed
  to do"), the one on pressed and any opened by a click. A study not walked by areas keeps its tasks.

  Set by the owner on 2026-11-26, after the walk: a done task that says a count stays, under the open one, as one ticked
  line with its tools folded away; its tick takes it back where the study says how (TestStudy unticks its check, a GT
  action like any other) and else opens the task again, as its name does. A task that says no count is its bar part
  alone, done or not. Edit History opens closed: its window shows once its toolbar button is pressed, and the choice
  lasts the visit, kept in the tab's own storage and not on the device. Save Draft and Upload rest at the foot of the
  bar while the task above them is taller than it.

  Changed by the owner on 2026-12-30: Update Common Model's help says what it does first: "Saves your model as the one
  everyone sees. Until then it is only on this device.", then what is left: what the study says of it, else "Tasks
  left:" and the tasks not done, by name.

  Changed by the owner on 2026-11-25, who chose to split the tasks by purpose. Progress is a strip directly under the
  Analysis box's header, there whenever the tasks are listed: the title Analysis Tasks with the Areas menu
  (`req/shell/ground-truth/areas`) at its far end, the bar under it, and under the bar each task as a small counter,
  "13/47 Finalists", with its check once done and the open one in bold; a click on a counter, or on a task's part of
  the bar, goes to that task, as a click on its name did. A task that says no count (an area, say) has
  no counter: its part of the bar, outlined while it is the open one and named in its tooltip, stands for it. Under the runner the open task alone is drawn, its name with what the study puts beside it
  and the study's item under it; a task that is not open shows only as its counter. Undo and Redo
  (`req/shell/ground-truth/history`) are tool buttons in the image's toolbar, after Edit History's, there while
  the analysis has a run or a base to go back to, each naming its key in its tooltip; the count of unsaved actions
  stands beside Upload. Save Draft and Upload stay last in the box.

  Set by the owner on 2026-11-07. The study names its tasks in order (a name, and a tooltip saying what the
  task is) and how far each has got, done of all; the shell draws them in its Analysis Tasks box
  (`req/shell/left-bar/shells`): a progress bar split into one part per task, each as wide as its task is long
  and filled as far as it is done, then one row per task, "13/47 Finalists", with a check once it is done, and
  last the shell's Save row, which opens the save popup (`req/shell/extractions/save`) with
  the study's ground truth, Save Draft (`req/shell/ground-truth/save-draft`) beside it, and above them Undo and Redo (`req/shell/ground-truth/history`). A task is open only while
  the tagger tags (`req/shell/ground-truth/tagging`). The study says when Save can be pressed and, where it knows, whether its
  ground truth is done, partly done or not started, which the button shows as an icon; whatever it says, Save
  is off until the study's first step is done (owner, 2026-11-07). A task with no total (a count of
  missed items) shows its count alone, "1 Missed books", and its check once the study says it is done. A row may say
  no count at all, its bar part still filled as far as the study says (owner, 2026-11-07). One task at a time is
  the open one, its name in bold: the study puts what it needs under its row and beside its name (its item,
  Back and Skip, an area's check), and hears when the user clicks a task's name. The walk through the tasks
  stays each study's own (owner: a change of heart on how one study does its tasks must not move the others;
  what proves common is merged later, as the areas were on 2026-11-19, `req/shell/ground-truth/areas`). The Save crumb (`req/shell/steps`) presses
  the shell's Save. Test: `web-tests/test_study_contract.py`, `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/ground-truth/view` Anyone can load an image's marked extraction and see only its final results.
  <details>

  Set by the owner on 2026-11-05; its calls set by the owner on 2026-11-07; moved into the Annotations box on
  2026-11-21 (`req/shell/annotate/choice`), and onto the extraction list the same day (`req/shell/extractions/list`). Once
  an image from Drive is open, Load annotation from Drive lists its extractions with no sign-in, and the click on one reads
  that file alone and shows its final results on the image, with no algorithm run: none of the tagging tasks' marks (no
  blacked-out areas, no rejected candidates, no work areas). A line follows: whose file or which version, when it was made
  and its counts. Changed by the owner on 2026-11-16, an image shows its annotation or the algorithm's results, never
  both: once an annotation is loaded, Processing is not shown, nor the Items view and its switch, until another image
  opens. Test: `web-tests/test_model_to_lock_saga.py`, `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/header` A header with the logo, the study switcher, the user's avatar and, last, a dark/light switch (remembered).
  <details>

  GitHub's repository switcher, for studies: the study's icon (as in its list, below), its title and a solid caret form one 32 px
  control; it opens, under the caret, a 320 px panel headed "Switch study", a search box (focused,
  filtering by title as the user types) and every study it shows to the user (`req/shell/study/visibility`),
  by title, each with its own icon (the tab's icon its `study.json` names; the generic study icon
  when it names none, or the icon does not load), a rule under its name, then its offline mark (`req/shell/offline/mark`) and
  its stage (`req/shell/study/stage`), 8 px from the row's right edge. No tick marks the one on show: the
  header already names it, and only assistive tech is told which it is. Arrow
  keys move through the list, Enter opens the one marked, Escape closes it. Each entry is a link to
  the study's address (`req/shell/study/folder-and-address`), so a middle click opens it in a new tab. The header's spacing follows
  GitHub's: 64 px tall, 16 px at the sides, a 32 px logo. Set by the owner on 2026-11-24: at the right the user's avatar
  comes first and the dark/light switch last, at the edge. The avatar's menu opens over the avatar, and its top row
  holds the avatar again, at the same place and the same size, beside the user's name and where they are signed in,
  so the picture seems not to move as the menu opens. Test: `web-tests/test_study_runs.py`, `web-tests/test_account_page.py`.
  </details>

- `req/shell/help` The page explains a control in one way only, its own help box: never the browser's native tooltip.
  <details>

  Changed by the owner on 2026-12-09: the box opens to the right of its control only where it fits there, inside the
  window and covering none of the controls in the control's row; otherwise it opens below, or above where below has no
  room. A control may ask for below always, as the stages of Study Setup do.

  Set by the owner on 2026-12-01: the native tooltip looks poor beside the page's own hover boxes, a control must
  never have both, and the question of which to use is settled by there being one common control. Whatever explains
  a control is its help (`data-help`), shown in the page's tip box. It follows the WAI-ARIA tooltip pattern and WCAG
  2.2 SC 1.4.13:
  - it shows while the control is hovered or has the keyboard's focus, and on a tap on a touch screen, which the next
    tap anywhere else closes; a hover shows it once the pointer has rested about 400 ms, as the browser's tooltip
    waited, or at once while another control's help already shows (set by the owner on 2026-12-01); a press closes it,
    but on a (?) that only explains it shows the help at once, and keeps it (asked by the owner on 2026-12-29);
  - the pointer may move from the control onto the box and rest there without it closing;
  - Escape closes it without moving the pointer or the focus;
  - over a control in an open dialog, the box shows above the dialog, not under it;
  - the box has role `tooltip`, and a screen reader hears the control's name (its text, or a short `aria-label`) and
    then its help, as its description (`aria-describedby`).

  No element of the page carries a `title` attribute; every page test fails on one (`web-tests/harness.mjs`). A
  `<meta>`'s is no tooltip. Help is a tooltip, so not page text for approval (`ui-text-approved`). Test:
  `web-tests/test_help_page.py`, and every page test.
  </details>

- `req/shell/image/address` The study page's address names what is open: `/app/<study>#<sha>` with an image loaded, `/app/<study>#<sha>+model` once its common model is loaded too; Back unloads them, and opening such an address loads them.
  <details>

  Changed by the owner on 2026-12-13: `<sha>` is the first seven hex digits of the image's SHA-256 as the study index
  holds it, in place of its number, which read as arbitrary: the address follows the image's content, so it survives the
  image's rename, its move, its upload again under a new id and the index written anew; it changes when the image's
  pixels do. A longer start of the SHA-256 names it too. Two copies of the same image share one address, which opens the
  first the index holds, and names a copy already open as open. An address of before, `#<n>` with the image's number in
  the index, still opens its image, and is replaced by the image's own address with no entry added. An address naming a
  SHA-256 the index does not hold says "This study has no image <sha>." (tentative), and one naming a number it does
  not hold says "This study has no image numbered <n>." as before.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370), the address then naming the image by its number in the
  study index (`req/shell/data/index`). No id of the store is ever in an address: other stores will come, and where an image is kept is
  the page's own matter; this replaces `#image=<Drive id>` (`req/setup/image`). The part after `#` is the page's
  alone, so the site and its offline copy are served as before. Loading an image of the study, other than by a batch run
  (`req/shell/batch`), pushes one browser history entry, `#<sha>`, without reloading the page; loading its common model pushes another, `#<sha>+model`. Back then
  unloads the model, and Back again the image, each exactly as the page's own Unload does: unsaved edits stay on this
  device and are offered again. Opening an address that names an image loads it as choosing it in Load study images
  would, and with `+model` loads its common model as Load Common Model would; someone the store does not let read the
  study's images is told so as for any image, as today. Unloading
  by the page's own controls leaves the address naming what is still open. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): Forward loads again what Back unloaded; an image the index does not hold yet
  (one from this computer, the Image Viewer's, or one added since the index was last written) has no address of its
  own, the address staying `/app/<study>`; an address naming an
  image the index does not hold loads nothing: an image already open stays open, and the address is replaced by what
  is open, as it is by one whose image could not be loaded; `+model` on an image with no
  common model loads the image alone and the address drops `+model`; entering Edit Mode on the model loaded keeps
  `#<sha>+model`, and Back unloads the model as Unload analysis does; with the study's index unreadable the index kept on
  this device answers, and with none the status line says "Could not read the study's images to find image <sha>." Test: `web-tests/test_image_address_page.py`.
  </details>

- `req/shell/image/cellsens` An Olympus cellSens image, a `.vsi` and its `_<name>_` folder, is one image: one row in the Drive dialog, opened in 2D or 3D like any other.
  <details>

  Set by the owner on 2026-11-16, for a study's Olympus IX83 images. cellSens saves an image as a `.vsi` file
  (its details) beside a folder `_<name>_` whose `stack1/frame_t_0.ets` holds the pixels. The Google Drive dialog
  lists the pair as one image row, named after the `.vsi`, and does not list the `_<name>_` folder. Opening it
  downloads the `.vsi`, lists the `_<name>_` folder and its `stack1` folder, and downloads the `.ets`: three requests
  more than a TIFF takes, all to Drive (approved by the owner on 2026-11-16); the two files are kept together as one
  image (`req/shell/drive/kept-images`). However the pair is reached, it opens whole, the shell's one way for every study
  (owner, 2026-12-09, after a study opened no image from its study index): Study Setup's index names each
  `.vsi`'s `.ets` and the pair's size, the two files' together, and keeps its `_<name>_` folder out of the study's
  folders, so a row of the index downloads the two with no listing; a `.vsi` reached by its id alone (a recent image
  with no copy on this device, a pasted file link, an index written before it named the
  `.ets`) asks Drive for its folder and lists it for the `_<name>_` folder, two requests more (approved by the owner
  on 2026-12-09); a copy kept on this device opens with none. The page reads the `.vsi`'s own details, never a guess: the pixel size, the
  z-step, each channel's name and its display colour; and the `.ets`'s slices, every channel of every one, stored
  uncompressed or as JPEG 2000. JPEG 2000 is decoded by OpenJPEG's WebAssembly build, fetched from jsDelivr at a
  pinned version only when such an image is first opened (owner, 2026-11-16, as libheif is for a HEIC). A stack
  opens in 3D, a single plane in 2D, both through `req/shell/image/open`'s contrast and channel rows. A `.vsi`
  whose pixels are stored otherwise (JPEG, PNG, a slide scanner's tiled pyramid) says why it cannot be read.
  From this computer, where a study opens local files (owner, 2026-12-09): the browser hands the page the one file
  chosen and never its neighbours, so a `.vsi` chosen alone waits, the status bar naming its `_<name>_/stack1/frame_t_0.ets`,
  and the next Load offers `.ets` files alone, opening at the `.vsi`'s folder where the browser's own picker can; the two
  then open as one image. Test:
  `web-tests/test_cellsens.py`.
  </details>

- `req/shell/image/channel-keys` The number keys 1 to 9 each show or hide one channel of the image, in the Image
  box's order.
  <details>

  Set by the owner on 2026-12-30: "The numbers should each be a show/hide for each image channel." Each channel
  the Image box lists has a key in the keys legend (`req/shell/image/keys`), on a row of its own over the views', the
  first nine from 1, the number pad's keys as the row's. Its label is the channel's name and its picture a small
  circle of the channel's colour, full while the channel shows and empty, its edge alone, while it does not.
  Held, it flips the channel
  until let go; a
  click on it keeps the channel shown or hidden, the same as its tick in the Image box. A key let go after another image
  has opened changes nothing in that image. Test: `web-tests/test_channel_keys_page.py`.
  </details>

- `req/shell/image/cursor` A study declares the image's cursor as data, by the states it reports; the shell draws it, a tool's own icon as the pointer while that tool is on.
  <details>

  Asked by the owner on 2026-12-18: the pointer over the image looks like the tool in use, set by the study as data and
  drawn by the shell. A study's `study.json` lists its `cursors`, each with `when`, the states it waits on as an
  action's (`req/shell/image/keys`), the ones the study reports, and either `cursor`, a CSS keyword, or `icon`, a
  selector of an `<svg>` on its page (a tool button's own icon), with `hotspot`, the point it acts at in the icon's
  units. The first whose states all hold is the cursor over the 2D image and over every mark drawn on it; none holding
  leaves the viewer's own. An icon is drawn 24 pixels across, white over a dark outline so it reads on dark and bright
  images alike, a crosshair where a browser draws no such cursor; an icon its selector finds no `<svg>` for is a
  crosshair, with an error naming it. No study's code or stylesheet sets the cursor of the shell's elements. Tests:
  `web-tests/test_image_cursor_js.py`, `web-tests/test_study_contract.py`.
  </details>

- `req/shell/image/download` Download Image, a download icon at the Image box header's right, saves the image's file; every Download asks where to save first.
  <details>

  Set by the owner on 2026-12-12, for uniformity with Download Analysis (`req/shell/extractions/save`) and Download Summary
  (`req/shell/summary/download`): once an image is open, the Image box's header carries Download Image after Unload image, a
  download icon alone, its tooltip "Download Image: the file as it was opened" (approved by the owner on 2026-12-12). It saves
  the file's own bytes under its own name, as they were opened, and is not there while only an image's preview shows, before
  Load Original. Each of the three downloads opens the browser's Save as dialog, its file's name offered, saving where and
  under the name the person picks and nothing when they close it; in a browser with no such dialog to offer (Firefox and
  Safari), or where it refuses to show one, the file downloads as before, the browser's own settings saying where. Test:
  `web-tests/test_image_study_data_page.py`, `web-tests/test_tagger_saga.py`, `web-tests/study_page_driver.mjs`
  (`web-tests/test_study_runs.py`).
  </details>

- `req/shell/image/edits` Every edit a study's tasks can make can be made from the image too, at least from its right-click menu, in edit mode; in view mode the menu offers none of them.
  <details>

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes), §3): the tasks guide the user
  through the edits; they are not the only place an edit can be made. Each study lists its model edits as its GT
  actions, and each one its tasks make is offered on the image as well, in edit mode (`req/shell/analysis/modes`),
  performing that same GT action, one row of Edit History: no edit is reached only from a task. The menu is the shell's
  (`req/shell/image/menu`), in the 2D viewer and the 3D view alike. Each study says
  which items it offers, in its own spec.
  </details>

- `req/shell/image/file-info` The image's name unfolds what the file says about the image, and nothing it does not say; its tags in the study show over that.
  <details>

  Changed by the owner on 2026-12-30, who found the details hiding what the page had read: Channels says what the file
  calls each channel, beside how many it holds. A cellSens image's details say how it was taken, as its `.vsi` has it:
  the microscope, the objective with its magnification and aperture, and the date (in UTC, the file giving no zone) up
  front, the software with its version; in More details the camera, its binning, each channel's exposure and the author.
  The date, the camera and the rest stand again among the fields below, as the file has them.

  Changed by the owner on 2026-12-30: "please make sure that all file readers extract all the properties from all file
  types they can handle." More details lists every property the file carries:

  - a TIFF: each page's tags, a later page's where they differ from the first's; ImageJ's Info, slice labels, display
    ranges and properties; OME's XML; Micro-Manager's, MetaMorph's, Zeiss's and FEI's own text; XMP, captions (IPTC)
    and the name of the colour profile. An OME-TIFF's pixel size and z-step set the image's scale, as ImageJ's do, and
    its microscope, objective and date stand up front.
  - a cellSens `.vsi`: every value of its tree, named by the channel, the frame or the device it lies in and by the
    tag's published name (Bio-Formats' list), or by the tag's number where it has none.
  - a photo: EXIF, XMP (the extended part too), captions, and each further block by its name; a HEIC's XMP and coding.
  - a PNG: its texts, the compressed ones too, and its colour, scale and offset chunks; a WebP: its coding, EXIF, XMP
    and profile; a BMP: its header.

  A text that is lines of "key = value", JSON or XML gives a field for each value; any other is shown whole, up to
  20,000 letters. A label the file gives two values is listed for each, the later numbered. What is bytes and nothing
  the page can read (a maker note, a lookup table) is still named with "base64…", and what only says where the pixels
  lie is still left out. Test: `web-tests/test_file_properties.py`, `web-tests/test_cellsens.py`.

  Folded at first: the field in µm and px, the pixel size, the bit depth, the ImageJ series, the
  microscope and date when the file names them (the lab's ImageJ exports never do), and the software that saved
  it (`web-tests/test_file_info.py`). Changed by the owner on 2026-11-13: each format pins the fields worth
  seeing, a HEIC or JPEG photo its field, bit depth, camera (make and model) and when it was taken (with
  its UTC offset), a PNG its field and bit depth, a TIFF the lines above; a study's `view.details` may name,
  per format (`tiff`, `heic`, `jpeg`, `png`), the fields it pins instead, by the labels the details show.
  Every other field the file carries is listed below them in More details, folded at first: a TIFF's tags
  and ImageJ header, a photo's EXIF (GPS included), JFIF and XMP fields, a HEIC's container (its images,
  thumbnails, auxiliary images and colour profile), a PNG's chunks. Set by the owner on 2026-11-24, in place of
  leaving them out: a field whose value is bytes (a maker note, an embedded profile, an XMP or IPTC block, ImageJ's
  binary metadata) is listed by its name, its value reading "base64…", dimmed, so that the field is seen to be there
  and its bytes are not spelled out; a list of more than 16 values says how many it holds ("64 values…"). A tag that
  only says where other data lies in the file (the pixels' offsets, a thumbnail's) stays unlisted. The bit depth is the file's
  own, even where the page shows the image in 8 bits. What the file does not carry goes unsaid: set by the owner on 2026-11-10, no
  line says the microscope or acquisition is missing, and with no image open the box names none and shows no
  details line (`web-tests/test_image_box_page.py`). Set by the owner on
  2026-11-24: an image the study's index holds (`req/shell/data/index`) shows the tags it carries there
  (`req/shell/data/tags`) in the Image box, as chips above its details; an image with none, or one the index does
  not hold, shows no such line (`web-tests/test_study_index_page.py`).
  </details>

- `req/shell/image/frame` A study names a box of the image to bring into view; the shell zooms and moves there at once, the same way in every study.
  <details>

  Set by the owner on 2026-11-20: framing is the shell's, a study saying only the box, in the image's pixels, and how
  much of the view it should fill (an area 0.6 of it, a single item 0.7, say). The shell zooms to that fill, at most 800%,
  only when the zoom now is more than half again too far in or too far out; a zoom inside that band is left as it
  is, so a step to the next area or book at much the same size moves the view without touching the zoom. It then
  glides the box's middle to the view's middle, as near as the image's edges let it. Changed by the owner on
  2026-11-30: no view switch is animated, so the shell moves the box's middle there at once, never gliding; key 4
  between the whole image and the area is immediate in every study (key T since 2026-12-30). Test:
  `web-tests/test_image_point_page.py`.
  </details>

- `req/shell/image/idle` Before an image, the viewer offers nothing that needs one, and its middle carries a tip (`req/shell/image/tips`).
  <details>

  Set by the owner on 2026-11-27, changed on 2026-12-19. From the page's first paint, before any study has arrived, until
  an image is open: the toolbar's Ruler, Zoom in and Zoom out are greyed out, the Minimap button is not there
  (`req/shell/image/minimap`), nor the toolbar's Model menu (`req/shell/image/model-preview`, changed by the owner on
  2026-12-31). The empty
  viewer's middle holds the tip card (`req/shell/image/tips`) and no word about Python; with tips turned off, it holds
  nothing. The words for the project (starring RaunTruth on GitHub, telling colleagues about it) are tips like any
  other, changed by the owner on 2026-12-20; until then one of them stood alone with tips off. Test:
  `web-tests/test_idle_view_page.py`.
  </details>

- `req/shell/image/keys` A study declares its keyboard shortcuts as data; the shell wires them and lists those
  that act now at the image's bottom left, as a keyboard's keys.
  <details>

  Changed by the owner on 2026-12-30: "The numbers should each be a show/hide for each image channel, and the above view
  options should move to the q/w/e keys." The view keys are **Q** Model, **W** Markings, **E** 3D / 2D, **R** Reset (the
  3D view's, `req/shell/viewer-3d`, from the toolbar) and **T** Tile, and **1** to **9** the channels
  (`req/shell/image/channel-keys`); each shows where it did before. The shell keeps these keys: a study's action on one
  is refused with an error naming it, never wired. The legend is drawn as a keyboard seen by the person working
  on it, in rows top to bottom: a study's own rows, Esc while it cancels something (`req/shell/drag/hint`), the
  channels, Q to T, and Shift, a wide key lower than the others, for the 3D view's Panning. Each row stands over
  the foot of the one behind
  it. Each key is a cap seen from about 38° over the desk: its top carries its letter and its picture, one unlike the
  others', and its front its label. The keys are dark on the dark page and off-white on the light one. On, a cap is lit
  blue from under it and its letter is blue, and nothing else says so: its picture, but for a channel's
  circle, and its label look the same on and off.
  Held or pressed, it is down. Between the keys the image takes the pointer. Accepted by the owner on
  2026-12-30: a person
  may tap a key and take its blink for nothing, a key acting only while it is held and a click on it keeping it. Where
  what follows says numbered views, 1 to 5, tiles or a dashed ring, it now reads so. Test:
  `web-tests/test_keys_page.py`, `web-tests/test_image_layers_page.py`,
  `web-tests/test_viewer3d_page.py`.

  Changed by the owner on 2026-12-08: side by side is gone, and the view keys are numbered with no gap: 1 Model alone,
  2 Markings, 3 3D / 2D (only where there is a stack) and 4 Tile (in edit mode, while a tile is open). Where what
  follows
  says 3 for side by side, or 5 for 3D / 2D, it now reads so. The 3D view's Panning tile stands in line with the tiles
  under it, its icon's left edge on theirs and its key in its corner as theirs are. Test:
  `web-tests/test_image_layers_page.py`.

  Changed by the owner on 2026-12-01: "View buttons shouldn't be disabled when irrelevant (before loading the model), they
  should be hidden." The tiles of 1 to 3, and 5 where there is a stack (since 2026-12-09 shown on any stack,
  `req/shell/image/views-2d`), show only while the image carries a model, as
  any other row whose key does not act; none stays in the tray faded. Where what follows says they stay faded, they are
  hidden instead. Test: `web-tests/test_image_layers_page.py`.

  Changed by the owner on 2026-12-29: Model and Markings never show in a study that keeps no GT actions, as the Image
  Viewer, which has no models; until then they always showed there. Test: `studies/viewer/web-tests/test_image_browser.py`.

  Set by the owner on 2026-11-16: every study's shortcuts are the shell's, each study saying what it supports and the
  shell wiring the keys, drawing the controls and adapting them. A study's `study.json` lists its `actions`, in the
  order the legend shows them, each with:

  - `id`, and for an action the legend lists, `label`, what it does in a word or two, and optionally `title`, its
    tooltip;
  - `keys`, each by its place on the keyboard (`KeyF`, `Digit1`, `Space`, `ArrowLeft`), after the modifiers held with
    it (`Ctrl+Backspace`, `Alt+ArrowLeft`), which must be exactly those; and optionally `hint`, how the legend writes
    them when it is not the first key's own name (`−/+`);
  - `kind` (`press` where the study says none, `req/shell/study/defaults`): `press`, acting once as the key goes
    down; `toggle`, the same, keeping something on or off; `hold`, on
    while the key is held and off when it is let go;
  - optionally `control`, the button it mirrors: the key presses it, it acts only while that button is shown and on,
    and the button carries the key, small, at its end; with none, the study's handler for it does what it does;
  - `legend`, `true` for a state of the image's view (a view held or kept on, a layer shown or hidden), listed in the
    keys legend, or `false` for anything else (a verdict, a step, an edit, a task's mode), its key shown only on its
    control, which is what an action saying neither is (owner, 2026-12-20, `req/shell/study/defaults`; refused, never
    wired, from 2026-11-16);
  - optionally `when`, the states the study reports that must all hold for it to act (`area`, `!look`), and `on`, the
    state that says a toggle or a hold is on (a toggle's control's own pressed or ticked state when none is named);
  - optionally `inField`, an element inside which a text field with the focus still lets the key act, and
    `ownControl`, that the key on a focused button, link or summary is that control's own.

  The study hands the shell only its handlers, by id, and its states, as they change; it listens to no key of its
  own for these. The shell hears every key once: a key acts only while its action does, never while typing in a field
  (but as `inField` says), with a menu, popover or dialog open, or as an input method composes, and once per press
  however long it is held, a held key let go wherever the focus went; only a key that acted is kept from the page, and its repeats while it is held, so a held Alt+← never takes the browser back.

  At the image's bottom left, over the image in the 2D and 3D views alike, the keys legend lists one row for each
  state of the view whose shortcut acts just now, in the study's order, the viewer's own last (the 3D view's Panning,
  `req/shell/viewer-3d`): what it does in a small label, its key beside it in a faded grey. A row is filled blue while
  its key is held, and a toggle's or a hold's while it is on, as Panning is; clicking a row does what its key does,
  a hold's click keeping it on or off. Changed by the owner on 2026-11-29: the views on number keys are numbered the same
  in every study, and the legend lists them first, in that order: 1 Model alone, 2 Markings, 3 Side by side (labelled Both since 2026-11-30, owner), 4 Area
  (in edit mode, `req/shell/analysis/area-key`) and 5 3D / 2D (only where there is a stack); every view of the five that
  makes sense for the study is offered. Each is a `hold`: its key shows the view only while held, the view as it was
  once let go, and a click on its row keeps it on or off, kept until clicked again; a numbered view declared as
  anything else is refused with an error naming it, never wired. A held row is ringed dashed, and unfilled with a blue
  border while holding it turns its view off. A row whose shortcut does not act just now is not shown, and with none the
  legend is empty. Changed by the owner on 2026-11-30, the numbered views drawn as tiles, as a map's layer picker draws
  its layers: in one row on no background of their own, under the other rows (the 3D view's Panning above them), each a
  small fixed icon of what its key shows, the same in every study, with its label on the icon's lower edge and its key in
  the icon's corner. On is a blue rim round the icon, held a dashed ring round it. The tiles of 1 to 3 (and 5 where there
  is a stack) stay in the row while an image is open, faded while there is no model for their keys to act on, so the
  tiles beside them never move; 4 shows only in edit mode, as before. A gap parts 1 to 3 from 4 and 5. Key 5 is one tile,
  never shown on, whose icon and label are the view a click turns to: 2D, the stack from above, while it is in 3D, and 3D
  while it is flat. The same day the owner corrected the first take, live pictures of the image open, to these icons. Changed by the owner on 2026-12-01: the 3D
  view's Panning is a tile too, an icon only (its name in its tooltip), much smaller than a view's, still above the
  views' row, its "shift" in the icon's top right corner as a view's key is; its icon is what a drag does now, a hand
  while panning and an orbit while a drag turns the view, rimmed blue while on.
  Set by the owner on 2026-11-17, the shell's own: Undo (Ctrl+Z, ⌘Z) and Redo (Ctrl+Shift+Z, ⌘⇧Z, Ctrl+Y)
  press their buttons in Analysis Tasks and so act only while those show and are on; typed in a field they are the
  browser's own text undo, and during a drag they do nothing. Test: `web-tests/test_keys_page.py`, the tiles
  `web-tests/test_image_layers_page.py`; the shell's Undo and Redo, `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/image/keys-look` The user sets how the keys over the image look: an old keyboard's or a laptop's,
  their size and their transparency.
  <details>

  Set by the owner on 2026-12-30: "I want to have the keys look be customizable, in the user settings, that switch
  between the old keyboard look and the laptop keyboard keys look", with "a slider to set the keys size and keys
  transparency" in the same place. Settings (`req/shell/account/settings`) has a part of its own for them, Keys on the
  image: Look, Old keyboard (`req/shell/image/keys`) or Laptop keyboard, seen from above and apart from each
  other, each a low sculpted
  cap, its key and picture on a top sunk in it and its label on the rim under that, lit the same way when on (the
  owner, 2026-12-30, of the flat keys tried first: "Your original look for the laptop keyboard made them look much
  nicer in terms of 3d modeling"); Size, 60% to 150%; and Transparency, 0% to
  80%. A few sample keys over what looks like an image follow the controls before Save. A user who never chose has the
  old keyboard at 100%, 20% transparent ("See-through looks nice"). The three follow the user. Test:
  `web-tests/test_keys_look_page.py`.
  </details>

- `req/shell/image/layers` What is drawn over the image is in layers of three kinds, bottom to top tools, model and edit, which the shell alone shows or hides, the same in the 2D and 3D viewers.
  <details>

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes), §1, phase B): the image-space
  layers are image, tools, model, edit glyphs; the shell owns their order and their show and hide, in the 2D and 3D
  viewers alike, and a study draws only into the layers it is handed. Every layer names its kind, and a layer asked
  for without one, or with another, is refused with an error naming the three: there is no default kind.
  - **tools**: what helps to look at the image and is not the model: the Edit History window's ring, the summary's
    mask, the study owner's areas, the walk's area frame. Always shown.
  - **model**: what the model is: outlines, marks, labels, the regions a model holds. Shown unless the user has
    turned the model off (the Show menu's toggle).
  - **edit**: what is there only to edit the model: handles, corner dots, the line being drawn. Shown only in edit
    mode (`req/shell/analysis/modes`), and never while the model is off.

  In the 2D viewer each kind is a group of the overlay, in that order whichever is asked for first, and a layer is a
  group inside its kind's, a study's drawing kept in its own. The 3D viewer's canvas painter registers a pass per
  kind and is called for each pass the shell shows, in the same order, after its frame is set; it reads no mode
  itself. What each study puts where is its own spec's: TestStudy's counted pixels and marks are model, its selected mark's
  ring edit.
  **Tentative**: the walk's area frame is a tool, not an edit glyph as the design's table has it, so that it still
  says where the walk is with the model turned off. What a study draws from the sandbox
  (`req/shell/study/sandbox/drawings`) is in these layers too, a mask of its in one that lies over the image and under
  all three kinds of shapes. Test: `web-tests/test_image_layers_page.py`, `web-tests/test_drawings_page.py`.
  </details>

- `req/shell/image/markings-key` Key W, the shell's in every study with a model, Markings, on while what is
  drawn over the image shows; held it shows the image without it.
  <details>

  Changed by the owner on 2026-12-30: the key is **W**, the numbers being the channels'
  (`req/shell/image/channel-keys`).
  Where what follows says 2, it now reads so, and 1, the model alone, is Q.

  Changed by the owner on 2026-11-30: the legend's tile is named Markings, rimmed blue while the markings show, like
  the Show menu's Markings ticked, its icon the image with its markings; holding 2 turns it off until let go. Until then it
  was No markings, filled blue while they were hidden, as below.

  Changed by the owner on 2026-11-29, correcting what the same day's change below made of key 1: that change was really
  the old 2D Markings, the overlay dropped, and it took key 1 from a study's model alone. Key **2**, the shell's own
  action (`req/shell/image/keys`), is No markings in the keys legend, filled blue while the markings are hidden,
  whenever the image carries a model, in view mode and edit mode alike; it hides the model and edit layers together and
  leaves the tools (`req/shell/image/layers`). The Show menu's first item, in the 2D and the 3D viewer, is Markings,
  ticked while they show, as it was in 2D before; key, legend row and menu item draw from one state. Key 1 is the
  model alone (`req/shell/image/views-2d`). No study
  declares an action on 2. Held, 2 hides the markings only until let go, and a click on its row keeps them hidden
  (`req/shell/image/keys`). **Tentative**: the
  markings' being turned off stays for the visit, across Enter Edit Mode, another image and another study, and the page
  opens with them on. Test: `web-tests/test_image_layers_page.py`.

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes), §1), as it was until the correction
  above: the model layer is drawn while a model is loaded and Show has it on, and key 1 toggles it. The key was the
  shell's own action, listed first in the keys legend as Model, filled blue while the model showed; the Show menu's
  first item was the same toggle, Model, in the 2D and the 3D viewer. One study's own key 1 was folded into it, and
  another's model-alone view left 1 for the Show menu, as Model alone. Until the correction this requirement was
  key 1's, named for the model.
  </details>

- `req/shell/image/menu` Right-clicking the image opens the study's menu for that point; the shell opens, places and closes it.
  <details>

  Set by the owner on 2026-11-20: the menu is the shell's, the study saying only which items it offers at the point
  clicked (a cell counter's Add a cell here and Delete this cell, say), each with what it
  does; a point the study offers nothing at leaves the browser's own menu. The menu opens at the pointer, inside the
  window, its first item focused, and closes when an item is chosen, on Escape, on a press anywhere off it and on the
  user's wheel over the image. A move of the view of the page's own (`req/shell/image/frame`) leaves it open: the item acts on
  the point that was clicked. While it is open the study's keys do not act (`req/shell/image/keys`). An item that does
  not apply at the point may stay on the menu greyed, saying why in its tooltip, and the study may add a plain line of
  note among the items; neither can be chosen (`{label, run}`, `{label, why}`, `{note}`). The 3D view
  (`viewer3d.js`) opens the same menu on a right-click let go where it was pressed, which the study's own drag (a
  right-drag between two pieces, say) does not count as, and a study may open it at a point itself (on a
  click on a faded item, say). A study in the sandbox answers its items after the click
  (`req/shell/study/sandbox/menu`). Test: `web-tests/test_image_point_page.py`, `web-tests/test_drawings_page.py`.
  </details>

- `req/shell/image/minimap` While an analysis's areas are worked, a minimap is embedded in the Analysis Tasks, under their strip's head: the whole image, the part in view outlined, the areas over it; it has no control of its own.
  <details>

  Changed by the owner on 2026-11-30: "we can drop the minimap control and just embed the gridded minimap in the analysis
  tasks area." It no longer floats over the image: no toolbar button, no opacity, no collapse or hide, and nothing kept
  of it on the device. It takes the tasks' width, and it is the one picture of the image the left bar holds. Test:
  `web-tests/test_image_box_page.py`. What follows is the minimap as it was.

  Set by the owner on 2026-11-26: "we don't need it for general viewing. The image is small enough. It's certainly
  needed for the GT tagging of areas, but before analysis stage - drop the minimap." The minimap and its toolbar button
  show only while the user annotates in a study that hands the viewer the areas of its walk
  (`req/shell/ground-truth/area-map`), and are absent from the page's first paint, before any study has arrived (set by the owner on 2026-11-27); there is none before Start, in plain viewing, while an Analysis File is shown read-only, in the
  Image Viewer or in Study Setup's image dialog, however far the image is zoomed. Its title reads Areas, each area is a
  button on it, and a click or a drag on it no longer moves the view. Its collapse, its hide into the toolbar's button,
  its opacity and their keeping stay as below; what below says of when it shows, and of moving the view by it, is
  replaced by this.

  Set by the owner on 2026-10-31. The minimap (a small picture of the whole image, the part in view
  outlined; never called a thumbnail, which is a file's picture in a list) hovers over the image's top
  left corner, headed "Minimap" and framed by a solid white border that sets it apart from any image;
  a click or a drag on it moves the view there. It shows only while the image is larger than the view:
  with the whole image in view there is nothing to navigate, and it would only cover the image's
  corner. A ^ at one end of its header collapses it to the
  header, and the same spot then shows v, which opens it again, so a second click undoes the first;
  an X at the header's other end hides it. A Minimap button in the toolbar, beside the Ruler, shows it
  again or hides it, pressed while it shows; hiding it folds the minimap into that button, flying there
  along an arc, and showing it unfolds it back out of the button (set by the owner on 2026-10-31; no
  motion for a user who asks the system for reduced motion); hovering over the button opens a popup choosing how
  see-through it is at rest, opaque at first and always opaque under the pointer. Whether it shows and its opacity are kept as the user's settings for the
  next visit. Dragging moves the image, wherever it starts, a label or the ruler's length included:
  no drag selects or drags the page's text (set by the owner on 2026-10-31). Only a glyph of a study's
  drawing that the user drags (a book's corner, say) moves alone, the image staying still under it, in
  every study and viewer (set by the owner on 2026-11-07). Scrolling up and down zooms around the pointer in small steps;
  scrolling sideways steps to the study's previous or next item (for a cell counter, the cell). The main
  area's toolbar holds the zoom at its right, and its tools wait for an image; a preview opened in Data
  Management (`req/shell/data/preview-images`) is one (set by the owner on 2026-11-04). Test:
  `web-tests/test_image_box_page.py`.
  </details>

- `req/shell/image/model-preview` The Model menu is there while an analysis is under way on the image or a model is
  shown on it, and while viewing shows the study's sample picture of its model to the left of its toggles, each of its
  toggles hiding and showing that picture's elements of it as it hides and shows them on the image.
  <details>

  Changed by the owner on 2026-12-31: "Why does the "Model" menu show before there's a model potentially showing? It
  shouldn't be there not just when the image isn't there, but also if not in the analysis stage yet." The menu comes
  with Start New or a model loaded and goes, closed, with Unload analysis or the image. Until then it opened before an
  image too, its sample picture showing what the toggles would do. Test: `web-tests/test_idle_view_page.py`.

  Set by the owner on 2026-12-19: "there might be an argument for showing a similar SVG to the management in the Model
  dropdown, just one that allows the user to see if they disable the width/cells how a sample image would look like
  (even before one is loaded). [...] This is just to allow show/hide of model elements, not changing the colors, etc."
  Asked for one sample picture rather than one per row, in this change, then: "I think the options should be to the
  right of the image, not below." The picture is the first of the study's view
  looks pictures (`req/setup/settings/looks`), drawn in the study's looks as Study Setup draws it; an element toggles
  govern carries `data-control` naming their keys, hidden while any is off, and one drawn only while it is off
  carries `data-off`. Each toggle the menu shows while viewing governs some element of the picture. While annotating
  the menu shows no picture. Test: `web-tests/test_study_looks_figures.py`, `web-tests/test_study_looks_page.py`.
  </details>

- `req/shell/image/open` The page reads and shows the image itself, the same way in every study; no study's code and no Python stands between a file and its view.
  <details>

  Set by the owner on 2026-11-07. The shell reads a TIFF (ImageJ hyperstacks, OME-TIFFs in one file and plain
  TIFFs; uncompressed, LZW, Deflate or PackBits), a HEIC (set by the owner on 2026-11-10: by libheif's
  WebAssembly build, fetched from jsDelivr at a pinned version only when a HEIC is first opened, in every browser)
  an Olympus cellSens `.vsi` with its pixels (`req/shell/image/cellsens`) and any image the browser decodes (PNG,
  JPEG), and opens it in
  the study's viewer: its channels in the file's own order, each under the name the file gives it and in the
  colour the file displays it in, a z-stack flattened (each pixel the brightest of every slice) and slice by
  slice. An ImageJ file's pixel size and z-step are read in µm whichever length they were saved in: µm as ImageJ and
  others spell it, nm, mm or cm, and a z-step in a unit of its own (owner, 2026-12-29), and the metre and inch ImageJ
  also knows; one in no known length gives no scale.
  Each channel's contrast is set once over the whole stack, never per slice, so signal that fades with
  depth still looks faded: between its 0.5% quantile and its 99.8% one, or the upper quantile the study's
  `view.upper` sets, its black point then lifted where its black-point method measures the background on the
  channel's histogram in that window (set by the owner on 2026-11-08). The method is a preference the viewer takes
  from the first that sets one of the image, the user, the study (`view.blackPoint`) and the file's format; the
  shell has the last two. `triangle`, the format's own for a TIFF of separate channels, puts the black point at the
  histogram's knee where the background's fall meets the signal's tail (Zack's triangle), each channel by its own
  histogram; `quantile`, a photo's (an RGB TIFF, a PNG or a JPEG) and any light background's, leaves it at the 0.5%
  quantile; `background` puts it 2.5 robust standard deviations (1.4826 median absolute deviations) over the
  background's median; `flattened` sets the white point too, leaving the darkest 1% of the flattened image black
  and its brightest 1.3% full colour, the window the owner set by eye on a study's stack (owner, 2026-11-08). What a study's `study.json` says of a channel (its name, description, whether it shows, its
  black point, its colour, coloured by depth) is only where that channel's row starts, every one of them the
  user's to change (`req/shell/channels/rows`). A file's display colours do not say which channel is which
  (a stack's may show DAPI red, and one study's files come in three arrangements). The channels still stay in the file's
  order: neither a study nor the shell reorders them or guesses which holds what, and what a study says of a channel
  goes
  by its place in the file (owner, 2026-12-30). A study whose `view.stretch` is false
  shows an 8-bit image as stored, a photo as the camera took it. A file the shell cannot read says why in the
  status line. Test: `web-tests/test_image_open.py`.
  </details>

- `req/shell/image/opens-fitted` Every image opens whole in the view, never above 100%.
  <details>

  Accepted by the owner on 2026-12-30: a person may expect a small image to fill the view, and it opens at 100%.

  Set by the owner on 2026-11-10, in every study and the 2D viewer. An image larger than the view opens shrunk to
  fit it; one smaller opens at 100%, centred in the view. The next image opens the same way, whatever the last one
  was zoomed to. Test: `web-tests/test_image_fit_page.py`.
  </details>

- `req/shell/image/proportions` No image is ever drawn out of its proportions.
  <details>

  A crop or picture narrower than its box shrinks as a whole.
  </details>

- `req/shell/image/scaling` Zoomed out, the 2D viewer shows the image averaged down, as a photo viewer does; from 100% up, its pixels as sharp squares.
  <details>

  Set by the owner on 2026-11-10, in every study. Below 100% each screen pixel shows the average of the image
  pixels under it, so fine detail, a node or a book's title, neither breaks into scattered dots nor speckles,
  even a phone photo shrunk six times to fit; from 100% up each image pixel is a sharp square. Test:
  `web-tests/test_image_scaling_page.py`.
  </details>

- `req/shell/image/screen-layers` What floats over the image area and is not the image is the shell's: one hint line, panels docked to its corners, and the menus; nothing else is drawn there.
  <details>

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes), §1, the split's second pull
  request). The image area's screen-space layers, each named on the page (`data-screen`):
  - **hint**: one line at the top middle, the shell's alone. A study or the shell says an instruction there while a
    gesture is under way (a lasso, a book's corners) and names how it is given up: the keys legend then
    shows Esc (`req/shell/drag/hint`), a click on it doing what the key does (owner, 2026-12-30; until then the line
    ended with "Esc cancels"). One instruction at a time; a new one replaces it.
  - **dock**: a column down each side of the image area, its top and its bottom corners: the minimap top left, the
    keys legend bottom left (`req/shell/image/keys`), a study's item card top right (a selected cell's, say) and
    Edit History bottom right. A side's panels stack and never overlap: the bottom one shrinks first, scrolling
    inside. A study names the corner of each panel it has, as data on the panel; the shell puts it there. The
    `over-image` slot is retired.
  - **menu**: the right-click menus and the popups, placed by the shell (`req/shell/popups/placement`).
  - **busy**: the cover over the view while a step runs; **notice**: the shell's notice over the view.
  Anything else drawn over the image area, outside the image's own layers (`req/shell/image/layers`), is a fault:
  the shell-states sweep looks for it in every state it reaches. Test: `web-tests/test_shell_states_page.py`,
  `web-tests/test_study_contract.py`.
  </details>

- `req/shell/image/tips` While no image is open, the viewer's middle shows one tip,
  the page's or the study's own, which anyone can page through, put away or keep from showing on startup.
  <details>

  Changed by the owner on 2026-12-30. On a person's very first visit, a device that has seen no version of the site,
  the tip shown first is one with no role mark; paging reaches every tip, and later visits open on any. Test:
  `web-tests/test_idle_tips_page.py`.

  Set by the owner on 2026-12-19, its texts approved that day. Every tip goes to anyone: none is chosen by who the user is
  or the role they have in the study, since a tagger here may run a study elsewhere. A tip is data: the page's in its
  catalog, numbered 1 up and never renumbered, and a study's in its `study.json` under `tips`, numbered 101 up. A tip
  says what it needs of the study or the device (a model, areas, annotating, opening from Google Drive, images opened
  there lately, a keyboard, being signed out), and shows only where that holds.
  A tip about a feature retires on its own the first time the feature is
  used (a key, a control), which waits for the user's next save of their settings
  (`req/shell/account/sign-in`), so another device may still show it (unsupported, issue 1693:
  `web-tests/test_tip_closed_by_use_page.py`). The tip on show when the page opens stays while it still fits as the
  study arrives, so the card never changes under the reader. The card says "Tip #n" at the end of its top row (never
  how many there are: they page round and round), a small ‹ and › on its two sides paging through the tips that fit,
  and the tip's title and text, keys drawn as key caps. Its foot starts with the box "Don't show tips on startup",
  kept for the user as it is ticked, the card staying; no button closes one tip for good, "too complicated to
  explain" (the owner, 2026-12-29). Esc puts the card away until the next visit, unless a menu or a dialog is open
  for it to close. The foot ends with "Show me" where the tip points at a control on screen, which rings that
  control for a few seconds and darkens nothing. Tip 31's foot also offers "Copy link", putting the site's address
  on the clipboard and saying "Copied" for two seconds (the owner, 2026-12-22, issue 1753).
  A tip about something a user may not have noticed, or that its words
  alone leave hard to picture, carries a picture above its words, set by the owner on 2026-12-21: that part of the page
  drawn as it looks, in the page's colours and theme, with a little of what surrounds it, unchanged, and an arrow to
  what the tip names (tip 16's address bar, with arrows to the study and the image).
  The owner, 2026-12-29, of tip 6 (the stack turned, slid and seen from the top, each key lit as it is pressed): "The
  animation is fantastic and helpful. If this helps you consider how other tips should be, use this." So every tip that
  teaches an act plays it: the pointer comes and clicks, or the key goes down, and what it does shows. One that only
  names a thing stands still (tips 16 and 37), and one with nothing to show has no picture (tip 31).
  A tip for one role alone says which, by an icon, a colour and a word before its title: Taggers or Owners, the tip's
  `for` (the owner, 2026-12-29: a tip about another role's work confuses, though it is "still interesting to know").
  One for everyone, viewing included, has no mark, as "everyone does that anyway". It marks a tip and hides none. The
  mark, the title and the number share the card's top row.
  A tip whose words name a dialog, or Study Setup, has those words as a link that opens it (the owner, 2026-12-30: "Can
  we have a "link" in the tip, that opens the settings dialog on the right place?", and the same for the other tips that
  say where to click). The link presses the page's own control for it, so it does what that control does; where the page
  does not offer that control to this person, the words are plain. A link to a part of a dialog brings it into view and
  rings it as Show me does. Test: `web-tests/test_keys_look_page.py`.
  The card stands in the viewer's middle, across and down (the owner, 2026-12-29), and is one size for every tip, so
  ‹ and › stay put; the picture takes the room the words leave. It must be clear that it is "not a regular part of
  the system UI" (the owner, 2026-12-29): it floats on a shadow, tinted in the accent unlike any panel, a light bulb
  on its top edge.
  Animations replace pictures and pictures replace words (the owner, 2026-12-21): a tip's words say only what its
  picture cannot show, as tip 34's "Scroll up and down to zoom; sideways to roll." beside a mouse wheel turning each
  way over the 3D view. While animations
  are off, each stands still on its most telling frame, the act done. Closed tips are the
  list the other tips keep ("Tips you have seen"); tips turned off is
  Settings' "Tips in the empty viewer", and both follow the user. Shown only before an image opens, never while one
  loads. Each key a study or the page declares is named by a tip that retires on it. Tests:
  `web-tests/test_idle_tips_page.py`, `web-tests/test_tips_cover_keys.py`.
  </details>

- `req/shell/image/toolbar` The toolbar has no Show menu: the views are the keys legend's tiles; the shell's Model menu holds the controls a study declares as data, and Frame the tile while areas are tagged; its right is the viewer's tools.
  <details>

  Changed by the owner on 2026-12-19, looking at every study's Show and Model menus: "you can drop the '2d/3d' option
  unless a 3d image is showing", then "I don't think we need fancier words and random disabled buttons. And if there are
  only different views in that menu - we don't need them - it's already on the bottom left of the viewer." The Show
  menu is gone: its Markings, Model and 3D or 2D were the keys legend's tiles 2, 1 and 3 (`req/shell/image/markings-key`,
  `req/shell/image/views-2d`), which stay. Its last item, Frame the tile, is not a view: it moves to the top of the
  Model menu, the shell's, there only while the study tags areas (`req/shell/ground-truth/area-map`) and never greyed
  out; a study with no Model controls of its own shows the Model menu only while it is there. Test:
  `web-tests/test_study_contract.py`, and the ground-truth tasks' test of a study that tags areas.

  What follows was set before, kept for the record.

  Changed by the owner on 2026-11-29: "The 'Show' button on the image viewer top bar should not be from a study, it
  should be from the viewer. Moreover - the contents of 'Show' should be uniform by viewer. The controls that each study
  adds for the showing/editing of the model should be a second button, and it too should be in the shell, and each
  study should just supply the controls it wants rendered inside that dropdown button." Show is the viewer's own menu,
  holding the same items in every study that uses that viewer: first in both, Markings (what is drawn over the image,
  on or off, on key 2, `req/shell/image/markings-key`; changed by the owner on 2026-11-29 back from Model, which it was
  for a few hours of that day); then in the 2D viewer Frame the tile (the ground-truth walk's,
  `req/shell/ground-truth/area-map`); in the 3D viewer Model (the model alone; Model alone for those hours) and Side by
  side, and 3D or 2D, No markings having become the shell's Markings. An item that does not
  apply now (no model, no walk) is greyed out, never removed. Model is a second menu, the shell's, after Show: the
  controls a study declares in its `study.json` (`modelMenu`: toggles, a row of choices, a slider, a colour, each with its
  key, label and tooltip, and groups of them, a group shown only while a choice it names is made where it says so), drawn
  by the shell in one look and heard by the study's code; a study
  declaring none has no Model menu, so a study that brings only an algorithm adds no control there. A study adds nothing
  to the toolbar itself (`req/shell/study/sandbox/panels`). Set by the owner the same day: a study's item card may keep its own options menu.
  Test: `web-tests/test_study_contract.py`, `web-tests/test_toolbar_menus_page.py`.

  What follows was set before, kept for the record.

  Set by the owner on 2026-11-07. At the toolbar's left the study chooses how what it extracted is drawn over the raw
  image (what to show, how wide, how faint); the left bar holds none of those. At its right, beside Zoom, are the
  viewer's own tools (the ruler, the minimap, the 3D view's Look from). Set by the owner on 2026-11-10, a
  study says, as data in its `study.json` (`view.hide`, naming `ruler`), which of the viewer's tools it
  does not show, and the shell reads it there: a study whose photos have no scale hides the ruler.
  Set by the owner on 2026-11-27: the viewer has no grid; the ruler measures what a grid was for. Test: `web-tests/test_viewer3d_page.py`.
  </details>

- `req/shell/image/views-2d` In either viewer with a model, key Q shows the model alone, and on a stack key E
  switches between the 3D viewer and the 2D viewer, with a model or without; all the shell's, in every study.
  <details>

  Changed by the owner on 2026-12-30: the keys are **Q**, Model, and **E**, 3D / 2D, the numbers being the channels'
  (`req/shell/image/channel-keys`). Where what follows says 1 or 3, it now reads so.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1348), where this and `req/shell/image/keys` disagreed: key 3
  and the Show menu's 3D or 2D act on any stack, with a model or without, and its tile shows wherever there is a stack.
  Test: `web-tests/test_viewer3d_page.py`.

  Changed by the owner on 2026-12-08: "I'm not sure there's much use for the side-by-side view. Let's drop it." Side by
  side is gone from either viewer, its key, its legend tile and the Show menu's Views; 3D / 2D moves to key 3. In the 3D
  viewer the model alone shows over the stack's box in black, as the 2D viewer shows it over the image. Test:
  `web-tests/test_image_layers_page.py`, `web-tests/test_viewer3d_page.py`.

  Changed by the owner on 2026-12-08: the two viewers look at one place. Switching to 2D puts the image point the 3D
  view turns about at the 2D view's middle, at the 3D view's scale there, whatever the 3D view's tilt. Switching back
  with the 2D view unmoved puts the 3D view back as it was, tilt included, so a held 3 changes neither view; with it
  panned or zoomed, the 3D view looks straight down on what the 2D view showed, at its scale, keeping the area cut
  away in edit mode (`req/shell/analysis/area-key`). A 3D view a study aimed while the stack was flat stays as aimed.
  No study frames either viewer on a switch; the switch is instant, never animated. Test: `web-tests/test_viewer3d_page.py`.

  Changed by the owner on 2026-12-07: a stack's 2D view is the real 2D viewer, its flattened planes in their channels'
  colours with the study's 2D layers over them, in the place of the grey picture from straight above. Key 5 and the Show
  menu's 3D or 2D switch a stack between the two viewers, in any study, with a model or without; a flat image has no
  key 5. Which of the two a stack opens in is `req/shell/study/viewer-choice`'s. Test: `web-tests/test_viewer3d_page.py`.

  Changed by the owner on 2026-12-09 (#1347): while the 3D view's Slices range is narrowed, the stack's 2D view
  flattens only the slices in that range, each pixel the brightest of them, so what is drawn and annotated in 2D is
  what the 3D view shows; the whole range, as a stack opens, flattens every slice. Test: `web-tests/test_viewer3d_page.py`.

  Changed by the owner on 2026-11-30: "make sure the view changes are done by the shell, and not the studies ... this is
  an image-viewer and rendering layers change." The toggles behind keys 1, 3 and 5, what is kept and what is held, their
  keys legend rows (3D | 2D as two halves) and the Show menu's Views and 3D or 2D are the shell's in the 3D viewer too;
  the page's `imageView` and `flat` are the view on show. A study sets what a step of its own opens with (a step
  that opens flat, say) through `shell.views`, the keys held still applying over it, and draws the view the shell
  says is on. Test:
  `web-tests/test_image_layers_page.py`, `web-tests/test_viewer3d_page.py`.

  Set by the owner on 2026-11-29, with the one numbering of the view keys (`req/shell/image/keys`): Model alone and Side
  by side work in the 2D viewer too, once in the shell for every study that uses it (the shell's test study
  among them), as a study's own did in 3D. Model alone, on **1**, hides the image and keeps the model's layers over
  black; Side by side, on **3**, puts the image alone beside the image with the model, at the same zoom, in one view. At
  most one of the two is on. Each is a hold: its key shows it while held, a click on its legend row keeps it, and the
  Show menu's Views, Model and Side by side, are the same two, greyed out while there is no model. Each image opens
  with neither. **Tentative**: the image alone is to the right of the image with the model, which keeps its place, and
  turning Side by side on does not change the zoom. Test: `web-tests/test_image_layers_page.py`.
  </details>

- `req/shell/image-cards` Open Image and Study Setup's Images & Models draw an image as the same card, from one piece of code.
  <details>

  Changed by the owner on 2026-12-15, after the build was verified. Open Image draws its cards as one flat list with no
  head; the heads Study Setup draws are its folders' (`req/setup/images-models`).

  Set by the owner on 2026-12-15. The card of `req/shell/drive/dialog` (thumbnail, tags over name and description,
  size, the model's icon, Wanted) and its group heads are drawn by one module both pages use; what differs between
  them (a checkbox before the thumbnail, what stands at the right edge, one image chosen or many, how they are
  grouped) is told to it, and it asks nowhere which page it is on. No hidden tag (`req/shell/data/hidden-tags`) is
  drawn on a card of Open Image. Test: `web-tests/test_image_dialog_page.py`, `web-tests/test_setup_images_saga.py`.
  </details>

- `req/shell/image-viewer` The Image Viewer: the page with no study's tools, the one it opens on.
  <details>

  A study with no panels and no actions (`studies/viewer/`): it loads any TIFF or PNG and opens it in the viewer
  its shape asks for (owner, 2026-11-03): a z-stack (a TIFF's Z axis, or the pages of one that names none of its
  axes) in 3D (`req/shell/viewer-3d`), a flat image in 2D. Load being its only step, the Image box stays open once
  the image has loaded (owner, 2026-11-03). It shows each
  channel, up to 8, under the name the file gives it (an OME channel name, an ImageJ label, never
  ImageJ's own made-up "c:1/3 - …") and in the colour the file displays it in (an ImageJ LUT, mixed
  colours included), leaving what the file does not say to `req/shell/channels/rows`; the image box says what the file
  states, its scale only when the file gives one in µm. A side bar it leaves empty gives its room to the image, and it
  has no ground truth, so a local image earns no notice about sending one. A TIFF opens uncompressed or
  compressed with LZW, Deflate or PackBits. Test: `web-tests/test_image_channels.py`,
  `web-tests/test_study_runs.py`, `web-tests/test_compressed_tiff.py`, `web-tests/test_viewer3d_page.py`.
  </details>

- `req/shell/kept-lists` A list the page redraws keeps each row whose item stays, so the focus, the choice and the list's place survive the redraw.
  <details>

  Asked by the owner on 2026-12-13. One piece of the page keeps a list's rows from one redraw to the next
  (`web/base/kept_children.js`), lent to a study as `shell.kept`: a row whose item stays is the same row, one whose item
  is gone is removed, a new one is made. Open Image's tag chips filter the listing in place: the chip clicked keeps the
  focus, an image chosen stays chosen while it passes the filter, and the thumbnails are not read again. The area's
  step buttons in the Ground Truth Tasks stay the same buttons as they are redrawn, so the keyboard stays on a step
  whose count or done mark changes. Test: `web-tests/test_kept_children_page.py`, `web-tests/test_image_dialog_page.py`.
  </details>

- `req/shell/left-bar/edges` Each box's left edge is coloured by its state, folded or open: green, orange, red, or none where it has nothing to say.
  <details>

  Set by the owner on 2026-11-29, so that a bar with every box folded still says where things stand:

  | Box | Green | Orange | Red | No colour |
  |---|---|---|---|---|
  | Image | an image of the study's store | | an image from this computer | no image |
  | Analysis | the model is Final (`req/shell/ground-truth/final`), on view or being edited | a model that is not Final, or an analysis begun with nothing run or marked | in edit mode on a model another person saved last (`req/shell/analysis/others-model`) | no model on the image |
  | Summary | the model is Final and the area it counts is the study's | the model is not Final | the area it counts is not the study's (the mask warning shows) | no model, nothing counted or marked yet, or no Summary |

  Changed on 2026-11-29 (phase D of [the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes)): the Analysis edge is the
  model's own, a file shown read-only and a model in view mode included, no longer what the tasks last said. Changed on
  2026-11-29 (phase E): red in edit mode on a model another person saved last, over green or orange. Test:
  `web-tests/test_left_bar_page.py`, `web-tests/test_tagger_saga.py`, `web-tests/test_model_to_lock_saga.py`.
  Set by the owner on 2026-11-29, after the release: nothing said why a box had its colour or what would change it.
  Hovering a box's title says both, for each colour: Image red, opened from this computer so nothing uploads, and
  opening it from the store saves to the study; Analysis orange, not final until its tasks are done, red, another
  person saved it last, green, final; Summary red, an area the user drew is counted and the mask's button counts the
  study's again. A tooltip, so not page text for approval (`ui-text-approved`). Test: `web-tests/test_left_bar_page.py`.
  Set by the owner on 2026-12-01, a tooltip on the title being one nobody thinks to hover: an orange or red edge carries
  a round mark of its colour at the box's top-left corner, folded or open, and hovering it (or its keyboard focus) says
  that reason in the page's own tip box, not the browser's tooltip; a click on it neither folds nor opens the box. A
  green edge has no mark, its reason staying on the title. Test: `web-tests/test_left_bar_page.py`.
  Changed by the owner on 2026-12-30: Summary's edge follows Analysis's, orange while the model is not final and green
  once it is, red where the area it counts is not the study's; orange, it carries no mark of its own, Analysis's saying
  why. A press on a mark shows its reason at once, as a (?) does. In an analysis begun with nothing run or marked yet,
  where the study has an algorithm to run, Analysis's mark reads "Nothing is analyzed yet: press Run algorithm to
  start." Tentative: where the stage lets nobody edit, it reads "The algorithm's own result: nobody has checked it. The
  study is submitted, so it can't be edited.", "published" in the Published stage. Tests:
  `web-tests/test_left_bar_page.py`, `web-tests/test_annotate_mode_page.py`.
  </details>

- `req/shell/left-bar/folding` The left bar's three boxes are always there; one waits, folded to its title and inert, until the stage before it is done, and opens as that ends.
  <details>

  Changed by the owner on 2026-12-30. A box that folds shows the page's fold triangle before its title, right when
  folded and down when open; a waiting box shows none and keeps its room. Test: `web-tests/test_left_bar_page.py`.

  Set by the owner on 2026-11-24, in place of drawers numbered by step, checked when done and summing up what was done
  in their titles. Changed by the owner on 2026-11-29: the boxes stand apart again, three boxes with a gap between
  each and a border of their own all round, no longer drawers joined in one panel, and being open is no longer marked
  by an accent bar (the edge says the box's state instead, `req/shell/left-bar/edges`). Each box is a title row,
  with no number, no check and no picture beside a title. Load is open until an image is in and folds then (it stays
  open for a preview, Load Original being what comes next, and in a study with no step after it). Analysis waits until
  an image is open, and opens as one is. Summary waits until the image carries a model, and opens as it does. A
  waiting box is folded to its title alone, dimmed, and does nothing when pressed; folded, any box shows its title and
  nothing else, its header's links and icons included. Between those a box stays as the user left it: a click on a
  folded one, anywhere on it, opens it, a click on an open one's header row, but for the
  controls in it, folds it, and a drawer opening or folding
  slides, the ones below sliding to their new places (none where animations are off). Another image, or Unload, starts
  over. Test: `web-tests/test_left_bar_page.py`.
  </details>

- `req/shell/left-bar/shells` The shell lays out the whole left bar, Image, Analysis and Summary; a study only fills its parts of them.
  <details>

  Changed by the owner on 2026-11-26: the first box is titled Image, its own button still Load; where what follows names
  the box Load, it is this one.

  Set by the owner on 2026-11-24, in place of the four boxes Load Image, Processing, Ground Truth Tasks and Summary.
  The left bar has three boxes, the shell's own: Load (the image, its details and channels); Analysis, which holds the
  choice of Start and Load (`req/shell/annotate/choice`), the run of its algorithm, and Analysis Tasks, the study's
  tasks, while the user annotates (`req/shell/ground-truth/tasks`); and Summary (what the result adds up to), which
  waits until the image carries a model and then shows beside the tasks. A study adds no box anywhere: it fills
  `tasks` and `summary`, and a box it puts nothing in is not shown (the Image Viewer has Load alone). A box's header
  carries its title at the near edge and its own actions at the far one, shown while the box is open: on Load,
  unload image; on Analysis, Unload analysis and Download Analysis; on Summary, Download Summary. Test:
  `web-tests/test_study_contract.py`, `web-tests/test_left_bar_page.py`, `web-tests/test_tagger_saga.py`.
  </details>

- `req/shell/left-bar/static` The left bar stays open: nothing collapses it, and it has no chevron and no Steps label.
  <details>

  Set by the owner on 2026-11-07, in place of the collapsing bar of 2026-11-03: no chevron at its top, no narrow
  Steps strip, and dragging the gutter stops at the bar's narrowest rather than collapsing it. A collapsed state
  kept on the device from before opens the bar.
  Test: `web-tests/test_left_bar_page.py`.
  </details>

- `req/shell/left-bar/width` The left bar drags wider or narrower (remembered; a double click restores it); there is no right bar.
  <details>

  Folding or unfolding a box never changes the bar's width. Set by the owner on 2026-10-31: the page
  has no right bar.
  </details>

- `req/shell/load/button` In a study opening from this computer alone, Load opens an image from it and shines until one is open; "unload image" on the box's header closes it.
  <details>

  No study the site publishes opens from this computer alone (`req/shell/load/from`); the shell keeps the case for
  its own tests. The left bar's Image box holds the image: its name and what the file says
  (`req/shell/image/file-info`), its channels (`req/shell/channels/rows`), and at its foot Load, which opens the
  computer's own file chooser, filled and glowing until an image is open and a plain button with a blue border
  after. Load sits at the foot, not in the box's title, so the title keeps its place whether the box is folded or
  open. Set by the owner on 2026-11-24, in place of an Unload button beside Load: once an image is open the box's
  header carries a link, "Unload image", at its right, shown while the box is open and not while it is folded, so
  that the line of controls to load with looks as it did before the image. It clears the page back to before any image:
  no image, no minimap, the steps starting over at Load image, the boxes folded as at first, and the
  study starting over too, its panels as they were before any image; Python, if it has started, lets the image go. Test:
  `web-tests/test_image_box_page.py`.
  </details>

- `req/shell/load/from` Only the Image Viewer opens files from this computer; every study opens images from Google Drive.
  <details>

  Set by the owner on 2026-11-27: the Image box's controls are the shell's, and take the form the study's `files.from`
  gives them as soon as the page has read its study.json, never waiting for Google Drive to answer whether the visitor
  may open the study (`web-tests/test_idle_view_page.py`).

  Set by the owner on 2026-11-04. A study's `files.from` lists where it opens images from, `local` (this
  computer) and `store` (its storage system, Google Drive), and every study lists at least one. The Image Viewer, which makes no
  ground truth, opens from both; a study whose images and ground truth live in
  Drive, from Google Drive alone, with no way to a file on the computer. Corrected by the owner on 2026-11-04: the
  Image Viewer is the only study that may use local files, not one limited to them. Where Load reads from is no
  setting of the user's.

  Set by the owner on 2026-12-30: a study that opens from one place has one button, bearing that place's logo; one
  that opens from more has a drop-down on it, listing each place with its logo, the button itself opening from the
  first. So the Image Viewer's button is that of the storage signed in with, Google Drive's for nobody signed in (the
  owner, 2026-12-31), and its drop-down lists every storage system the site has
  and this computer; a study with a root lists its own system alone, so it has no drop-down
  (`req/shell/drive/systems`). Test: `web-tests/test_image_line_page.py`, `web-tests/test_storage_systems.py`.
  </details>

- `req/shell/load/recents-tip` A tip bubble points at the image selector when an image opened from Drive is one of the recent ones.
  <details>

  When an image chosen in the Google Drive dialog opens from this device (`req/shell/drive/kept-images`), a bubble beside
  the image selector (`req/shell/load/selector`), its arrow pointing at it, says "To load recent files click here". Its ×
  closes it for good, and so does opening the selector, which is what it asks for. Each tip has an
  id, and the ids of the tips closed are kept in the browser (listed in Manage storage's settings as
  "Tips you have seen"), so a closed tip never shows again, after a reload too. Test:
  `web-tests/test_drive_cache_page.py`.
  </details>

- `req/shell/load/selector` In a study opening from Google Drive, the Image box's top line picks the image: a selector of the images opened lately, newest first, each saying how long ago; and the store's button, with a drop-down where the study opens from more than one place.
  <details>

  Changed by the owner on 2026-12-30. An image's Drive folder is the owner's arrangement and is never named to a
  person here: an image from Drive shows its name and, under it, the tags the study's owner gave it, where this
  device's copy of the study's index holds them; a file on this computer still says "This computer". Two images of one
  name are told apart by their tags, where the owner chose to give any. Test: `web-tests/test_image_line_page.py`,
  `web-tests/test_storage_page.py`.

  Set by the owner on 2026-11-04, in place of Load and its dropdown (`req/shell/load/from`). The Image box's first
  line, above the image's details (`req/shell/image/file-info`, titled Image Properties... since 2026-12-12) and its channels, holds a selector
  looking like the header's study switcher: its face names the image open, or, before one, says "Recently
  Opened" (set by the owner on 2026-11-24, in place of "Choose an image"); it opens on the last 30 images opened in the study on show, newest first, the first (the one opened
  last) selected, so Enter opens it (set by the owner on 2026-10-31: an image opened in another study is
  irrelevant here). Each shows its name and where it is, beside that place's small logo: in Drive, the folders under
  where it was opened from, so two files of one name stay apart; for a file on this computer, "This computer". Each
  carries a small tag of how long since it was last opened: "<1h" within the hour, then whole hours ("3h"), days
  ("6d"), months ("2mo") and years ("1y"); one opened before the page kept that time carries none. An image is one
  entry however often it is opened. Set by the owner on 2026-12-09, as a browser's own suggestions let one go: the row under the mouse,
  or with the focus, shows a × at its right edge, and the × (or Delete on the focused row) takes the image off the list,
  opening nothing, the list staying open; one from Drive goes from the list of every device the user signs in on, a
  file from this computer with the browser's reference to it. Choosing one from Drive opens the copy kept on this device
  (`req/shell/drive/kept-images`), with no download, and downloads it again only when none is kept; offline, one
  not kept is greyed and opens nothing; online, one kept here carries the offline mark (`req/shell/offline/mark`).
  Choosing a file from this computer opens the file itself, as it is now,
  after the browser asks the user to allow it to be read again: the page keeps the browser's reference to the
  file, never a copy (set by the owner on 2026-11-04); a file moved, deleted or refused says so and opens nothing.
  The browser keeps such a reference only where it lets a page choose files itself (Chrome and Edge); in any
  other the list holds the images from Drive alone. With none opened yet the selector says so. At the line's right,
  a button bearing the store's logo, with a drop-down where the study opens from more than one place
  (`req/shell/load/from`), whose This computer opens the computer's own file chooser; the button
  opens the Open Image dialog (`req/shell/drive/dialog`), offline too. Until an image is open, the
  selector, or when it lists nothing the store's button, is filled and glowing, as Load is (`req/shell/load/button`). Set by the owner
  on 2026-11-24: the line holds no Unload button, so its controls stand where they stood before the image; the box's
  header carries "Unload image" (`req/shell/load/button`). The selector's list
  is as wide as the selector at least, and wider where a name or a place needs it, up to 480px (set by the owner
  on 2026-12-09, where it stayed inside the left bar), past which a long one is cut short. The references to files on this computer stay with this
  device, listed in Settings among what is kept on this device only (`req/shell/account/settings`), and the
  privacy policy says they are kept. Test: `web-tests/test_image_line_page.py`, `web-tests/test_storage_page.py`.
  </details>

- `req/shell/load/study-images` Open Image lists the study's images as one flat list sorted by name, never grouped, the study's tags as filter chips above.
  <details>

  Set by the owner on 2026-12-30. A funnel and the words "Show only" stand before the tag chips, saying that they
  filter; with no chips neither shows. Test: `web-tests/test_image_dialog_page.py`.

  Accepted by the owner on 2026-12-30: a person may see Study Setup list the images in another order than Open Image,
  and both stay: Study Setup goes by folder, which a member is told nothing of.

  Changed by the owner on 2026-12-15, after the build was verified. Open Image lists every image the index holds, less
  the hidden ones, as one flat list sorted by name, with no group head and nothing folded: there is no grouping tag. The
  settings file's `group` key is no longer read or written, and a settings file holding one keeps it as it is. A chip
  stands for each tag the listed images carry, every tag alike; with chips on, an image shows only when it carries every
  tag a chip on names. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15. The grouping tag is set and cleared from a multi-value tag's menu in Study
  Setup, Group Open Image by this tag (`req/setup/tags-panel`), in place of the Group Load by select; the cards and
  group heads are drawn as `req/shell/image-cards` says; no hidden tag (`req/shell/data/hidden-tags`) is a chip, a
  group or on a card. What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-11-17. In a study with a study index (`req/shell/data/index`), the Open Image dialog
  (`req/shell/drive/dialog`) lists every image the index holds, less the hidden ones (`req/shell/data/hidden`), in
  groups, one per value of the multi-value tag the study file names for grouping (`req/shell/data/tags`). Set by the
  owner on 2026-12-09 (missingbulb/RaunTruth#1391): folder is no part of it. A study naming no grouping tag lists its
  images as one flat list, by name, with no group head; `folder` is no longer a grouping, and a study file naming it
  lists flat too. Grouped by a tag, a group per value, its head `<tag>: <value>`, in the values' order; an image with
  no value of it sits in a last group, "No <tag>" (Tentative). Each group's head is its name and, small and in
  brackets, how many images it holds, with no folder icon; its images are folded away until a click on the head
  unfolds them, another click folding them again. Tentative: a group stays as it was left while the page lives, and
  where the list is a single group it is open. Each row shows what the dialog shows of an image
  (`req/shell/drive/dialog`), the image's tags, and its description under its name; to a study owner a hidden image
  shows, marked hidden. A TIFF's picture comes from its folder's previews file (`req/shell/drive/previews`), read once
  one of that folder's images scrolls into view. A row marks no image "new". Set by the owner on 2026-12-09: above the
  list a chip stands for each tag the listed images carry, `folder:` ones apart, in the tags' order; a click turns a
  chip on or off, and the list shows only the images the chips on let through. Tentative: two chips of one multi-value
  tag let through an image carrying either value; chips of different tags let through only an image carrying each;
  with none on, every image shows. A group the chips leave empty is not shown, and a list they leave empty says "No
  image carries these tags." Set by the owner on 2026-11-18: the index Load last read is kept on this device, the
  latest five studies', and offline the dialog lists from it just as online, an image not kept on this device greyed
  as the offline dialog greys one (`req/shell/offline/default`). The grouping tag is set in Study Setup, which offers
  every multi-value tag the study's images carry. Test: `web-tests/test_image_dialog_page.py`,
  `web-tests/test_study_index_page.py`.
  </details>

- `req/shell/memory/no-growth` Memory does not grow with use.
  <details>

  Opening image after image, running the study's actions again and moving its controls leaves the
  page, its worker and the Python inside holding no more than the last time it did the same thing
  . Held for the shell, on a stand-in study: the bridge in Python's worker hands back what it hands out, and the page
  opening
  image after image and switching study and back keeps no more nodes, listeners or heap (owner, 2026-12-20: no
  study-specific memory test). Test: `web-tests/test_memory_page.py`.
  </details>

- `req/shell/offline/default` Offline by default: a page opened once online opens again with no connection, and runs whatever is already on this device.
  <details>

  Set by the owner on 2026-11-02 (the airplane case), with no step from the user. Every visit keeps
  a copy of the whole site's own files on this device, the one release the build lists in
  `offline.json` with each file's SHA-256, each checked against that list and refetched only when it
  changed. With no network the page then opens at its own address and at every study's, from that
  copy, in each form the site answers online: `/app` and a study's address with a trailing slash lead where
  the site redirects them (set by the owner on 2026-11-10). A study whose Python is already on this device runs; one whose Python is not says so: it
  needs the internet once, or Make Available Offline (`req/shell/offline/per-study`). It says so plainly, not as an error
  and with no traceback, the spinner stopping, the network dropping as the study's own modules load too (set by the owner on 2026-11-03). An image kept on this device (`req/shell/drive/kept-images`,
  `req/shell/offline/per-study`) opens: offline, the Open Image dialog lists from the study's index as last read (`req/shell/drive/dialog`),
  or, with none kept, the images kept here.
  The status bar's online icon (`req/shell/status-bar/online`) shows it, the network's tooltip and its
  Network tab saying the page is offline too. No
  network is the browser saying so, or the site not answering, asked every 30 seconds all session long and every
  5 seconds while offline, while the tab is shown: a hidden tab asks nothing, and asks once it is shown again if
  that long has passed (set by the owner on 2026-11-13), so the network going mid-session shows within 30 seconds and coming back within
  seconds, even with a release that landed meanwhile still being copied (set by the owner on 2026-11-04), the browser saying online or not, and a Wi-Fi's
  sign-in page answering in the site's place counts as no network. What the page is doing follows it, set by the
  owner on 2026-11-03: a study whose Python could not load loads it once the network is back, with no reload;
  an open Google Drive dialog greys what cannot open once it goes and reads its folder again once it is back, and
  an image it could not download says the internet cannot be reached; an open Prepare for Offline popup reads the
  study's folder and counts again, and offers Download again after a run the network cut short, what it kept
  staying kept; a signed-in user's settings sync, the version is checked and the site's copy brought up to date.
  What needs the network says so in
  its tooltip and does nothing: Sign in with Google, opening a new GitHub issue, Submit New Study
  Request, Add my Study and Data Management (`req/shell/data/mode`). A change to a setting that follows the user (`req/shell/account/sign-in`) waits and is saved once the network is
  back. A visit the browser cannot reach a copy for, never opened online, shows the browser's own
  offline page: no site opens there. Nothing here installs the site as an app or asks the browser
  for anything. Test: `web-tests/test_offline_page.py`, `web-tests/test_background_tab_page.py` (a hidden tab).
  Set by the owner on 2026-11-24: in the avatar's menu an action offline holds shows the status bar's offline
  icon beside it and its words struck through with a red line, the words keeping their own colour, in the place of the dimmed
  look held controls have elsewhere; it does nothing all the same. Test: `web-tests/test_offline_page.py`.
  </details>

- `req/shell/offline/mark` What is available offline says so, quietly: a study, and an image from Google Drive.
  <details>

  Changed by the owner on 2026-12-30. In the Storage tab a study's mark stands in the row's right-hand column, where
  the button Make Available Offline stands for a study that is not, so one column says it for all; the button that
  keeps more images of a marked study stands before it. Test: `web-tests/test_storage_page.py`.

  Set by the owner on 2026-11-02, so the user knows before doing anything what works with no network
  (`req/shell/offline/default`). A small green mark, the same everywhere, an arrow into a tray for saved on this device,
  follows a study whose Python is all on this device and, for a study with a Google Drive folder of its own, at least
  one of its images too (set by the owner on 2026-11-07), or a study with no Python, the Image Viewer, which needs
  nothing beyond the site's own copy the page keeps (set by the owner on 2026-12-02; its mark says so: "Available
  offline: this study needs nothing beyond the site, which is kept on this device."), in the header's switcher and its Storage
  section, and an image kept on this device, in the Google Drive dialog's rows; what is not available
  offline carries nothing. Set by the owner on 2026-11-27, in place of the image selector's images carrying none: the
  selector's list is the user's on every device, so listing an image says nothing of this one, and an image from Drive
  kept here carries the mark there too, between its place and its age; offline, one not kept is greyed
  (`req/shell/load/selector`). The owner set on
  2026-11-04 that the mark states a state rather than prompting an action, so it is green, with no
  question-mark pointer; assistive tech is told what it means: the study runs, or the image opens, without the internet.
  The owner set on 2026-11-06 a tiny tooltip on it, "Available for offline", and that in a Drive row it sits before what
  the image holds (2D, 3D), which every image shows (the nor-finder pack's row-indicators-edges). Tests:
  `web-tests/test_storage_page.py`, `web-tests/test_image_line_page.py`.
  </details>

- `req/shell/offline/per-study` Each study can be made available offline from the Storage tab, after a popup with what it takes and how long.
  <details>

  Changed by the owner on 2026-12-30. The popup lists each image with its size and names no folder. Test:
  `web-tests/test_offline_page.py`.

  Set by the owner on 2026-11-02, nothing in it happening until the user asks. The Storage tab
  (`req/shell/storage/manage`) opens with **Install as an app** beside its total (the owner's look of 2026-12-19; an
  **Offline Settings** block held it from 2026-11-07): only on the user's click does the page offer the
  browser's install, an icon that opens the site in its own window, offline too; until then the
  page names no app manifest, so the browser offers none unprompted. Where the browser has no install
  button of its own to call, the tab says where that browser's own menu has it. Each study's section
  that is not available offline (`req/shell/offline/mark`), and each with a Google Drive folder of its own (`files.drive`),
  has **Make Available Offline**, which opens the **Prepare for Offline** popup, a list of what that takes: first its
  Python, a row ticked and greyed, since the study cannot run without it, with the size still missing (Python itself
  counted when it is) or saying it is already on this device; set by the owner on 2026-11-10, the files its page fetches
  beyond Python that its `study.json` names to keep offline (`offline`, pinned addresses, such as a text
  finder's model) go with it, the row then named **Python and models**; then every image reachable from its Google Drive folder,
  its subfolders included, each with its folder and size, ticked, to untick one by one or all at once. Below the list
  the popup carries no text of its own (set by the owner on 2026-11-07); its button at the right says what the choice
  downloads, **Download 320 MB Now**. A choice larger than how much more the browser lets the site keep is refused,
  saying so. Download asks the browser
  to keep the site's storage until the user deletes it, downloads with its progress shown and can be
  stopped, and ends saying what is now on this device and whether the browser agreed to keep it.
  Set by the owner on 2026-12-07, the progress shows as it comes, byte by byte: the row downloading is filled as far as it has come
  and says "45% of 164.8 MB", the rows still to come are dimmed, and each row in is marked kept (`req/shell/offline/mark`); the line
  below the list says which file of how many is downloading, how much of the whole is in, the speed over the last few seconds and the
  time left, "Downloading 2 of 6 · 98.9 MB of 869.3 MB · 12.4 MB/s · 1 min left"; the Download button is gone while it runs, and the
  status bar shows the call (`req/shell/status-bar/calls`).
  When Google throttles the downloads (`req/shell/drive/throttle`) it stops and says so. Test: `web-tests/test_offline_page.py`,
  and `web-tests/test_offline_progress_page.py` for the progress.
  </details>

- `req/shell/onedrive` A study, and an image opened by its link, may be in OneDrive, personal or of an organization.
  <details>

  Set by the owner on 2026-12-31. As for Dropbox (`req/shell/dropbox`), what the page does for a study is the same;
  the store answers for what differs. The owner asked not to "find one-to-one replacement for existing API calls",
  but to serve each process in the way that suits Microsoft: questions asked at one moment go out as one request, up
  to 20 together; opening a study asks its root, what is in it and what the person may change there at once; a file's
  version, sum and place come with every listing. A file is read and saved by a request of its own. OneDrive tells a
  file's contents by a sum of its own, met as Dropbox's is (`req/shell/dropbox/checksums`), and refuses a save made
  from an older file.

  A shared folder is first looked at without being added to what the person has opened; its link is taken up for good
  only when something in it is not reached otherwise. Test: `web-tests/test_store_contract.py`,
  `web-tests/test_onedrive_store.py`, `web-tests/test_store_traffic.py`.
  </details>

- `req/shell/onedrive/approval` A person whose organization must approve the site is given a page to send its administrator.
  <details>

  Asked for by the owner on 2026-12-31. Where an organization lets only its administrator approve a site, the page says
  so wherever they signed in, with a link to rauntruth.com/microsoft-approval: how to approve it, opening Microsoft's
  own approval for the organization, what it asks for and why, where files go, and how to limit or undo it. It asks for
  what signing in asks for. It is published where the site has a Microsoft app, and listed in the sitemap. An
  administrator who approved it comes back to a page of the site that says so. Test:
  `web-tests/test_published_site.py`, `web-tests/test_onedrive_study_saga.py`.
  </details>

- `req/shell/onedrive/pictures` A photo in OneDrive shows OneDrive's small picture of it.
  <details>

  Set by the owner on 2026-12-31, by the call Microsoft keeps after 2027-04-01: "Let's not implement something that
  will only live for 4 months." Until then a browser may be refused the picture, and the photo shows none. Asked for as
  Dropbox's are (`req/shell/dropbox/pictures`); a TIFF's comes from its folder's previews file. Test:
  `web-tests/test_onedrive_setup_saga.py`.
  </details>

- `req/shell/onedrive/sharing` A Fix makes or takes off a OneDrive study folder's link open to anyone.
  <details>

  Set by the owner on 2026-12-31. OneDrive makes a link for one audience and deletes it, and never changes it to
  another, so a new link is a new address and the study is known by the old one. The link the study is found by
  is not taken off here, and Study Setup says why, with an email that sends us the new one. A link made here for a study
  found by another is shown with an email that sends us its address; Add my Study puts it in place of the one pasted.
  This is not made smoother, on purpose: the owner means the coming work on how studies are found to replace both
  lines and their emails (2026-12-31).

  OneDrive tells whom a folder is shared with to its owner alone; to anyone else Study Setup says so, and offers no Fix
  for a link they are not told of; a row whose sharing could not be read never says OK. Test: `web-tests/test_onedrive_setup_saga.py`.
  </details>

- `req/shell/onedrive/sign-in` A person may sign in with Microsoft, personal or work, for their studies and settings.
  <details>

  Set by the owner on 2026-12-31, as Dropbox's is (`req/shell/dropbox/sign-in`): one sign-in at a time, bringing its
  own storage. Microsoft's key lasts an hour and is renewed with no window for a day from the sign-in; the page then
  asks for a click. The
  settings are one file in the person's own OneDrive, `Apps/RaunTruth/rauntruth-settings.json`. Test:
  `web-tests/test_onedrive_study_saga.py`, `web-tests/test_settings_question.py`.
  </details>

- `req/shell/page-state` The shell's controls are drawn from one page state, and change only it.
  <details>

  Set by the owner on 2026-10-31. Which image is open (or being read), and the minimap's mode and
  opacity, live in one page state in the shell (`web/study/page_state.js`). Loading and unloading an image
  change that state, and every control showing a part of it (Load and Unload, the image's name and
  details, the channels, the view, the minimap and its toolbar button) redraws from it; no control
  reaches into another to change it. The steps (`req/shell/steps`) are a state of the same kind. Test:
  `web-tests/test_image_box_page.py`. Set by the owner on 2026-12-13, a control watching several fields of the state
  is redrawn once for one change of it. Test: `web-tests/test_page_state_js.py`.
  </details>

- `req/shell/popups/placement` Every popup, menu and floating panel opens inside the window, whatever the place of what opened it.
  <details>

  Set by the owner on 2026-11-29, after a study's card options opened past the window's left edge: "solve this once and
  for all, for all popups". One piece of the shell places them all (`web/base/placement.js`), the shell's and each
  study's, which a study reaches through the shell: a menu, a popover, a context menu at the point clicked, a hover
  popup, a tip's bubble, a help text and the floating editor over an image. Each opens on its own side of what opened
  it (under a menu's button, beside a help mark, at the point of a right-click); where that side has no room it opens
  on the other, then shifts along to stay at least 8 px inside each edge of the window; where it still does not fit,
  its size is capped and its content scrolls. One that opens over what opened it, as the avatar's menu does
  (`req/shell/header`), keeps that margin only as far as what opened it does, so that its picture does not move. It is placed again as it opens, as its content changes, and as the
  window, the left bar or a scroll moves what opened it. The same placement holds in every engine the page supports
  (`req/shell/browsers/supported`): it is the page's own, not the browser's anchor positioning. Test:
  `web-tests/test_popups_page.py`, opening every popup of the study pages and Study Setup's, on the first page that
  shows it, with what opened it at each corner of a small window.
  </details>

- `req/shell/processing/algorithms` A study's list of algorithms marks one default, which is the one the page runs; a (?) beside Run algorithm says how it works and how it scored.
  <details>

  Changed by the owner on 2026-12-07 (`req/shell/batch`): the batch run is on the study's own page and runs the default
  algorithm, as Start does; it chooses none.

  Changed by the owner on 2026-11-30: "the (?) icon should be round, not oval. It should be the standard (?) control we
  have everywhere else." It is the page's round help mark, its size the same as everywhere else. Test:
  `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-29: "Don't remove 'How the analysis works.' Collapse it into a (?) popup button beside
  Run algorithm." The fold and the fold within it are gone; a (?) beside Run algorithm, the page's help button, opens a
  popup holding the default's description, its precision and recall and its stamp as below, and then how precision and
  recall are scored (`req/shell/processing/scoring`), one after the other. It shows wherever Run algorithm does
  (`req/shell/processing/runner`), and a study with no algorithms has none. Where what follows says fold, it now reads
  the popup. Test: `web-tests/test_algorithm_choice_page.py`.

  Set by the owner on 2026-11-25 (`req/shell/analysis/start`): the page offers no choice of algorithm. The study's `list`
  marks exactly one entry `"default": true`, stated and never taken from the order; a list marking none, or several, is the
  study's error: Start runs nothing and says on the status line that the study names no default algorithm. Once an analysis has started, the Analysis box holds a fold
  under the study's runner, How the analysis works: the default's `about` as a Markdown outline, ending in bold with its
  precision and recall and what they were measured on, its `note` beside it, where it has them; its stamp from Review on
  (`req/shell/processing/stamp`); and, folded within, how they are scored (`req/shell/processing/scoring`). No algorithm's
  title or icon is shown as a choice. The study reads which one runs (`shell.algorithm`: `ready`, `key`, `title`, `default`,
  `list`, `on(fn)`), and a batch run on Study Setup, which runs any of them, chooses through `choose(key)`
  (`req/setup/batch`). What follows is how the list was shown before, kept for the record.

  Changed by the owner on 2026-11-24: the list is not atop a Processing box but in the Start dialog
  (`req/shell/analysis/start`), a box of rows with how the chosen algorithm works plain under it, nothing to unfold;
  the left bar holds no list, and says which algorithm ran.

  Set by the owner on 2026-11-13: what two studies each drew for themselves is the shell's,
  so every study with more than one algorithm shows it the same way. Changed by the owner on 2026-11-14: the algorithms
  are data the study contributes, and the shell does the deciding. A study keeps, where its layout says (`req/shell/study/layout`), its
  `list`, a JSON file of `[{key, title, icon, about}]`, the first its default, and its `metrics`, a JSON file of
  `{measured, versions: {key: {precision, recall, note}}}` that its lab writes; no study code builds either for the
  shell, and an entry may carry fields of the study's own. The shell joins the two and draws a list at the top of
  Processing, each entry its icon, title and `(P .xx · R .xx)` where measured, its tooltip saying what they were measured on; under it a fold,
  How the *title* algorithm works, the chosen one's `about` as a Markdown outline, ending in bold with its precision
  and recall and what they were measured on, its `note` beside it. An algorithm with no precision and recall shows
  neither. The study reads the choice (`shell.algorithm`: `ready`, `key`, `title`, `on(fn)`) and runs it; it draws no
  list of its own. Test: `web-tests/test_study_contract.py`, `web-tests/test_algorithm_choice_page.py`.
  </details>

- `req/shell/processing/runner` The Analysis box's runner is the shell's: one Run algorithm button runs the study's default algorithm, its steps in order, from Start New on and only while the image carries no model, the Analysis Tasks hidden while it shows; a study adds no control to it.
  <details>

  Set by the owner on 2026-12-31: while a run is under way the button is disabled, and pressing it again starts no second
  one. Test: `web-tests/test_python_sandbox_page.py`.

  Changed by the owner on 2026-12-07 (`req/shell/batch`): the batch run that presses the runner for each image is on the
  study's own page, from the avatar's menu, not on Study Setup.

  Changed by the owner on 2026-11-30: "'Run Algorithm' should be available only after 'Start new'", and "when 'Run
  algorithm' is showing after starting a new run - it should be above the GT tagging tasks. Which might themselves be
  hidden until you run the algorithm. Basically have the two controls mutually exclusive." Run algorithm, and its (?),
  are not shown before Start New (the owner chose hidden over greyed out the same day), nor after Resume, Load
  Common Model or Load from File; after Start New they show while the model stands on the study's empty one, and the
  Analysis Tasks show only once they are gone. The study's own marking on the image is unchanged. What follows of
  Run algorithm beside Start, before an analysis, no longer holds: a batch run on Study Setup still presses the hidden
  button. Test: `web-tests/test_tagger_saga.py`.

  Changed by the owner on 2026-11-29: Run algorithm shows only while the page's analysis is none, the image carrying no
  model, and while Start's run is under way; once a model is on the image, in view mode or edit mode, there is none,
  and running the algorithm again is Unload analysis, then Start. Changed by the owner on 2026-11-30
  (`req/shell/analysis/start`): a model standing on the study's empty one, no algorithm run under it, counts as none
  here, so Run algorithm stays offered over it, in edit mode too, until an algorithm has run or, since 2026-12-13
  (`req/shell/ground-truth/run-first`), anything is marked on it. **Tentative**: before an analysis has started, Run
  algorithm, beside Start, starts one as Start does, which runs it; Start is still the step that shines. Test:
  `web-tests/test_algorithm_choice_page.py`.

  Set by the owner on 2026-11-29: "The algorithm 'execute' button in Analysis should be uniform. The actual algorithm to
  execute should be from each study, but the control, and the runner code (the pyodide and libraries loading) should be
  uniform. A new study with a new algorithm and nothing else should add zero UI controls - only the algorithm to
  execute." And: "Each study gives a chosen algorithm to execute. I'll live with several steps. There are no parameter
  settings or choices in the UI." The shell draws one Run algorithm button in the Analysis box, the same in every study.
  A step of the study's `phases` that the algorithm runs names its Python `action` in place of a button; Run algorithm
  calls each such action in order with the default algorithm (`req/shell/processing/algorithms`), waiting for one to
  answer before the next, and the study's logic may add arguments to a call (`starting(action, algorithm)`), never a
  control. The study says when its own steps are done (`req/shell/steps`), as before. Its panels hold no run button,
  no choice of reader, no threshold or other setting. Start presses Run algorithm for the user
  (`req/shell/analysis/start`), and a batch run on Study Setup presses it too (`req/setup/batch`). Test:
  `web-tests/test_study_contract.py`, `web-tests/test_study_runs.py`.
  </details>

- `req/shell/processing/scoring` The popup of How the analysis works says, after the description, how the study scores its precision and recall.
  <details>

  Changed by the owner on 2026-11-29 (`req/shell/processing/algorithms`): no fold; the popup beside Run algorithm holds
  How precision and recall are scored after the algorithm's description, shown whenever the study's metrics carry it.

  Changed by the owner on 2026-11-25 (`req/shell/analysis/start`): with no list to stand beside, the (?) is a fold, How
  precision and recall are scored, inside How the analysis works, shut until opened; a study whose metrics carry no
  `scoring` shows none.

  Set by the owner on 2026-11-18: every study's precision and recall can be explained, so the method is shown, not
  only the numbers. The study's metrics file carries `scoring`, a short Markdown outline of how its scorer counts,
  which the lab writes there from the scorer itself, so the explanation is always the one the numbers were counted
  by. The shell draws a (?) at the right of the list, titled How precision and recall are scored, and a click on it
  opens and closes that outline under the list. A study whose metrics carry no `scoring`, or that names no metrics,
  shows no (?). Set by the owner on 2026-11-23: the outline, "The scoring", is shown when the (?) is clicked, and hidden otherwise. Test: `web-tests/test_algorithm_choice_page.py`.
  </details>

- `req/shell/processing/stamp` From Review on, each score shows its stamp: algorithm version, dataset SHA, freeze date and a link to the GT commit.
  <details>

  Set by the owner on 2026-11-22 (WP8 of `dev/requirements/study-stages-spec.md`). The lab's freeze (`req/lab/freeze`) writes, for each version
  in the study's metrics file, a stamp `{version, dataset_sha256, frozen, commit}`. In the fold How the analysis works (set by the owner on 2026-11-25; it was under the algorithm list) the default algorithm's stamp
  is shown as one line: the freeze date, the algorithm version, the first eight hex of the dataset SHA and, once the lab
  has named the commit that holds the frozen ground truth, a link to it on GitHub. Metrics with no stamp (every Develop study) show no line,
  and an algorithm whose score carries none shows none. Test: `web-tests/test_algorithm_choice_page.py`.
  </details>

- `req/shell/python/file-bytes` A study's algorithms run on the image file as it is stored, never on what the viewer shows.
  <details>

  Set by the owner on 2026-11-07. The study's Python opens the file's own bytes, exactly as they came from this
  computer, Google Drive or the device's copy, and every algorithm reads only what it reads from them. Nothing the
  viewer does (its contrast, the channels shown, the black and white points, the 3D view) reaches Python, so the
  same file gives the same result however it is viewed. Narrowed by the owner on 2026-11-20 (#1059): this holds for
  the algorithms, a study's run; a ground-truth tool may work in the page on the pixels the shell decoded from the
  file (the image's planes, before any of the viewer's settings), so that tagging needs no Python. Test:
  `web-tests/test_study_runs.py`.
  </details>

- `req/shell/python/on-run` Python starts only when the user runs an algorithm.
  <details>

  Set by the owner on 2026-11-07, replacing Python's start at the page's opening: nothing in viewing an image
  needs Python (`req/shell/image/open`). While the page is open, the files Python and the study's packages need
  are kept on this device in the background, when they are not there yet, and nothing runs; the first Run starts
  Python from them, and the status bar names each stage (downloading, with the megabytes so far, only for what
  is not on this device; starting Python; reading and installing the packages; loading the study, in the study's
  own words; then the algorithm's own progress). Later runs reuse the running Python. A study with no step to run, the
  Image Viewer, names no Python in its `study.json` (set by the owner on 2026-12-02): it has no algorithm package, and
  its offline copy keeps no Python. With no network and the
  files not all here, the status line says the study's Python is not on this device, plainly and not as an error,
  before any Run; once the network is back they are kept, with no reload. Online, the server they come from not
  answering (down, or refused on that network), it says that server did not answer, never that the internet cannot be
  reached, also plainly (set by the owner on 2026-12-18, `req/checks/host-matrix`). The page fetches
  every module the study's folders hold on the release (its offline list) and hands them over before the study's
  entry is imported (`req/shell/study/sandbox/algorithm`); a name they lack, as scipy's and scikit-image's optional
  imports are, is asked of no one. Test: `web-tests/test_python_files.py`,
  `web-tests/test_study_runs.py`, `web-tests/test_host_cells_page.py`.
  </details>

- `req/shell/python/one-call` Python is reached through one generic call.
  <details>

  The shell's Python runtime runs the study contract the lab runs too (`lab/README.md`; the owner, 2026-11-17: each
  study gives one algorithm entry point that both the page and the lab run). It opens a file with the study's
  `read(path)`; `run` runs one of its `VERSIONS` on it, and any other action one of its `STAGES` on the last run's
  answer, which stays in Python. An answer comes back as JSON, its arrays as bytes. A version can ask the page
  for nothing (`req/shell/study/sandbox/algorithm`). A version or stage that takes `damaged` is handed the image's
  damaged areas with every call
  (`req/shell/data/damaged`), `[[[x, y], ...], ...]` in the image's pixels, `[]` for none. It never names a study's
  action. Test: `web-tests/test_study_runs.py` runs TestStudy
  through the bridge in Pyodide and through the real worker in the page.
  </details>

- `req/shell/python/packages` A study's Python needs only the packages its `study.json` names.
  <details>

  Every module of the study's own Python imports in the page's Python with those packages alone, as the page picks
  them, nothing they might pull in added. Set by the owner on 2026-12-20, in place of each study's test running its
  algorithm through the bridge: what the algorithm answers is the study's own tests', the bridge carrying a run is
  TestStudy's. Test: `web-tests/test_study_imports.py`.
  </details>

- `req/shell/rendering/no-rebuild` The page draws again only what changed: a part of the page it would put back as it was is left in place, so nothing on show blinks when the page learns something that leaves it the same.
  <details>

  Set by the owner on 2026-12-14: while Drive's logo turned in the status bar, opening the study switcher made each
  study's icon blink between the generic one and its own. Each answer the page took from Drive drew the switcher's
  rows again, new rows whose icons loaded anew; the owner asked for a guarantee across the page that nothing is
  re-rendered unless it has to be. The switcher keeps
  each study's row while the study stays listed, changes in it only what changed, and loads a study's icon again only
  when its icon changes; once a study's own icon shows, the generic one does not come back. Across the page, every
  page test fails when a part of the page is taken away and put back as it was; the page draws such a part again
  through its redraw helper, which changes only what differs. A part that must be drawn anew is marked
  `data-redraws` with its name, only once the owner approved that place, each listed with the approval in the
  nor-finder pack's `redraws-approved.txt`. Tests: `web-tests/test_study_switcher_icons_page.py`,
  `web-tests/test_redrawn_page.py`, and every page test.
  </details>

- `req/shell/rendering/outside-text` Text the page did not write itself, such as a file's name, a tag or a description, shows as that text wherever the page puts it, and never as markup that changes the page or runs.
  <details>

  Set by the owner in #1486: every place that built markup as a string had to remember to escape what it took in,
  and one forgotten escape let whoever names a file put script on the page of everyone who opens the study. Markup
  is written only through the shell's `html` template, which escapes each value by where it stands: as text, in a
  quoted attribute, as a link's address (a web address only), as a style, or as a set of attributes; a value is
  refused in a tag's or an attribute's name, an unquoted attribute, an event handler, and inside script, style or
  textarea. Only markup made so reaches the page; markup the page itself holds is marked `trusted`, each place
  listed with the owner's approval in the nor-finder pack's `trusted-markup.txt`, and a study's panel writes its own
  with the same `html`, in its frame. Tests: `web-tests/test_markup_js.py`, `web-tests/test_dom_helper_page.py`,
  `web-tests/test_image_dialog_page.py`, `web-tests/test_redrawn_page.py`.
  </details>

- `req/shell/report/action-log` Each page keeps a log on this device of what the user did, the errors it met in full and how often each thing was done, within a budget, for a problem report, and sends it nowhere.
  <details>

  Set by the owner on 2026-12-17: a log of actions, usage counts and errors, kept on the device only, hyper-conservative
  about storage. The Study page and Study Setup each keep their own log, the same code over a database of its own
  (IndexedDB), never one shared. Each is held to 256 KB and 21 days, the oldest going first, and keeps at most 50
  distinct errors. A record is a code from the shell's table (any other is not written, only counted) with one short
  value, and says so where it is an error of the study's own. The same action again straight after is one record
  counting the repeats, so a hundred small edits are one record; a click on the image and a right-click are counted,
  never written one by one; no position, coordinate or typed text is logged. Each page load is a session of its own,
  so two tabs, of one study or two, never write into each other's records; a report quotes the current visit's
  lines, then an earlier visit's under a line saying so. An error is kept whole: its kind, message, stack, causes,
  where it was met (the page, Python and its traceback, the worker, the service worker, a file that could not load,
  the content rules, the browser's warnings), the site's version, and the 30 records before it; the same error again
  counts, its first kept, and past ten new errors a minute the rest are only counted. Messages are cleared of
  emails, keys and tokens in addresses, and long ids. A count of every code is kept apart, by week for 8 weeks and,
  summed, for the weeks before them, and outlives the log's pruning. The records follow the OpenTelemetry log model,
  in the order they were made. Tests: `web-tests/test_client_log_page.py` (the budget under a storm, the days, the
  repeats, the two pages apart, the codes declared and never taken back), `web-tests/test_problem_report_page.py`.

  Changed by the owner on 2026-12-29: the log as copied or downloaded carries nothing a reader does not need. A record
  has no number of its own, its place in the file saying its order, and names no scope where the shell made it; a value
  is kept without quotes; the counts are the weeks and the sum of those before them; the table of the codes' words stays
  in the page. A log kept in the earlier form is read in this one. Test: `web-tests/test_client_log_page.py`.

  Changed by the owner on 2026-12-17: what the status line says in red is the page telling the person of something it
  handled (a sign-out during an image's download, a file refused), not an error. It is a line of the log, its first
  words, after any opening "Error:", with any file's name masked, and it neither keeps a stack nor marks the report
  icon. Test:
  `web-tests/test_problem_report_page.py`.

  Set by the owner on 2026-11-03. Each control the user clicks, ticks, chooses or sets is logged by its
  fixed name (`req/shell/report/control-names`), and never what they type; opening a study, an
  image (where from, its size and slices) and a step done are logged too, and kept apart from them the errors
  the page meets: an error in the status line, and a script error the page did not catch. No image's or
  folder's name is logged: a control that shows one (Load's recents, the Drive list, the image's name, a
  file name Save… lists, the Data Management tree and folder view, the Storage tab, the lists in Settings) is logged by what it is. The log keeps the last
  200 entries in the browser, so a report filed after a reload still has them; Settings lists it among what is
  kept on this device only, with its size, to clear (`req/shell/account/settings`). The privacy policy says it is kept. Test:
  `web-tests/test_problem_report_page.py`.

  Changed by the owner on 2026-12-19: the requests to Google Drive are logged by the item's own name and id
  (`req/shell/report/drive-log`); Drive's sharing guards the names, and the user sees the log a report attaches. The
  controls that show a name are still logged by what they are.
  </details>

- `req/shell/report/bug` A bug icon in the status bar, always there, says where a report goes and then opens a new GitHub issue filled in with the browser, the study, its state, the log's last lines and the newest error whole; a red mark on it says an error was met since.
  <details>

  Set by the owner on 2026-12-17: the report quotes the log's last 15 lines (`req/shell/report/action-log`) and the
  newest error whole, with the 15 records before it, and a line for each earlier one; the whole address is kept within
  6,500 characters, the oldest lines going first, and says when it was cut. A link cannot attach a file, so the dialog
  offers Copy full log and Download log, the whole log as JSON lines, to paste or drag into the issue. An error met since
  the last report puts a red dot on the icon, kept across visits, until Continue
  opens a report or Dismiss errors, shown in the dialog only then, takes it away. Test: `web-tests/test_problem_report_page.py`.

  Changed by the owner on 2026-12-17, the dialog's words: short sentences as bullet points, in one size and colour, no hint lines,
  saying that Continue opens GitHub to submit an issue, that it can be read before submitting and is public, that
  submitting needs a GitHub sign-in, and that attaching the log helps, its "download it" and "copy it" link buttons in
  that sentence. Dismiss errors is about the errors met so far, so it sits beside Cancel and closes the dialog.
  Test: `web-tests/test_problem_report_page.py`.

  Set by the owner on 2026-12-17, after the explorer: a link that did its work says so, "Downloaded!" or "Copied!",
  until the dialog opens again; where the clipboard is refused, the message says so with "download it" a link; the
  message's line is kept while empty, so the dialog does not move when it speaks.
  Test: `web-tests/test_problem_report_page.py`.

  Set by the owner on 2026-12-08 (#1320): Study Setup has the icon and the menu item too, and a report says first which
  page it came from, Study page or Study Setup; Study Setup's then gives the site's version and its study with its stage.
  Test: `web-tests/test_problem_report_page.py`.

  Set by the owner on 2026-11-26, after the walk: pressing the icon, or Report a problem in the avatar's menu, first
  shows a dialog saying the report opens a new issue on GitHub filled in for the person to read and send, that an issue
  there is public and that sending one needs a GitHub account, with Cancel and Continue; Continue opens the issue as
  before, Cancel opens nothing. The report is made as it is asked for, so the actions it quotes end with the asking.
  Test: `web-tests/test_problem_report_page.py`, the new tab answered by the tests' stand-in for GitHub's new-issue page
  (`web-tests/fakes/github_issues.mjs`, approved by the owner on 2026-11-26).

  Set by the owner on 2026-11-03: the regular way to report any problem. A small grey bug, the status bar's
  first item from the left of its right-hand items, in every browser (in one not supported, a warning sign:
  `req/shell/browsers/supported`), and **Report a problem…** in the avatar's menu, open a new issue in a new tab on the repo's **Problem report** form
  (`.github/ISSUE_TEMPLATE/bug-report.yml`), its fields filled in: the browser's name, full version where the
  browser gives it, system, whether it is supported, and its user-agent string; the page's state (the site's
  version, the study and its stage, whether Python is ready, the steps and which are done, the image open by
  where it came from, its size, channels and slices, never its name, the view, whether online and signed in,
  the window's size and the memory the browser says the computer has); the last five actions
  (`req/shell/report/action-log`), oldest first, each with its time; and the last three errors. The user writes what happened,
  reads what was filled in and submits it themselves; the page sends nothing. The title starts "Problem: ",
  or "Unsupported browser: " in a browser not supported. Offline both are held, as everything that
  needs the internet (`req/shell/offline/default`). Test: `web-tests/test_problem_report_page.py`.
  </details>

- `req/shell/report/control-names` The log names each control by a fixed name saying where it is and which it is
  there, as `account.open-settings` or `resources.tab.memory`, never by the words it shows.
  <details>

  Set by the owner on 2026-12-29: a control's words change with the data ("Junctions 4/4"), do not say where it is
  ("Show"), and one, the account's, was the signed-in user's name, which a problem report quoted in a public issue. The
  name comes from the page's code: the dialog, menu or section the control is in, then its id, the setting it holds, its
  tab, or a mark. The items of a list that shows the user's own content (images, folders, tags) share the list's mark,
  as do the edits in the menu at the pointer, which the log tells as edits. A control with no name is a mistake the page
  warns of, which fails the page test that uses it. A log kept from before has the user's name taken out as it is read.
  Tests: `web-tests/test_control_names.py`, `web-tests/test_log_view_page.py`, `web-tests/test_client_log_page.py`.
  </details>

- `req/shell/report/drive-log` The log tells every request the page makes to Google Drive, by what it did and the exact item, so the user can see that the page touches nothing else; the Timeline's Drive only shows them alone.
  <details>

  Set by the owner on 2026-12-19, to help the user trust that the page does not misuse its access to their Drive.
  Every request is told, whatever it is for (the study's image, its study file, its tags, a folder listed, the
  settings file in the site's own hidden folder): a folder listed, an item's details read, a file's contents read,
  who can see an item read, an item created, a file's contents written anew, a file's properties set, an item moved
  to the bin or deleted, an item shared or a sharing taken off. A batch request is one line
  listing each item it asked about and what it asked (changed by the owner on 2026-12-29). The item is named by its
  id, and by its name where Drive's own answers, or what the page sent, gave it: the page asks
  Drive nothing more for the telling. A request Drive refused is told with Drive's answer; one refused for a token
  run out is not, as it touched nothing and is sent again. A request repeated straight after is one record counting
  the repeats, and the log keeps them as long as its other records (`req/shell/report/action-log`). Test:
  `web-tests/test_drive_touches.py`, `web-tests/test_log_view_page.py`.

  Set by the owner on 2026-12-19, after the first version: the small picture Drive draws of a file, which the page
  shows from the link a listing gave, is told too, by the file's name, each time the browser fetches it; one the
  browser shows from its own memory touched nothing and is not told. Test: `web-tests/test_drive_touches.py`.

  Accepted by the owner on 2026-12-31: a person may take the Timeline's ids, shown where Drive gave no name, and its
  "Drive answered 404" for a broken list, and they are what Drive was asked and answered.
  </details>

- `req/shell/report/log-view` Log & usage…, in the avatar's menu and from the status bar on the Study page and Study
  Setup, shows the page's own log on this device: how often each thing was done, every visit's records, and the errors
  in full.
  <details>

  Set by the owner on 2026-12-19: the log (`req/shell/report/action-log`) is to be seen, not only copied or downloaded.
  The item opens a dialog titled Log & usage, with three tabs alike in look to Resources and
  Offline's. Usage, first: a row
  for each thing counted, in its words without its value, with its count this week, over the 8 weeks kept and over the
  device's life, the most done first; a study's own codes named with their study. Timeline: every visit's records the
  device still keeps, the newest visit first, each under a line with its date and the site's version, its records newest
  first, as a report quotes them. Errors: each error kept, the newest first, a line with its kind, message, how often and
  when last, opening onto its whole text as a report gives it. Each tab with nothing to show says "Nothing yet". Below
  the tabs, Copy log and Download log do what the report's links do, and Close. It reads the page's own log alone,
  sends nothing and keeps nothing more. Test: `web-tests/test_log_view_page.py`, `web-tests/test_client_log_page.py`.
  </details>

- `req/shell/resources-dialog` Storage, memory, network and CPU are four tabs of one dialog, alike.
  <details>

  Changed by the owner on 2026-12-30. The dialog is titled Resources and Offline, as offline is set up in its
  Storage tab.

  Accepted by the owner on 2026-12-30: a person may meet Prepare for Offline as a second dialog over this one, each
  with its own Close, and the two stay.

  Set by the owner on 2026-10-31. The disk, memory, network and CPU in the status bar each open
  the same dialog on their own tab, and its tabs switch between them. Every tab is laid out the
  same way: a line with the total, then rows of a name, what it is in grey beneath, and a size at
  the right, then a row of the tab's own buttons and Close. Switching tabs leaves the dialog as it is, the same width
  and height, a tab longer than it scrolling within it (set by the owner on 2026-11-07). Test:
  `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/resources-dialog/animations` An Animations checkbox in the resources dialog's CPU tab turns every animation on the page off.
  <details>

  Set by the owner on 2026-10-31. Set by the owner on 2026-11-20, a line under it explains it: "Stop animations if
  the website is slow" (on 2026-11-07 it had been the checkbox alone). Checked at first, it is kept as the user's setting: the next visit
  opens with it as it was left, and signed in it follows the user (`req/shell/account/sign-in`). Unchecked, nothing on the
  page moves to draw the eye: the minimap and the drawers change at once, the photocopier's light
  does not sweep the image, no button shines or glows (one that would looks plain, with no light or
  halo frozen on it), the status
  bar's digits change without rolling and a sharp rise does not flash. A spinner still turns, since
  it is what says the page is working rather than stuck. Test: `web-tests/test_status_bar_page.py`,
  `web-tests/test_account_page.py`.
  </details>

- `req/shell/resources-dialog/unload-python` An "Unload Python after each run" checkbox beside Animations in the resources dialog's CPU tab trades speed for memory.
  <details>

  Set by the owner on 2026-11-20 (#381). A line under it explains it: "Unloading python saves memory between
  algorithm runs, but the following run will take as long as the first run". Unchecked at first, and kept on this device only, since how much memory a
  computer can spare is the computer's: Python, once started by a study's run, stays loaded, and every later run
  starts at once on the image it already holds. Checked, the page shuts Python down as soon as a run ends, with its
  answer or an error, and at once when it is checked with Python idle; the memory it held is freed (about 540 MB after one study's finder, measured 2026-11-20 in
  Chromium on Linux); the next run starts Python again from the files kept on this device and hands it the image's
  file again, about 9 s more on that measure. Nothing else the page does waits on Python, since only a study's run
  asks it anything (#1059): a study's reading of text, its tagging and its engines are the page's own and
  carry on after Python is gone. Test: `web-tests/test_study_runs.py`.
  </details>

- `req/shell/site/app-address` The app is at rauntruth.com/app/; the site's root says what the site is.
  <details>

  Set by the owner on 2026-11-02. The shell's page files are published under `app/`, beside the
  studies' `studies/` folder at the site's top, so the page's `../studies/` resolves to the same
  folder in the app and at `/web/` in a preview of the repo itself. The site's own pages (`web/www/`)
  are published at its top: the landing page (`req/shell/site/landing`), the legal pages (`req/shell/site/policies`, `req/shell/site/license`), the
  icons and posters (`req/shell/site/icons`), `robots.txt` and `sitemap.xml` (`req/shell/site/crawlers`). An address from before the
  move (`/<id>`, `/web/…`, `/?study=<id>`) is not served, by the owner's choice: nothing redirects
  it. The service worker the app registered at the site's top before the move is retired by a
  `/sw.js` that unregisters itself and deletes nothing it kept. Test:
  `web-tests/test_published_site.py`, `web-tests/test_old_worker_page.py`.
  </details>

- `req/shell/site/caching` Only our code is fetched fresh; third-party code is cached for 30 days.
  <details>

  Third-party code (Pyodide, its packages, vendored wheels) is cached in the browser for 30 days.
  The site's own files, a study's Python modules among them, are fetched fresh whenever the network answers, so a
  release shows on the next load; a copy is kept only to open the page offline (`req/shell/offline/default`).
  </details>

- `req/shell/site/crawlers` `sitemap.xml` lists the site's own pages, never the app or a study; `robots.txt` keeps crawlers off the app.
  <details>

  Set by the owner on 2026-11-02. The build writes both: the sitemap lists the site's own pages;
  `robots.txt` names the sitemap and disallows `/app/`, the app and every study's address in it,
  leaving the site's pages open to crawlers. Test: `web-tests/test_published_site.py`.
  </details>

- `req/shell/site/icons` The site, the app and each study show their own icon in the tab and their own poster and description in a shared link.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). A study's name and description live
  in its settings file on Drive (`req/shell/study/settings`). The study's page as served, and so a shared link to its
  address, carries the name and description the Study Directory holds for it, its `study.json`'s
  (`req/shell/study/directory`); the tab's title follows the study's own settings file once the page has read it.

  Set by the owner on 2026-11-02. The site's pages carry the site's favicon (`favicon.svg`, and
  `favicon.ico` for whatever asks for it unnamed) and its poster; the app carries a different icon
  and its own poster. Every study a person can open (every one under `studies/`; the tests' own TestStudy, which
  the site never publishes, is exempt) has its own, set by the owner on 2026-11-10: an icon (an SVG) and a poster
  (a 1200 × 630 JPEG), at the places its layout fixes (`req/shell/study/layout`), and in `study.json` its `description`,
  one line of at most 160 characters. Its address then carries them, and while it is on show the tab's icon is its own. A poster is named by its full address (`og:image`), with the page's
  title and description, for a shared link's preview; posters are JPEG, which every link preview
  shows. Test: `web-tests/test_published_site.py`, `web-tests/test_site_config.py`, `web-tests/test_study_contract.py`,
  `web-tests/test_study_runs.py`.
  </details>

- `req/shell/site/landing` The site's root is a short page saying what the site is and opening the app, which lists the studies.
  <details>

  Set by the owner on 2026-11-02, so a visitor who gets a link learns what this is before landing in
  the tool. `rauntruth.com/` says what the site does and for whom, that images are analysed in the
  browser and never uploaded, and that it is free and open source; it opens the app (`req/shell/site/app-address`),
  lists the supported browsers (`req/shell/browsers/supported`), saying that phones and tablets are not supported (set by
  the owner on 2026-12-16), and links the privacy policy, the terms and the
  license. Changed by the owner on 2026-11-21: it lists no study, since who may see a study is read at run time from
  Drive's sharing (`req/shell/study/members`); the app's switcher (`req/shell/header`) lists them, and the page says so.
  Added by the owner on 2026-11-23: it shows the site's intro video, hosted on YouTube. Until a visitor presses play
  the page shows a still picture it serves itself and reaches YouTube for nothing; pressing play loads YouTube's
  player in place, from youtube-nocookie.com, and without scripting the picture is a link to the video on YouTube.
  The privacy policy (`req/shell/site/policies`) names YouTube among the services reached.
  Changed by the owner on 2026-12-08, for brevity: under a one-sentence lead the hero opens on the intro video, the
  feel first; two screenshots of the app at work, served by the site, follow How it works, a 2D image's candidates
  and a 3D stack's model with its summary; that images stay on the visitor's computer and that the code is open are
  each said once.
  Test: `web-tests/test_published_site.py`.
  </details>

- `req/shell/site/license` The code is MIT-licensed: the repo's `LICENSE`, and rauntruth.com/license.
  <details>

  Set by the owner on 2026-11-02, naming whoever the terms name. The license page carries the MIT
  text the repo's `LICENSE` carries, word for word, and is linked from the landing page, the legal
  pages and the avatar's menu. Test: `web-tests/test_published_site.py`.
  </details>

- `req/shell/site/out-of-date` An open page knows when it is out of date.
  <details>

  Every 5 minutes while the tab is shown it compares its version with the published one, and once a hidden tab is
  shown again when 5 minutes have passed (set by the owner on 2026-11-13); when a newer one is out, the
  version box in the status bar lights up and refreshes the page when clicked. Test: `web-tests/test_background_tab_page.py`.
  </details>

- `req/shell/site/policies` The site publishes its privacy policy and terms of service, linked from its landing page and the avatar's menu.
  <details>

  Set by the owner on 2026-10-31, for Google's sign-in consent screen, which links both and requires
  them on the site's own domain, linked from its home page. rauntruth.com/privacy and /terms say who
  runs the site and how to reach them. The privacy policy says what the page keeps on the device, what
  reaches each outside service (Cloudflare, Google, jsDelivr, GitHub) and when, and, for signing in,
  which Google user data the page reads, where it keeps it and that it shares none, under Google's
  API Services User Data Policy and its Limited Use requirements. The landing page (`req/shell/site/landing`) and the
  avatar's menu link both. Test:
  `web-tests/test_published_site.py`.
  </details>

- `req/shell/site/preload` The app's page asks for all of its own modules at once.
  <details>

  Set by the owner on 2026-12-15. The build writes, into the head of each page of the app it publishes (the app's page,
  each study's copy of it and Study Setup), a `modulepreload` link for the page's module script and every module it
  imports, statically and through those it imports, so the browser asks for every one at once instead of an import
  level at a time; on a visit the app's service worker serves, which answers from the device, none is added, as Chromium
  may refuse such a preload, fetching the module again and warning. The list is read from the modules' imports at each build and kept nowhere; JSON modules are left to
  their importer. The same files are asked for, earlier. Test: `web-tests/test_module_preloads.py`, which holds each
  page's list to the import graph a JavaScript parser finds.
  </details>

- `req/shell/site/published-files` The shell decides what is published.
  <details>

  The published site is the shell's page and, from each study, only what its standard layout says
  the page loads: `study.json`, the study's page code under `web/` (never its Python, nor a type
  declaration, `req/checks/types`), and the
  modules directly in the folder its Python is imported from (`req/shell/study/layout`), which is all the
  page's importer can reach; the build runs none of a study's code (owner, 2026-11-14: a study contributes data).
  A study's docs, data, tests and lab notes stay in the repo, and nothing
  in a study says how, where or whether it is published; of its docs the site carries one thing the build writes, the list of each study's
  article summaries by file, heading and paper named (`literature.json`, `req/setup/literature`; owner, 2026-11-25), never their text. The build (`dev/tools/build/build.py`)
  assembles the set under `dev/build/site/`, the tree the release uploads. three.js, which draws a study's 3D drawing
  (`req/shell/study/sandbox/drawings/gltf`), is a file of the site's own (owner, 2026-12-30, #1879): the build takes one
  version of it from npm, only where each file's SHA-256 is the one the repo holds (`dev/tools/build/vendored.py`), and
  serves it under an address that names the version, since the page's service worker keeps such files for weeks. Test:
  `web-tests/test_published_site.py`.
  </details>

- `req/shell/site/visit-counting` Visits are counted without cookies.
  <details>

  The released site loads Cloudflare Web Analytics, which sets no cookies and stores nothing on the
  device. Its token is a repository variable the release writes into the uploaded copy, so a local
  preview or a fork counts nothing. Test: `web-tests/test_published_site.py`.
  </details>

- `req/shell/status-bar` The status bar: what the page is doing at the left, the disk, memory, network, CPU and version at the right.
  <details>

  Accepted by the owner on 2026-12-30: a person may find the shell's small controls, its grey words and the stages'
  colours small or pale, and they stay as they are; only Study Setup's image list has larger checkboxes
  (`req/setup/images-models`).

  From the left edge:
  the log's icon (`req/shell/status-bar/log`), the spinner and what the page is doing now (each stage of Python's
  loading, the study's progress,
  an error in red) and the thumbnails' progress (`req/shell/drive/dialog`). From the right edge inward: the site's
  version (stamped by each release; `req/shell/version-history`, `req/shell/site/out-of-date`), the CPU (`req/shell/status-bar/cpu`), the network (`req/shell/status-bar/network`), the
  memory (`req/shell/status-bar/memory`) and the disk (`req/shell/status-bar/disk`); between the version and those four, the report icon (`req/shell/report/bug`), a bug, or a warning sign in a browser the page does not support,
  and then the online icon (`req/shell/status-bar/online`). The four are folded into one icon unless set
  always open (`req/shell/status-bar/resources`), and unfolding them moves neither their icon, the online icon, the report icon nor the version. With too
  little room, what the page is doing now and the four give way, cut short, while the
  icons and version at the right stay whole (owner, 2026-11-07). Each of the four before the version is a small grey icon
  and its number, with no word naming it; all five are plain, with no box, alike. A mild vertical
  bar separates each item from the next, but the log's icon and the message (`req/shell/status-bar/log`), and the
  four, which sit
  together with none between them, and none stands between the four on show and the resources icon (set by the owner on 2026-11-24).
  Hovering or focusing an item that can be clicked fades a button's border in around it, quickly, so it reads as
  something to press; what cannot be clicked gets none (set by the owner on 2026-11-24). Nothing in the status bar turns the pointer into a
  question mark. Set by the owner on 2026-11-24: the status bar holds no breadcrumbs of the study's steps, neither
  the steps done nor the one to do next. Test:
  `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/status-bar/calls` A call to another server shows in the status bar while it is in flight: that server's logo, turning, and what is being read from it.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). GitHub is one of the servers: while
  the page reads the study's facts from the public repo (`req/setup/github-facts`) GitHub's logo turns in the status
  bar, saying what is read, as Drive's does; a read that fails says GitHub did not answer, as for any server.

  Set by the owner on 2026-11-24. Every call the page makes to Google Drive, the loading of Python and its packages, and the reading
  of a study from this site goes through one helper (`web/shell/network_calls.js`), which shows it beside the status line for as long as it
  is in flight: the server's small logo, turning, and "Loading from Google Drive: <what>" ("Saving to …" for a write; the bare
  server where the call names nothing). Calls to several servers show side by side; a server's calls share its one logo, which
  names the oldest of them, and goes when the last ends. A call that fails says so there, "Google Drive did not answer: <what>", until
  the next call to that server or six seconds on; one Drive refused (the file gone, or not this account's) was answered, says no
  failure there, and the page says what the refusal means where it was asked (`req/shell/drive/outcomes`). The helper also gives a call a place on the page (`req/setup/loading`). It adds no
  call and changes none's time: it only watches. Set by the owner on 2026-12-10: Drive's logo turns only for a request that
  goes out to Drive; a read the storage layer answers from memory or this device shows no call (`req/shell/drive/storage`). The account's settings kept in Drive, the list of studies, the version history and
  the supported browsers go through it too. Set by the owner on 2026-12-07: every file downloaded from Google Drive, wherever on the
  page it is asked for (an image opened, one kept, the offline download), is shown by the Drive client itself, by the file's name and
  how much of it is in, "Loading from Google Drive: <name> · 45%", from its request until its last byte is in, not only until Drive
  begins to answer; the offline download's Python shows the same way on jsDelivr's logo. Not yet through it, and so not shown:
  thumbnails, a study's list of algorithms and what a study's Python is started from. Test:
  `web-tests/test_offline_progress_page.py`
  with `web-tests/offline_progress_driver.mjs`, for the downloads. Test:
  `web-tests/test_setup_study_saga.py`; `web-tests/test_github_facts_page.py` for GitHub's call.
  </details>

- `req/shell/status-bar/cpu` The CPU, a processor icon and "12%", is how busy this tab's threads are now.
  <details>

  Set by the owner on 2026-10-31. The page's own thread and Python's, each as a share of one core
  over the last two seconds, their sum in the status bar, as a browser's task manager counts it.
  An estimate, which its tab says: Python's share is the time it spent working; the page's is its
  long tasks, which only Chrome and Edge report (elsewhere it shows as unknown); the browser's own
  work, its drawing included, is not counted. Test: `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/status-bar/disk` The disk, a drive icon and "1.4 GB", opens the Storage tab.
  <details>

  What the site keeps on this device, the total the Storage tab reports (`req/shell/storage/manage`), kept current as the
  page saves or the user deletes. Clicking it opens the Storage tab (`req/shell/resources-dialog`). Test:
  `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/status-bar/log` A small grey list icon, first in the status bar, opens the log; a grey pill on it counts
  the messages just said.
  <details>

  Set by the owner on 2026-12-31: a person who sees a message on the status line should learn that the log is where to
  look later. The icon stands at the left edge, before the spinner and the message, on the Study page and Study Setup,
  with no border and no separator between it and the message, the two being one thing. Its hover help says
  "Past messages and actions". It opens Log & usage (`req/shell/report/log-view`) on its Timeline. The log itself keeps
  what it kept: of the messages, those in red (`req/shell/report/action-log`).

  When the status line says something new, a grey pill shows on the icon for four seconds after the last
  message, with the number of messages said since it appeared, and the next one after it went starts at 1. A click
  or a request to Drive, which the log records, shows none. Work telling how far it has come, the same words with other
  numbers, is one message. Test: `web-tests/test_log_button_page.py`.

  Changed by the owner on 2026-12-31: the pill is red while a red message is among those it counts, and the next count
  starts grey. Test: `web-tests/test_log_button_page.py`.
  </details>

- `req/shell/status-bar/memory` The memory, a memory-chip icon and "253 MB", opens what holds it.
  <details>

  The memory the tab holds: Python's, its files, the page's (Chrome and Edge say it) and an estimate
  for the compiled code and the browser, which a page cannot read; amber past a quarter of the
  computer's total where the browser says it. Clicking it opens the Memory tab (`req/shell/resources-dialog`) listing each
  of those, and within the page's share the image and the study's results, and the computer's
  total. The memory is hidden until Python has reported a figure: an unknown value is hidden, never shown as 0 MB (set by the owner on 2026-11-23). It carries no button to have Python collect its garbage (a Run GC button removed by the owner on
  2026-11-07), and no essay on how Python's memory grows. Test:
  `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/status-bar/network` The network, a download icon and "1.2 MB/s", is how fast this tab is downloading now.
  <details>

  Set by the owner on 2026-10-31; a speed rather than a total since 2026-10-31, so a burst shows
  as one. The speed is what was downloaded over the last two seconds, as the CPU's share is
  (`req/shell/status-bar/cpu`). Its tab gives the speed and what this tab has downloaded since it opened, and splits
  that total into the page's own files, Python with its
  packages and the study's Python, and Google Drive. What comes from this browser's caches counts
  nothing; Google's small pictures of images in the Drive dialog are not counted, since Google does
  not let a page read their size. Test: `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/status-bar/online` The online icon says whether the page is online, and opens where offline is set up.
  <details>

  Changed by the owner on 2026-12-30. While offline, the word Offline stands beside the icon, in its red; online,
  the icon is alone.

  Set by the owner on 2026-11-03, in the place of a red mark on the network's and the resources' icons. Between the
  resources and the report icon, a grey Wi-Fi icon while online; offline, a crossed-out cloud (set by the owner on
  2026-11-05), in red, the one red in the status bar. Its tooltip says which, and that clicking it sets up working
  offline: it opens the Storage tab of the resources dialog (`req/shell/resources-dialog`), where the page installs as
  an app and each study is made available offline (`req/shell/offline/per-study`). Online and offline are what
  `req/shell/offline/default` says. Tests: `web-tests/test_status_bar_page.py`, `web-tests/test_offline_page.py`.
  </details>

- `req/shell/status-bar/resources` The disk, memory, network and CPU fold into one icon, unfolding on hover and while something needs watching.
  <details>

  Set by the owner on 2026-11-03. The four sit in one block with a gauge icon at its right, next to the
  online icon (`req/shell/status-bar/online`). A checkbox in the resources dialog, "Autohide in statusbar", in its bottom row at the left, in line with its buttons, on every tab (set by the owner on 2026-11-24), chooses how the block shows:
  checked, the default, it auto-hides; unchecked, it is always open, as the status bar was before (set by the owner on
  2026-11-07, in the place of a choice that also offered Hidden always; a kept Hidden always reads as auto-hiding). Auto-hiding,
  the page opens with the four folded away and the icon alone showing; hovering the block unfolds the
  four as they look always open, opening beside the icon, which stays where it is (changed by the owner on
  2026-11-07), and leaving folds them again, both ways
  animated (at once with animations off, `req/shell/resources-dialog/animations`, or reduced motion asked for). It unfolds by
  itself, and stays unfolded, while the CPU has been over 50% of one core for more than
  5 seconds, the network has been downloading over 250 KB/s for more than 5
  seconds, or the tab holds over 1 GB, and folds 8 seconds after the last of these ends. Going offline does not unfold it
  (set by the owner on 2026-11-04): the online icon (`req/shell/status-bar/online`) says so. Always open, the four show beside the icon. Clicking the icon opens the
  resources dialog (`req/shell/resources-dialog`) on the tab last shown, Storage at first. The choice is kept as the user's setting and,
  signed in, follows the user (`req/shell/account/sign-in`). Test: `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/status-bar/rolling` The status bar's numbers roll to each new value, and a sharp rise in the CPU or network flashes.
  <details>

  Set by the owner on 2026-10-31. Whenever the disk, memory, network or CPU changes, each
  character that changed rolls up to its new one, like a clock's digits. When the CPU or the
  network speed at least doubles in one update and rises by a sharp step (30 points of a core;
  1 MB/s), its icon and number turn the warning colour for three seconds, then fade back. With
  reduced motion asked for, the digits change without rolling. Test:
  `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/status-bar/saved` Whatever a person saves or downloads is said on the status line once it is in, in plain words; a save that fails is said not to have been saved.
  <details>

  Accepted by the owner on 2026-12-30: a person may wonder where "Saved your settings." were saved, and the line stays
  as it is; Settings itself says where they are kept.

  Set by the owner on 2026-12-30. In Study Setup the words of a save go with its section: another section opened, the
  status line is back to "Ready." Test: `web-tests/test_setup_page.py`.

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`, `req/shell/batch`): a GT or official mark and a
  batch marked official are gone; locking or unlocking a model is said ("Locked the model of <image>."), and a batch run,
  now on the study's own page, says how many models it saved ("The batch run is over: 3 models saved."). **Tentative**:
  those two sentences.

  Set by the owner on 2026-11-25, after the walk, where five people could not tell whether a change had been saved: "Yes,
  in the status line". Every change a person makes that the page writes to the store ends with one sentence on the status
  line saying what was saved and where, and every file the page hands their computer with "Saved <file name>.": a tag
  added ("Saved the tag <tag> to the study.") or removed, a description, an area marked or cleared, the grouping, a hide rule,
  the study's folders, the set-up of Analysis Files, a GT or official mark, a batch marked official, Needs GT, a folder's
  previews, a correction of the sharing, a stage change ("Moved the study to Analyze."), the Settings dialog's Save
  ("Saved your settings."), Save Draft and Upload (each said as before), a batch run ("Batch run over: saved 3 Analysis
  Files to the study."), and the downloads: Download Summary, Download Analysis and its tables, the results' CSV, a study's
  own files. The sentence comes when the write has been taken, not when it was asked. A write the store refuses says "Not
  saved: <why>" there (`req/shell/status-bar/short`), beside what the box it belongs to says. They go through one
  function of the page's network calls (`req/shell/status-bar/calls`), which also shows the write in flight; no
  dialog is added and no call. What the page writes without being asked (the study index on reading a folder, the
  settings that follow the account) is not said. Test:
  `web-tests/test_setup_study_saga.py`.
  </details>

- `req/shell/status-bar/short` A message on the status line is at most 60 characters: what happened and why, the
  whole of it in its hover help, with a button where one click puts it right.
  <details>

  Set by the owner on 2026-12-29 (missingbulb/RaunTruth#1742): a long message is cut short and read by no one, so
  the bar holds no instructions. A save the store refuses says "Not saved: <why>", why being the outcome
  (`req/shell/drive/outcomes`) in the page's words: "the file was deleted" for one in Drive's bin, "file deleted or
  no longer shared with you", "view only. Ask the study owner for edit access", "no permission to add files to
  Google Drive", "file not selected in Google's window", "you are signed out of Google", "you are offline", "Google
  Drive did not answer" and "Google Drive is busy for about 15 minutes". Nothing says to try again. The page's users
  are not taken for the study's owners: a study file renamed, moved or not made by this site reads "the study owner
  can fix it in Study Setup", and only Study Setup says what is wrong with it. "Sign in" and "Allow" stand beside
  the two a click puts right, shining: each opens the guide to Google's window (`req/shell/account/consent-guide`),
  Allow asking again for the permission left out, and the message goes once Google gave it. A reason that does not
  fit beside what failed is left to the help, which keeps the store's own words, and a long file name is shortened
  in its middle. Python's own words of an
  error are let be longer. Test: `web-tests/test_status_words.py`, `web-tests/test_image_study_data_page.py`.
  </details>

- `req/shell/steps` A study's steps live in one state in the shell, and the button of the step to do now shines: Start, while the study's step waits behind it.
  <details>

  A study's steps are Load image, the study's own in order (its `study.json` `phases`; for a cell
  counter, say, Run algorithm and Review all items), then Save while the study makes ground truth for the user: a
  user annotating in a Setup, Develop or Analyze study (`req/shell/annotate/choice`). The button that does
  the first step not done shines blue (Run algorithm for a step the algorithm runs, `req/shell/processing/runner`; Load for Load image, the ground-truth button for Save), and once every step is done none shines. Load image is done
  once an image is open, Save once the extraction is saved or waits to be (for a local image, once its file is
  exported); the study says when its own steps are done, in its own spec. Opening another image, or switching study (`req/shell/study/switch-in-place`), starts over.
  Set by the owner on 2026-11-24: the steps show nowhere as a list; the status bar's breadcrumbs went, and the
  shining button stays. Test: `web-tests/test_status_bar_page.py`.
  </details>

- `req/shell/storage/keys-keep-names` What a user saved stays theirs: a name it is stored under changes only with what it holds.
  <details>

  A browser key, a cache or a database the page keeps under one name keeps what it holds when the name changes, so a
  person's settings, decisions and measurements survive a release. The thumbnails' keys left for cache storage (owner,
  2026-11-17), their pictures carried over. The shell's own names carry the site's, `rauntruth-`, never a study's
  (owner, 2026-12-16).
  </details>

- `req/shell/storage/manage` The user sees, and can clear, what this device keeps, study by study.
  <details>

  Changed by the owner on 2026-12-19, its look (`numbers-as-widgets`): the tab opens on one bar of all the site keeps,
  a segment for each study keeping anything, in that study's colour, then Shared and Settings in greys, each
  segment's hover saying its name and size; beside the bar the total, its hover saying what the browser allows; a
  (?) beside it whose hover says what the total does not count (Python's files in the browser's cache, as below);
  and Install as an app, its hover saying what the app is. Under the bar a legend names each segment, its Settings
  opening Settings in the dialog's place. The sections follow in one list with no headings: the studies keeping
  anything, by title, then Shared, then the studies keeping nothing, dimmed, with nothing to unfold. A section's
  line has its colour, its title (with its offline mark, its hover saying what being offline takes) and a thin bar
  of its size against the largest section, the bar's hover saying how many entries and how much; Make Available
  Offline and Clear cache are icon buttons, each named in its hover. The entries inside keep their sizes as text.
  The Offline Settings block, the Studies and Shared headings and the tab's sentences are gone.
  Test: `web-tests/test_storage_page.py`, `web-tests/test_offline_page.py`.

  Set by the owner on 2026-11-26, after the walk: in the total's line Settings is a link that opens Settings in the
  dialog's place, and a line under it says what the total does not count: Python's files, about 50 MB, in the browser's
  own cache for 30 days, which the site can neither measure nor clear and the browser's clearing of cached files does.
  Test: `web-tests/test_storage_page.py`.

  Not signed in (`req/shell/account/sign-in`), the user is whoever opened the page on this device. An avatar at the right of
  the header opens a menu whose **Manage storage** opens the Storage tab of the resources dialog
  (`req/shell/resources-dialog`), which lists everything the site keeps on this device but settings, each with its size, in
  sections folded when the dialog opens. Set by the owner on 2026-11-02, the sections follow what it
  takes to work offline (`req/shell/offline/default`, `req/shell/offline/per-study`): one per study, whose title says whether the study is
  available offline (`req/shell/offline/mark`), holding its Python packages no other study uses, by package; its own
  pages and code, part of the site's copy; the images kept from Google Drive in it, by name; one
  record for all their thumbnails and its Drive folders' previews (set by the owner on 2026-11-17, a thumbnail is kept as a JPEG in the browser's cache storage beside the folders' previews, the latest 100, never in the settings' storage; what a page before then kept there is dropped the first time the page opens, none of it moved, set by the owner on 2026-12-13); and, for the study on show, the
  selections per image, by image name, a ground-truth draft among them, in any study's section (`req/shell/ground-truth/save-draft`, set by the owner on 2026-11-17). An image, a thumbnail or a preview kept before images were
  told apart by study, and opened in none of them since, is listed with the study on show. The study sections sit under a
  **Studies** heading; then, under a **Shared** heading, the **Shared** section (set by the owner on 2026-11-07): the site itself, Python itself, the packages two studies or more use,
  and, as one record, code no study uses now. Each entry can be deleted, but a study's pages, kept
  whole with the site; each section's **Clear cache** (set by the owner on 2026-11-07, in the place of a Delete all) deletes all it can, and a study's is the study's
  whole purge, leaving what other studies use. Settings are not listed here: they are kept, shown
  and cleared in Settings (`req/shell/account/settings`); the total says what they take, and counts too what is stored
  under the site that neither the shell nor the study names. The shell names its own keys; the study names its keys through its `stored` hook, so the
  shell still names no study (`req/shell/study/knows-none`). Test: `web-tests/test_storage_page.py`.
  </details>

- `req/shell/study/article` A study naming an article shows a link to it in the header from Public, or earlier where its owner ticks Show the article now.
  <details>

  Asked by the owner on 2026-12-30 (missingbulb/RaunTruth#1865): the link shows only for an article address starting
  `https://`, whatever wrote it to the settings file.

  Changed by the owner on 2026-12-18 (missingbulb/RaunTruth#1422). The header's Article link shows from Public, and
  before Public only while the settings file's `show_article` is true, set by the tick **Show the article now** in
  Study Setup's Article section, under the article's field, with the hover help "Shows the Article link in the
  study's header before the study is Published." (both approved by the owner on 2026-12-18; "Public" until
  2026-12-31). The tick is written in one write and the header follows at once; it is closed where the article's
  field is. The note below that it is not
  built yet no longer holds. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15. The owner names the article in Study Setup's Article section, last on the
  settings page, in the Submitted & Published group (`req/setup/settings`, `req/setup/settings-page`). What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The article is a key of the study's
  settings file (`req/shell/study/settings`), no longer of `study.json`; the owner names it on Study Setup's Study
  sub-tab (`req/setup/settings`).

  Set by the owner on 2026-11-24, for a study as a graphic placeholder (its pitch document); the stages' map had it since
  2026-11-21 ("a study naming an article shows a link to it in the header, with some fanfare, in any stage"). A study's
  `study.json` may name its `article`, a link; the header then shows Article beside the study's name, a pill in the
  accent colour, which opens the link in a tab of its own. The page itself asks that address for nothing. A study
  naming none shows no link. The owner names the article in Study Setup. Not built yet: showing it only from Public
  unless the owner ticks "show the article" (`dev/requirements/study-stages-spec.md`). Test:
  `web-tests/test_study_settings_page.py`.
  </details>

- `req/shell/study/defaults` A study's `study.json` says only where it differs from the shell's defaults.
  <details>

  Set by the owner on 2026-12-20: the studies are plugins, and a plugin overrides only what it needs to. What the
  shell fills in where a study leaves it out, in `complete()` (`web/storage/study_layout.js`, the lab's copy
  `lab/study_layout.py`), and so for the page, the build and the lab alike: `phases`, for a study that runs Python,
  the steps the layout file's `defaults` name (Run algorithm, then Review all items), and none for one that does not;
  `files.from`, `store` for a study with a root and `local` and `store` for one without; `summary.mask`, false;
  `python.wheels`, none; each action's `kind`, `press`, and `legend`, false; each toggle of the Model menu, on; each
  measure that names no `path`, counting the list of its own `key`; and each tip that retires on keys, needing a
  keyboard. The status line's words while Python installs, loads, opens an image and runs are the shell's (`progress`
  only where a study has something to add), and the 3D view's projection is the brightest unless `view.render` says
  `surface`. An action outside the keys' legend carries no `label` or `title`, which nothing shows, and no `hint` the
  shell would print anyway. A `study.json` restates none of these. Test: `web-tests/test_study_contract.py`.
  </details>

- `req/shell/study/directory` The site deploys one Study Directory listing every study from its `study.json`, and the switcher shows each study as the settings file its owner keeps names it, as this device last read it; the page reads those files rarely, and the release reads none.
  <details>

  Confirmed by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): the freshness described below is the one
  wanted, names and stages on another device lagging until one of the reads it names; the lag is recorded as an
  unsupported case in `web-tests/test_study_settings_page.py`.

  Changed by the owner on 2026-12-10 (missingbulb/RaunTruth#1406). The owner's design of 2026-12-10, in place of the
  release reading each study's settings file with an id kept in a repository secret: "when the user loads the page for
  the first time - the list is populated from all the drive files the user can access using their credentials. [...] If
  there's a new study file - refetch the list; if the user is opening a study and the name/description/stage are different
  from that list - refetch the list. But all of this work is done on client side, and executed rarely, so that the next
  time the user loads the page - that list of studies already exists." The release holds no id of any settings file and
  reads none: `studies.json`, written by the build at each release and never committed, lists every study under
  `studies/` from its `study.json` alone, its id, its icon, its root and its name, stage and description where the
  `study.json` has them, the id for a name and Setup for a stage where it has none. A study's link preview, which cannot
  run the page's code, carries the `study.json`'s name and description. The switcher shows `studies.json` overlaid with a
  copy this device keeps, in one browser key the Storage tab lists and the user may delete, kept whoever is signed in or
  none: for each study, the name, stage and description its settings file held when the device last read it, a value the
  file did not state absent from the copy and never kept as an empty one. The page reads the settings files, for every
  study with a root, in these cases and no other: the device has no copy of a study yet (a first visit, or a study
  `studies.json` now lists), a visitor signed in has only what was read signed out, or the study on show's own settings
  file, which the page reads anyway, gives a name, stage or description other than the copy's. A file the signed-in
  read could not read keeps what the copy said, as read signed in, so the read is not made again on the next visit. A read lists each root for its settings file, in the one batch request that, signed
  in, also asks which roots the account can read (`req/shell/study/members`), then reads each file, as the signed-in
  account, or signed out by the site's key; it is counted as the page's work, redraws the switcher when it lands, and
  replaces the copy entry by entry. A study whose file cannot be read keeps what the copy or `studies.json` said. A copy
  read signed in names studies its reader alone may see, so a visitor signed out neither shows nor keeps it. Which studies
  the visitor is offered is unchanged (`req/shell/study/members`), by the stage the list now shows. Nothing is
  asked of Drive for a name once the device has the copy and it matches.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The owner's design of 2026-12-09, in place of
  reading each study's name from Drive as the page loads: a study's address is the deployed site's, so what the site says
  of its studies is deployed with it. The directory is `studies.json` beside the page, written by the build at each
  release and never committed. (Its names, stages and descriptions were then read at the release from each study's
  settings file by an id the release held; that is replaced by the paragraph above.) Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): a study with no
  root, the Image Viewer, is listed from its `study.json`. Test: `web-tests/test_site_config.py`,
  `web-tests/test_study_directory_page.py`, `web-tests/test_study_settings_page.py`, `web-tests/test_published_site.py`,
  `web-tests/test_study_members_page.py`.
  </details>

- `req/shell/study/drag-preview` While an item is dragged only it and its layer follow the pointer; the Summary and the tasks' counts change on drop.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313). A study's edit layer shows a drag as a preview: the
  model the drop would make, built by the study's own `run` and held in the watched state's `preview`, nothing
  logged. What draws the model over the image shows the preview; what counts or summarizes the model shows the
  model, so it changes once, on drop. Any change to the log ends the preview in the same draw, so a drop never
  shows the earlier model; Escape ends it with nothing changed. Test: `web-tests/test_watched_page.py` on
  TestStudy, and each study's render-cost test (its `drag` scenario).
  </details>

- `req/shell/study/early-reads` Opening a study, each read of its Drive storage goes out as soon as what it needs is known: the root beside the check whether the visitor may open it, the address's image as soon as the index names it, and that image's model lookup beside its download.
  <details>

  Set by the owner on 2026-12-15, from the review of the study page's load. The same requests as before, each asked
  earlier, none added or removed: the root's listing and its settings file are read while the switcher's members batch
  (or, signed out, the check that the root is open) is still under way, and nothing read from the root is drawn until
  that check allows the study; an image the address names is downloaded as soon as the study index is in, while the
  roles batch, the study's own files and the page's start (the service worker's) are still under way, and shown once
  they are done; the look for its model in its folder goes out beside its download, not after the image is shown. A
  study the check refuses has had its root asked for once more than before: the price of not waiting for the check.
  Test: `web-tests/test_study_reads_order_page.py`, which holds every answer of the Drive fake and releases them one
  round at a time.
  </details>

- `req/shell/study/files-early` Opening a study, its own files are asked for at once, as soon as the visitor may open it.
  <details>

  Set by the owner on 2026-12-15. Its logic and its panels' modules, with all they import, the panels' markup and
  stylesheets, and its algorithms' list and numbers are asked for as soon as the check whether
  the visitor may open the study allows it (a study refused loads none of its code, `web-tests/test_study_members_page.py`),
  beside the reads of its Drive storage, not after them, and handed to the study's frames as text. Test:
  `web-tests/test_study_files_early_page.py`.
  </details>

- `req/shell/study/folder-and-address` A study is a folder, and the app runs the one its address names: rauntruth.com/app/<id>.
  <details>

  A study is `studies/<id>/` with a `study.json` that names everything the shell needs, and every
  file it names exists. The app runs the study its path names (`rauntruth.com/app/nor`), the Image
  Viewer (`req/shell/image-viewer`) at its bare address (`rauntruth.com/app/`); `?study=<id>` there opens the same
  study and is rewritten to its path. The build publishes the page once more under the id of each study
  the switcher can offer (`req/shell/study/visibility`), so the path opens it fresh too, and refuses an id the app already serves at its
  top. Adding a study changes nothing in `web/`, in the deploy's settings or in CI. Test:
  `web-tests/test_study_contract.py`, `web-tests/test_published_site.py`, `web-tests/test_study_runs.py`.
  </details>

- `req/shell/study/knows-none` The shell knows no study.
  <details>

  Nothing in `web/` names a study, its channels, its algorithms or its flow. Everything
  study-specific reaches the page through the study's `study.json` and the messages of its sandbox
  (`req/shell/study/sandbox/messages`). Test: `web-tests/test_study_contract.py` reads `web/` for the studies' own
  words, and the shell's page tests run on TestStudy, which shares none of them.
  </details>

- `req/shell/study/layers` A study's page code sits in three layers, model, panels with the logic, and services, and
  an import may cross them one way only.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313). Under a study's `web/`: `model/` holds its pure code,
  the actions, their `run` and what is computed from a model, importing only `model/` and touching no page, timer or
  network; each panel's folder (`req/shell/study/parts`) imports only itself and `model/`; `services/` holds what
  reaches an engine, imports only itself and `model/`, and is started by the logic alone; the logic, `web/logic.js`,
  imports `model/` and `services/` and touches no page. Any other folder holds data and no script. Only the logic
  listens to the log (`gt.on`), and only to start work on a logged action, never to draw. A crossing kept while a
  study is brought over is listed in `.claudinite/local/packs/nor-finder/study-layer-crossings.txt`, a list that
  only shrinks. The `adding-a-study` skill's page layers
  (`.claudinite/local/packs/nor-finder/skills/adding-a-study/page-layers.md`) picture it. Test: the
  `study-layers-apart` check (`req/checks/study-layers`).
  </details>

- `req/shell/study/layout` A study's folder fixes where its files are; its `study.json` names none of them.
  <details>

  Changed by the owner on 2026-12-11 (missingbulb/RaunTruth#1313): the study's actions live in `web/model/`, the
  folder of its pure model code (`req/shell/study/layers`).

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). A study that keeps a development
  history keeps it in `web/development_history.json` (`req/setup/algorithm/history`), one more place the layout file
  fixes.

  Set by the owner on 2026-12-07, to keep `study.json` to what the study decides. A study's id is its folder's name;
  its icon is `web/icon.svg`, its poster `web/poster.jpg` and its logic `web/logic.js`; a panel it names in `panels`
  (`tasks`, `summary`, `browser`) is `web/ground-truth-tasks/tasks.js`, `web/summary-box/summary.js` or
  `web/image-browser/browser.js`, with its `.html` beside it, and its `.css` where `"style": true`; a study that
  runs Python keeps it in `algorithm/`, its list of algorithms in `web/algorithms.json` and their numbers in
  `web/algorithm_metrics.json`, and its ground truth's pure actions in `web/model/gt_actions.js`. The places are one
  file's, `web/storage/study_layout.json`, which the page, the build and the lab read alike. The toolbar's Model
  menu is `modelMenu` in `study.json`. Test: `web-tests/test_study_contract.py`.
  </details>

- `req/shell/study/members` Signed in, the switcher lists the studies whose root the user can read; signed out, the released ones.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The switcher reads each study's
  name, description and stage from the Study Directory the site deploys, overlaid with the copy the device keeps of what
  each study's settings file said (`req/shell/study/directory`): no Drive call is made for a name once the device has
  the copy and it matches. Signed in, which studies the account may open is still one batched Drive request per load,
  over the studies' roots, which also carries the roots' listings on the loads that read the settings files; signed out,
  the page lists the released ones and asks Drive for nothing but those reads, as before.

  Set by the owner on 2026-11-21. A study's root is members-only on Drive (a Drive file or folder can carry sharing its
  parent does not, so the folders visitors and the lab need are each shared by link on top); whoever can read the root is
  a member, and membership, not the stage, decides who sees a study. Signed in, the page asks Drive which of the listed
  studies' roots the account can read, all of them in one batch request per load, and the switcher lists those and the
  released ones (stage `Public`, in `study.json`); a study with no root is listed to all.
  Signed out, it lists the released ones and asks Drive nothing. While the token has run out or Drive does not answer, the
  list Drive last gave this user stays, with the line "as Drive last said" under it, until they sign out. The root's
  readers are Drive's: the repo lists no one. Test: `web-tests/test_study_members_page.py`, `web-tests/test_study_settings_page.py`.
  </details>

- `req/shell/study/model-schema` A study that makes a model describes its model files in one schema, `model.schema.json` at the top of its folder.
  <details>

  Changed by the owner on 2026-12-15 ([the model-hints design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)): every element an algorithm
  emits is a model element, in the model and drawn by the viewer like any other; nothing is withheld and no element
  carries a state. A run's output is `{model, hints}`: `model` of the study's schema, and `hints`, by an element's id
  in the form the study's `approve` names it, an editing helper for the tagger, `probability` (0 to 1, a ranking where
  uncalibrated, absent where the algorithm measures none) and an optional `reason` of the study's; an element with
  neither has no entry. The shell checks a run's output once (`web/models/hints.js`, and the lab `lab/hints.py`): the
  hints' keys are ids of the model's, each probability in [0, 1]; an output that fails keeps its model and loses its
  hints. Hints live only in the run's snapshot in the history: no top-level key of the file, never scored, and the
  shell draws, cuts and scores nothing by them. Edit Mode replays the history, the run's snapshot with its hints
  handed to the study's `start`; a viewer reads the file's `image` and `model` and stops, with no replay and no
  inflated snapshot, and the study's viewer render is handed neither hints nor work: a published model is its
  publisher's responsibility, approvals and rejections included. Whether such a model is final
  (`req/shell/ground-truth/final`) is told from the file's model with the areas its history checked and unchecked run
  on it, the history's other lines and its snapshots unread. Where what follows says the shell hands work with a
  model shown read-only, this holds for a study whose GT actions say so (`MODEL_ONLY_VIEW`); the others
  are still handed it until they take this change. Test: `web-tests/test_hints.py`, `web-tests/test_study_models.py`.

  Set by the owner on 2026-12-07. A model is what an algorithm outputs, what ground truth is, and what an analysis
  saves: one format for all three. The schema (JSON Schema) holds the study's own fields; the fields the shell adds to
  every model (its history, who tagged it, when it was made, its image) are the shell's, defined once, and no study's
  schema repeats them. A model holds what is there and nothing else: a cell counter's model lists cells, not candidates. What an
  algorithm was unsure of (a filter's near miss, a faint one) it hands the review task as hints beside the model,
  never saved in it and never scored; a person's no (not a cell, say) is kept in the history alone.
  Changed by the owner on 2026-12-08 ([the model-format design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-format), its calls 4 and 8), study by
  study as each takes its new model: a person's yes is the history's too. A model's file says
  nothing of who approved an item or which area was looked through: those are the shell's `approve` and `checked`
  actions (`req/shell/ground-truth/history-file`). The study's GT actions say what of that work its model holds in the
  page (`work(model)`: the ids approved, the areas checked by kind), and take it back when a stored model is read
  (`load` of a document carrying `work`); the shell replays a file's history to hand a study that work with the model
  it shows read-only, judges final or starts from as a base, and never writes `work` in the model. A study that has
  taken its new model names its version itself (`VERSION`, the `<n>` of the file's `study`), and its model carries no
  `format` of its own. In such a model an item's id is a whole number, the item's for good: never given to another, never
  changed, one more than the largest the model has had; a run that follows a person's own items (added on the study's
  empty model, or while it was under way) numbers its own after theirs, the shell handing the study's `start` the
  actions it carries over the run. An item keeps its place in its list: a new one goes at the end, a
  deleted one's line goes, and no other moves (the owner, 2026-12-08). Test: `web-tests/test_truth_actions.py`.
  Test: `web-tests/test_study_models.py`.
  </details>

- `req/shell/study/one-file` A study keeps two files in its Drive root: a small settings file with its folders, rules, stage, locks and the owner's settings, and an index file with its images and their tags.
  <details>

  Changed by the owner on 2026-12-30: a save never undoes what another device saved since the page read the study. A
  save that names one thing (a folder added or taken out, a tag put on or taken off, the areas a person saw cleared)
  makes that one change in the file as it is now. A save that writes a value whole (the settings of
  `req/setup/settings`, the study's stage) is made only while the file holds what the page showed as the person
  changed it; else nothing is written, the page reads the settings again, shows them, and says they changed elsewhere.
  An image's description is one of these. Which a save does is said where it is asked for
  (`req/shell/drive/save-policy`).
  Tentative: a file holding already the value to be written is no conflict. Test: `web-tests/test_study_root.py`,
  `web-tests/test_setup_settings_page.py`, `web-tests/test_setup_sources_page.py`,
  `web-tests/test_image_study_data_page.py`.

  Changed by the owner on 2026-12-17. A study is stored as its data folders, each image's model and areas file beside it
  (`req/shell/extractions/model`, `req/shell/data/areas-file`), its Literature folder and the two files at its root; the
  index file no longer holds the images' areas.

  Changed by the owner on 2026-12-15, after the build was verified. The settings file holds no grouping tag: a `group`
  key of before is neither read nor written, and stays as it is (`req/shell/load/study-images`).

  Changed by the owner on 2026-12-15. The index file's `tags` section holds, on an image's record and on a folder's,
  the hidden tags beside the tags, under `hidden_tags` (`req/shell/data/hidden-tags`); no file is added. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). A study keeps two files at the top
  of its root. The settings file, `rauntruth-study.json`, stays small: the listed folders, the grouping tag and hide
  rules, the µm between slices, the stage, the locks (`marks`, which only the owner writes), the settings the owner
  changes (`req/shell/study/settings`), and the id of every other file the page keeps for the study: the index file,
  and each data folder's previews file and model summary (`req/shell/study/reads`). The index file holds the images
  index and the tags (`req/shell/data/index`). A study is stored as its data folder or folders, its Literature folder
  and these two files: no Analysis folder and no Previews folder (`req/shell/extractions/layout`,
  `req/shell/drive/previews`). Both files are readable by link on top of the root's own sharing, since the lab and
  a visitor read them by id. An index or tags held in the settings
  file itself are not read (set by the owner on 2026-12-13, no study's file holding them since).

  Set by the owner on 2026-11-21. `rauntruth-study.json` (format `rauntruth-study/2`) holds what the settings, index and
  tags files held (`req/shell/ground-truth/setup`, `req/shell/data/folders`, `req/shell/data/index`,
  `req/shell/data/tags`, `req/shell/data/hidden`), and the marks and the stage as they arrive; the separate index and
  tags files go. The index and tags files of before (`rauntruth-index.json`, `rauntruth-tags.json`) are not read, and a
  save leaves them where they are (set by the owner on 2026-12-13, no root holding them since). A study
  file is read once per root a visit, as the storage layer keeps it (`req/shell/drive/storage`); each write reads it afresh and merges into what it finds, as two managers may edit
  at once. A settings or index file a save cannot read, Drive failing to give it or its bytes not JSON, is never taken for
  an empty one: the save fails and writes nothing; so too a data folder's model summary Drive fails to give, and a lock
  that could not be read fails the upload rather than pass for none. A study file the page did not make is left alone. The file is also readable by link on top of the root's
  sharing; the lab finds it by listing the root by link, or by its id kept in the cloud environment (`RAUNTRUTH_STUDY_<STUDY>`) where that is set (`req/lab/study-file`). Test: `web-tests/test_study_root.py`,
  `web-tests/test_study_index_page.py`, `web-tests/test_fake_drive.py`.
  </details>

- `req/shell/study/parts` A study's page code is its logic and a panel for each place it draws in, which meet only
  through the page's watched state.
  <details>

  Changed by the owner on 2026-12-30 (missingbulb/RaunTruth#1879): all of it runs in the sandbox
  (`req/shell/study/sandbox`), and nothing of it on the page. The logic, `web/logic.js`, draws over the image, answers a
  click, a gesture and the right-click menu there, and keeps the model (`req/shell/study/sandbox/drawings`,
  `/gestures`, `/menu`, `/state`).

  Set by the owner on 2026-12-02. A study's `web/` keeps a folder per panel, each named by its place (named by the owner
  on 2026-12-07): `ground-truth-tasks` (the left bar's tasks and their cards), `summary-box`, and `image-browser`,
  its own way to find an image to open, shown in the Open Image dialog in place of the study index's list
  (`req/shell/drive/dialog`; set by the owner on 2026-12-09; `req/shell/study/sandbox/image-browser`). Each is a
  module with its markup and its stylesheet beside it, at the places `req/shell/study/layout` fixes. Each such
  stylesheet is one `@layer studies { … }` block, a layer the shell's declared order puts after its own, so a
  study's rule beats the shell's (owner, 2026-12-12; `web-tests/test_study_contract.py`). Panels do not call each
  other or the logic: one imports only its own folder and the study's `model/` (`req/shell/study/layers`), changes
  the model only through `gt.act`, and learns of every change through the page's watched state
  (`req/shell/study/watched`). A study imports nothing from `web/`: its panels are lent the page's own building
  blocks, `el` (an element from its properties and children), `html`, `svg` and `template` among them (set by the
  owner on 2026-12-12, in the web/ restructure plan). A panel's fixed markup is written as `<template
  data-template="name">` in its markup file, and `template(name)` gives a fresh copy of its content each time, which
  the panel fills with its values; a name it does not hold is refused. Test: `web-tests/test_image_point_page.py`,
  `web-tests/test_study_contract.py`, and the study page tests on TestStudy; `web-tests/test_watched_page.py`;
  `web-tests/test_dom_helper_page.py`; `web-tests/test_fold_motion_page.py`; the `study-layers-apart` check.
  </details>

- `req/shell/study/reads` Once a study's settings file is loaded every other read of its storage is asked for at once, at most six in flight together and the index file first: the settings file names each file by id, and no read waits on what another read holds.
  <details>

  Changed by the owner on 2026-12-17. Opening an image looks its areas file (`req/shell/data/areas-file`) up by name in the
  image's folder, one request, and, only where there is one, downloads it, a second that waits on the first (approved by
  the owner on 2026-12-17), not again while the visit holds it unchanged. Test: `web-tests/test_page_loads_page.py`,
  `web-tests/test_study_reads_order_page.py`, `web-tests/test_study_remembered_reads_page.py`.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The study page and Study Setup read the settings file and, at once, the index file and the roles; Study Setup reads the model summaries with them, and each listed folder's previews file the settings file names with its SHA-256 beside the folders' listings. The lab reads the same two files (`req/lab/study-file`). The owner's rule of 2026-12-09: no
  double hop, no "read a file and, from what it says, read another". The settings file (`req/shell/study/one-file`)
  names, by id, the index file and each data folder's previews file and model summary (`req/shell/data/index`,
  `req/shell/drive/previews`, `req/shell/extractions/summary`), beside the listed folders. Bringing a study in is
  therefore two steps and never three: the settings file, then whatever the page needs of what it names, every request
  sent before any of them has answered. A file the settings file should name and does not (a previews file put in a
  folder by hand, say) is found by the listing of its folder the page makes anyway, used, and named in the settings
  file by the next ordinary write of it (`req/shell/study/settings`), never looked for by a read of its own. What a
  person's own choice sets off later, opening an image or loading its model, is one request each, addressed from what
  is already loaded. The lab follows the same rule (`req/lab/study-file`). The owner's choice of 2026-12-15: the files the
  settings file names are asked for in one go but no more than six of them in flight at once, each next one sent as one
  answers, in the same order as before: the index file, then the previews files, then the model summaries; so a study of
  many data folders no longer sends two requests per folder together. Test: `web-tests/test_study_root.py`,
  `web-tests/test_study_settings_page.py`, which assert on the fake Drive that the requests after the settings file
  were all in flight together; `web-tests/test_opening_read.py`, which holds a study of 20 data folders to at most six in
  flight, every named file still asked for once and the index file first.
  </details>

- `req/shell/study/remembered-reads` A later visit, signed in, to the study page or Study Setup, reads the study's settings file and index file, and on the study page with `+model` in the address the image's model, by the ids this device kept for the account, at once in its first round; nothing read so is drawn unless the normal reads name the same file.
  <details>

  Set by the owner on 2026-12-15, from the storage review's speculative open. A signed-in visit keeps, with the sign-in
  (the account's `learned`, gone when they sign out), the ids of the study's settings file and index file under its root,
  and the id of the common model loaded for each of the last 20 images. On the next visit to the study the page asks for
  those files by id in the same round as the root's listing and the members batch; with `+model` in the address it asks
  for the model kept for the image whose SHA-256 the address starts. The reads that follow are the same as on a first
  visit: each asks for the file the root's listing, the settings file or the model's lookup names, and the storage layer
  answers one already asked for from that read, so a file read by a kept id is used only where it is the one named. A
  kept id that no longer names the study's file (a file replaced, moved, or another account's) costs its read, at most
  three, and the normal reads go on; the ids then kept are the ones they read. A read by a kept id that misses, a file
  deleted, refused or anything else, is an outcome the page expects: Drive's logo in the status bar does not say a
  failure for it, and the page reports nothing of it. Ids are kept for one account and a root,
  and used only by that account for that root. Signed out nothing is kept or read so. Study Setup, extended by the owner
  the same day, reads the settings and index files so beside the members batch, its root's listing still after that
  batch; usable after its fourth round of Drive's answers instead of its fifth (`web-tests/page_load_counts.json`). Test:
  `web-tests/test_study_remembered_reads_page.py`, which holds every answer of the Drive fake and releases them one round
  at a time.
  </details>

- `req/shell/study/request-form` The switcher ends with Add my Study, which opens the Add my Study dialog: one form
  asking, line by line, for a name, a root folder and the study's summary document in it, then emailing the request.
  <details>

  Set by the owner on 2026-12-09, replacing the GitHub issue form the item opened before (its template is gone). Below the
  studies, apart from the search, Add my Study opens the Add my Study dialog in place, on the study page and on
  Study Setup alike. The dialog is one form, not steps (set by the owner on
  2026-12-09, as a stepped walk repeated each step's label beside the drawing of what was given): its lines are all in sight
  from the start, each named once, then its mark, then its field, running to the form's edge: no
  control on a line takes a column of its own beside the fields (set by the owner on 2026-12-09). A row's mark stands at its
  start: a green check where it passes, a cross where it fails, the Drive logo spinning while Drive answers (set by the
  owner on 2026-12-09, the check on the same side as the cross). The form carries no line of explanation text: an
  explanation is a (?) beside the line's name, said on hover (set by the owner on 2026-12-09). A line opens once every line above it has passed; until then its field is disabled. A line that has
  passed is greyed out once the focus leaves it, and stays editable (set by the owner on 2026-12-09): changing it checks it again, and the lines below
  it wait while it does not pass. The root folder is drawn as a tree, its Data folder, Literature folder and summary
  document under it, so the form says what the root must hold with no line of its own; each row of the tree is one check,
  its mark, and where it fails a label in the error style saying what is wrong or how to fix it, the
  words approved by the owner on 2026-12-09. The lines:
  1. Study name, with no explanation (removed by the owner on 2026-12-09), its empty field reading "e.g. Retina Layer
     Thickness"; any name passes it, with no Next to press (set by the owner on 2026-12-09).
  2. Root folder, beside the Google Drive logo, its empty field reading "Google Drive folder link" (set by the
     owner on 2026-12-09: the root is on Drive, said where it is asked for; someone signed in with Dropbox or
     Microsoft is asked for their own storage's, beside its logo): the link of a Google Drive folder, checked
     as it is pasted or typed, with no button to press (set by the owner on 2026-12-09).
     The check lists that folder once
     with the signed-in user's token, finding Data and Literature by name in any case, and asks with the site's key
     whether the root opens by its link (one read). Data and Literature say beside their checks how many files they hold,
     "12 images" and "3 articles", counted two levels deep, one listing of each and of each folder in it, and "12+ images"
     where a folder lies deeper, not looked into (set and approved by the owner on 2026-12-09). Signed out, Check stands at the end of the field, inside it, instead, and signs in first.
     Where the check fails, Check stands there to check again (the root changed in Drive). Check is a refresh icon inside the
     field's end, saying on hover what it does, so the fields keep their edges (set by the owner on 2026-12-09). The Data row fails "Missing: add
     a folder named Data, holding the study's images", the Literature row "Missing: add a folder named Literature, holding
     the papers the study builds on", and the root's "Not open to anyone with the link", with Fix, a link right after the words (set by the owner on 2026-12-09),
     which shares
     the root with anyone with the link to view, as Study Setup's Fix does (one sharing write); a change Drive refuses says
     why on that row, with a link to the root's sharing in Drive, Fix staying to try again. The walk asks for no editing
     rights: the owner asks for those separately afterwards. A link that is not a Drive folder's says so on the root's row
     and asks Drive nothing. The line passes when its three rows do.
  3. Study summary, the tree's last row: the link of the study's summary, a document of some 500 to 1000 words in the
     root (corrected by the owner on 2026-12-09: a document, not a few words typed here), its (?) saying on hover "A document
     describing the scientific study, the hypothesis, biological manipulations, technical microscopy details, and desired
     numeric analysis of the images/models." It passes for one of the files the check found in the root, and
     fails "Not a document in this root folder" for any other, asking Drive nothing.
  Under the lines, Send Request Email, open once every line passes, saying on hover what it does, with no line of its
  own (set by the owner on 2026-12-09). It writes the root's study file (`rauntruth-study.json`) where the
  root has none, with every key a study file needs (the study_root module's `startStudy`; the format is about to change, so
  the dialog names no key itself), and leaves a study file already there as it is; then opens a `mailto:` email to
  ariel@rauntruth.com, its subject "New study request: " and the name, its body the name, the root's, Data's and
  Literature's links, whether the study file was written or already there, the summary document's name and link, and the
  requester's email. A write Drive refuses says why and sends nothing. Each Drive call here was approved by the owner on
  2026-12-09.
  Set by the owner on 2026-12-31: a link of another company's storage than the person is signed in with is checked all the
  same, as anyone may read it, with nothing asked of them first. Where the folder is not found so, its row says "Not
  found", and the form offers Switch Account at its end, saying on hover that the folder may be private and which
  company the person is signed in with. Dropbox and OneDrive show nothing to someone not signed in with them, so there it is not
  found without asking. Send then writes no study file, and the email says so.
  Offline, the item and the button say so in their tooltip and do nothing (`req/shell/offline/default`). Test:
  `web-tests/test_study_request_page.py` with `web-tests/study_request_driver.mjs`, and `web-tests/test_study_request.py`
  (the dialog is one on both pages).
  </details>

- `req/shell/study/review-link` A study in Review opens at its address for anyone, signed out, but is not listed.
  <details>

  Set by the owner on 2026-11-21. The owner shares the root by link when the study enters Review, so reviewers need no
  Google account: the study opens at its address, whose root the site's key can then read, and the switcher does not
  list it to anyone signed out: its stage in the study file is Review (`req/shell/study/stage`). Test:
  `web-tests/test_study_members_page.py`.
  </details>

- `req/shell/study/sandbox` A study's code never runs in the page: it runs in a sandbox, and all that passes between
  the two is messages the page treats as data.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879), in the study page and in Study Setup alike. The study's
  algorithm runs in a worker, its page code in sandboxed frames; neither has a network, an origin of the site's or any
  storage. A study is never given:
  - the user's Google token, or Drive: the shell reads, saves and submits;
  - the network, by any route: a request, a socket, WebRTC, a name looked up, a frame sending itself to an address;
  - storage: a study keeps nothing on the device, and what one kept before is not read;
  - the page's elements, its address, another study, or any place on it but the study's own panels
    (`req/shell/study/sandbox/panels`).

  The browser refuses each of these; a study's source is not checked for them. The policy that refuses is part of the
  frame's own document (owner, 2026-12-30), so a study opened offline is held by the same one. Every study runs this
  way, with no second route for one the sandbox does not serve yet. A study still ships with the site. Not covered:
  what a study's own panels say to the user.
  Tentative: the shell keeps for the user which of a study's Model menu toggles were on, the same for every study; a
  study is not told they are kept.
  Not built yet: each `req/shell/study/sandbox` entry below that names no test. `req/checks/hostile-study` is what
  holds it. Test: `web-tests/test_sandbox_page.py`, and the nor-finder pack's `study-code-in-the-page` check,
  which refuses an import, a stylesheet or trusted markup of a study's in the site's own pages.
  </details>

- `req/shell/study/sandbox/algorithm` A study's algorithm is handed the image and the settings and answers a model; it
  can ask for nothing else.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879). The page fetches all that Python needs, Python itself,
  the packages and wheels the study's `study.json` names (`req/shell/python/packages`) and the study's own modules,
  and hands them over before the algorithm starts; a module or package not handed over is missing, never fetched. The
  same holds for a study's `STAGES`, which are also handed the last run's answer, and what `req/shell/data/damaged`
  gives a version is part of the settings. Each study has a Python of its own (owner, 2026-12-30): nothing a study
  leaves in Python is there for another, and coming back to a study starts its Python again. Unload Python after each
  run keeps its checkbox and its timing (`req/shell/resources-dialog/unload-python`).
  Python runs in a worker of its own in a hidden frame of the study's sandbox, apart from the study's page code; the
  status bar's words while it loads and runs are the page's (`req/shell/python/on-run`).
  Tentative: a run has no time limit; one that is slow or never ends leaves the rest of the page working, and leaving
  its image and running on another, or leaving the study, ends its Python. A Python that cannot start or floods the
  page with messages is said to have stopped (`req/shell/study/sandbox/unanswering`), and the next run starts it again.
  Not built yet: an algorithm saying itself how far it has come, and a control that stops a run on the image it is on.
  In the tests every study's algorithm runs in that worker, in a browser, on its sample, and finds what the lab's own
  Python finds; no test puts anything in the sandbox's own place (the owner, 2026-12-31: the tests' fakes never hide
  it).
  Test: `web-tests/test_study_python_page.py`, `web-tests/test_python_sandbox_page.py`,
  `web-tests/test_sandbox_not_stood_in.py`, `web-tests/test_pyodide_shim.py`, `web-tests/test_study_imports.py`.
  </details>

- `req/shell/study/sandbox/drawings` A study does not draw on the image: it sends the shell a drawing, as SVG, a mask
  or glTF, and the shell draws it as sent.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879). A drawing is a layer of one kind, tools, model or
  edit (`req/shell/image/layers`), which the shell shows, hides and orders. The study colours it
  (`req/shell/study/sandbox/looks`); the shell adds only the highlight of `req/shell/study/sandbox/picking`. Each
  element that stands for one of the model carries that element's `id`. To change what shows, a study sends the
  drawing again, or only its changed elements; what did not change stays in place (`req/shell/rendering/no-rebuild`).
  Each form has a list of what it may hold, and the shell checks a drawing against it before any of it is used.
  Tentative: a drawing holding anything else is refused whole, as a malformed message is
  (`req/shell/study/sandbox/messages`), and the layer keeps the drawing it had.
  Tentative: a study's sample pictures of its looks (`req/setup/settings/looks`) pass the SVG list too.
  Tentative: a drawing says which image it is of, and one of an image no longer open is left out; what a study draws
  is sent again for the next image, but a mask of another size.
  Tentative: a change names a layer's outermost elements alone, and a study has at most 40 layers.
  Test: `web-tests/test_drawings_page.py`, `web-tests/test_study_drawings_js.py`.
  </details>

- `req/shell/study/sandbox/drawings/gltf` A 3D drawing is binary glTF 2.0 in the stack's coordinates, drawn by a 3D
  library over the stack, in the stack's camera.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879).
  - **Coordinates**: x and y in pixels, z in slices; the shell applies the spacing between slices, so a change of it
    asks the study nothing, and nor does turning the stack.
  - **What it may hold**: triangle meshes, for surfaces and tubes; `LINES` for hairlines; `POINTS` for points; one
    node per model element, its name the element's `id`. There are no dashed lines: an element awaiting a verdict is
    told apart by colour or transparency.
  - **Over the stack**: the drawing is never hidden behind the stack's signal.
  - **Tubes**: a vessel is a tube as wide, at each point of its centre line, as the vessel there. The library the
    sandbox gives a study makes one from a line with radii.
  - **The library**: three.js at one pinned version, checked against a fixed SHA-256 as the site is built, served from
    the site, and loaded only when a study shows a 3D drawing (owner, 2026-12-30).

  Tentative: all its data is in the one file. A file naming any address, or holding an image, a texture, a camera, a
  skin, an animation or an extension, is refused, as is one over the size and counts the shell allows.
  Tentative: what glTF does not have goes in a node's `extras`, and nothing else does: a text the page writes beside the
  element, `label`, or several, each at a place of its own, `labels`, of which the one nearest the pointer is written; how
  wide a point is drawn, `size`, a line, `width`, and the ring a point is drawn as, `ring`, in screen pixels; and `pick`,
  false for an element no click takes.
  Tentative: a point or a line may say how far what it stands for reaches at each of its points, `_RADIUS`, in the image's
  pixels. A point is drawn no smaller. A line is drawn by how wide that is on the screen: under 2 pixels out, the line
  alone; from there, the outline of all such lines together, so that their walls merge where they meet, with the line
  fainter in it and the stack read through it; from 6, rings along it too. A click finds it at its line.
  Tentative: a study may have what is far from a place of the stack dimmed while something there is dragged, and write one
  line at the view's corner.
  Tentative: an element's points may each have a colour of its own, `COLOR_0`. Points are drawn over the surfaces of
  their layer. A clear surface shows through to what is opaque, never to another clear one, so it is no darker where two
  meet. A patch names the elements it changes and those gone; the rest stay.
  Test: `web-tests/test_model3d_page.py`, `web-tests/test_gltf_allowed_js.py`.
  </details>

- `req/shell/study/sandbox/drawings/mask` A picture made of pixels is sent as a mask: the image's width by its height,
  one byte a pixel, with its look.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879). A mask of any other size is refused.
  Tentative: a byte names one of the looks sent with the mask, each a colour and an opacity, so one mask can hold
  several; 0 is clear, and a byte naming no look is refused.
  Test: `web-tests/test_drawings_page.py`, `web-tests/test_study_drawings_js.py`.
  </details>

- `req/shell/study/sandbox/drawings/svg` A 2D drawing is an SVG fragment in the image's coordinates, holding shapes,
  paths, text and groups alone.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879): no script, link, `image`, `foreignObject`, event
  attribute or outside reference.
  Tentative, the whole list, anything not on it refused:
  - elements: `g`, `path`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `rect`, `text`, `tspan`, `title`;
  - attributes: an element's own geometry, `transform`, `fill`, `stroke`, `stroke-width`, `stroke-dasharray`,
    `stroke-linecap`, `stroke-linejoin`, `opacity`, `fill-opacity`, `stroke-opacity`, `font-size`, `text-anchor`,
    `dominant-baseline`, `pointer-events`, `vector-effect`, `data-id` (the element's `id`) and `data-fixed`;
  - no `class` or `style`, and no value holding `url(`.

  Tentative: a group with `data-fixed`, naming a point of the image, keeps its size on the screen about that point at
  every zoom, as handles and labels do, with no message to the study. Such a group has no `transform` of its own and
  holds no other. Two elements of one layer never carry the same `data-id`, and a drawing not written whole, or holding
  a comment, a declaration or an entity but XML's own five, is refused.
  Test: `web-tests/test_svg_allowed_js.py`, `web-tests/test_drawings_page.py`.
  </details>

- `req/shell/study/sandbox/gestures` A pointer gesture over the image is the shell's; the study draws the handles and
  answers an ended gesture with an action.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879). A study's edit layer sends a drawing of its handles.
  When a gesture on one ends, the shell asks the study once for the action it makes and logs it like any other
  (`req/shell/ground-truth/history`). Escape cancels the gesture with nothing changed (`req/shell/drag/escape`).
  While something is dragged the model moves with it, not the handle alone, in 2D and in 3D (the owner's choice, from
  the measured cost of both): the study is told where the pointer is once a frame at most, and not again before it has
  answered, and sends what of its drawing that changes, with the model it would make as the preview
  (`req/shell/study/drag-preview`).

  Tentative: a study names its gestures, and says of each at any time what a press of it is on (elements of the layers it
  lists, of any kind; the image where no element is; or anywhere on it) and its shape:

  - a drag: from a press on it that then moves more than 4 px on the screen. Let go in place it is a click as any other,
    or with the right button opens the menu;
  - a stroke: from the press itself, a dab included, every point the pointer went through told. While one is taken
    anywhere on the image, a press neither pans nor picks;
  - a click: a press let go in place, before the page picks what is there. It may be followed: the study is then told
    where the pointer goes from one click to the next, no button down, and Escape or Enter gives that up, the Esc key showing.

  A gesture may be the right button's, may name the layers whose element under the pointer it is told of, never the one
  it holds, and may give the pointer a cross, or a ring as wide as it says in the image's pixels, which the page draws.
  A place is a point of the image; over a stack in 3D it has a slice too, at the depth of the element held, else at the
  brightest voxel shown under the pointer, and beside the stack a click is none. A press on an element is its gesture's
  before one that takes the image. The page's own come first: the ruler, and in 3D the pan's press.
  Tentative: a study's gestures are taken only while the user annotates. An action that is not taken, a study that stops,
  and another image opened each leave the model as it was.
  Test: `web-tests/test_gestures_page.py`.
  </details>

- `req/shell/study/sandbox/ground-truth` The shell holds the model and its log; the study says what an action makes of
  a model.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879). Handed a model and an action, a study's ground-truth
  code answers the model after it. The same model and action give the same answer
  (`req/shell/ground-truth/history-replay`). But for a run of its algorithm, a study changes the model in no
  other way: a panel, a menu item or a gesture sends an action. A model's
  progress, in Study Setup too, is its tasks done out of all its tasks (owner, 2026-12-30).
  Tentative: an action the study fails to run, or answers with what is no model, is not logged and the model stays as
  it was; a whole log is replayed in one exchange, the answer naming the actions skipped. An undo, a redo or a jump in
  Edit History is one exchange too. Changes asked for while one is under way are made in their turn. An action is kept
  as
  who acted and when, which the shell says and the study is not told. Test: `web-tests/test_sandboxed_state_js.py`,
  `web-tests/test_sandboxed_state_page.py`.
  </details>

- `req/shell/study/sandbox/image-browser` A study's own way to find an image is handed the list of images and answers
  the one chosen; the shell fetches and opens it.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879). The shell draws the rows the study asks it to list, and
  opens them: the same rows, thumbnails, kept copies and throttle wait as the index's list. The study is told when the
  dialog opens or a folder row is opened, when the store's wait begins and ends and when the network is back, and says
  which folder to list, or passes on the link typed.
  Tentative: a folder is named to the study by a ref the shell made for it, never by its id in the store, and a ref the
  shell did not hand it is refused.
  Tentative: drawn in a frame in the Open Image dialog, the two frames of `req/shell/study/sandbox/panels` being
  those of the left bar; Escape in it closes the dialog, and its hover help is the page's.
  Test: `studies/viewer/web-tests/test_image_browser.py`.
  </details>

- `req/shell/study/sandbox/looks` The study's looks, set in Study Setup, are the colours of what it draws: the shell
  hands them over as the study starts and whenever one changes.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879; `req/setup/settings/looks`). On a change the study sends
  its drawing again in the new colours; the shell recolours nothing itself. A look's colour is the one of the theme on
  show, so a change of theme is a change of the looks. Test: `web-tests/test_drawings_page.py`.
  </details>

- `req/shell/study/sandbox/menu` The right-click menu asks the study what it offers for what is under the pointer, and
  the shell draws it.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879). The study is handed the `id` under the pointer and
  answers the items of `req/shell/image/menu`; choosing one does the action the study gave it.
  Tentative: it is also handed the point of the image, over a stack in 3D with its slice, since an item may add
  something where there is nothing; an
  answer that comes after the user has pressed elsewhere opens no menu.
  Tentative: over the image of a study that has a menu, the browser's own menu never opens, a point the study offers
  nothing at included: the page must allow or refuse it before a study can answer.
  Test: `web-tests/test_drawings_page.py`, `web-tests/test_image_point_page.py`, `web-tests/test_model3d_page.py`.
  </details>

- `req/shell/study/sandbox/messages` A message from a study does only what its kind allows; one that is malformed does
  nothing.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879): the shell treats a message as data. Text in one shows
  as text (`req/shell/rendering/outside-text`), and nothing in one is run or taken as markup, an address to fetch or a
  file to open.
  Tentative: a message is malformed when its kind is unknown, a field is missing or of the wrong type, a number is not
  finite, an `id` it answers was never asked, or a text or a buffer is over its kind's limit. It is dropped whole,
  changes nothing and is counted in the page's log as that study's; the study goes on, and its next good message is
  taken. Malformed messages, however many, neither throw in the page nor fill its log.
  Tentative: a study says nothing that passes for the page's own: none of its tasks is keyed as the Upload row, a key
  its panel says was pressed there presses no button of the page's, its cursor's icon is shapes alone, and its table is saved as a CSV, in
  which a word that a spreadsheet would run as a formula is written with an apostrophe before it.
  Tentative: messages are taken only from the frames the shell made for the study on show; what arrives after the
  study has left is dropped. A study built for another version of the messages opens with no page code of its own.

  Test: `web-tests/test_hostile_study_page.py`, `web-tests/test_protocol_js.py`.
  </details>

- `req/shell/study/sandbox/panels` A study draws in two places, both in the left bar: its ground-truth tasks and its
  summary box.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879): "2 rendering frames in the left bar and that's it."
  Each is a sandboxed frame; a third, never shown, holds the worker the study's logic runs in. A study adds nothing to
  the toolbar and floats nothing over the image. What is selected on the image shows inside the tasks, in the same box
  in every study. Each panel is handed the model and the current item, and sends actions. The shell's own parts of those
  boxes stay the shell's (`req/shell/ground-truth/tasks`, `req/shell/summary/mask`).
  A panel's hover help and menus are drawn by the page, as plain text, so they are not cut off at the left bar's edge
  (set by the owner on 2026-12-30).
  Tentative: a panel is as tall as its content, with no scroll bar of its own; it follows the page's theme; the page's
  keys act with the focus in it as they do elsewhere (`req/shell/image/keys`); it is not loaded again while its study
  is on show, the tasks' standing under whichever task is open; it is handed a picture of a part of the image when it
  asks for one; and it sends an upload only after the user pressed Update Common Model.
  Tentative: the summary's panel may offer tables of the study's own beside the analysis (`req/shell/extractions/save`),
  asked for as one is saved, there or by a link in the panel (or by that alone, as it says), on the user's press alone; and is told the mask
  (`req/shell/summary/mask`); a panel that brings a point of the image
  into view leaves the view alone where the point is in its middle already; one may have the image shown plain, the
  model over it and a stack in 3D, for its area alone or from then on; and a drag inside a panel is given up by Esc
  as the page's are (`req/shell/drag/escape`), which the keys legend says (`req/shell/drag/hint`).
  Tentative: a panel's own settings are kept in this browser by the shell, under the key the study's `study.json` names
  (`keeps.settings`), and told to its panels as they begin. Settings lists them (`req/shell/account/settings`), and the
  Model menu's toggles of the study on show, where its `keeps` has words for them.
  A study says in its `study.json` which of the two it has (`req/shell/study/layout`).

  Test: `web-tests/test_panel_frames_page.py`, `web-tests/test_protocol_js.py`.
  </details>

- `req/shell/study/sandbox/picking` The shell finds the element under the pointer and highlights it, and the selected
  one, asking the study nothing.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879). In 2D it is the SVG element under the pointer, in 3D
  the first node a ray through the scene meets; both give the `id` the study put on it. The highlight is the shell's,
  the same in every study.
  An element's `title` is shown in the page's own box for hover help, beside the pointer, never in the browser's tooltip.
  Tentative: a pointer within a few screen pixels of a thin line or a point is on it; an element with no `id` is never
  picked; a mask holds no elements, so what a study shows only as a mask is pickable where it also sends an SVG shape,
  which may be clear. A pick is told to the study, which says what task it belongs to
  (`req/shell/ground-truth/selection`).
  Set by the owner on 2027-01-01 (missingbulb/RaunTruth#1879): the highlight is a thin ring in every study, in 2D and in
  3D, one mark alone: no study draws a ring of its own round what is selected or under the pointer.
  Tentative, how it looks: it is in the Ring colour (`req/setup/settings/tagging`), two screen pixels wide round the one
  selected and thinner round the one under the pointer. In 2D it is a circle a few screen pixels clear of the element,
  with a dark edge that keeps it seen over a bright image, under what the study draws, so its own colours stay; the one
  selected has it even where it draws nothing. Edit History's ring round a row's item is drawn so too. In 3D it follows
  the element's edge. Vascular selects nothing: the item its walk asks about is traced in that study's own look,
  "Current item".
  A handle, in an edit layer, is not picked; one that a gesture takes (`req/shell/study/sandbox/gestures`) is marked
  under the pointer as an element is, and while a stroke takes every press nothing is. Test:
  `web-tests/test_drawings_page.py`.
  Tentative, in 2D: an element may say a point and how near it is met (`data-near`), and is then met by that alone, the
  nearest of those the pointer is that near, drawn or not; under the pointer it is marked only while it draws something,
  and so is an element that says it is clear (`opacity="0"`), which the study is told is under the pointer. An element may
  ask for the pointer cursor, which shows over what of it is drawn.
  Tentative, in 3D: an element with no name, or said not to be picked, is seen through; a wholly clear one is picked; a
  point is met before the surfaces of its layer, as it is drawn over them; and the study may name more elements to be
  marked as the one selected is. Test: `web-tests/test_picking3d_js.py`, `web-tests/test_model3d_page.py`.
  </details>

- `req/shell/study/sandbox/state` Each part of a study in the sandbox is sent what it watches of the page's state, only
  what changed of it, and writes only what is its own.
  <details>

  From the owner's decisions of 2026-12-30 (missingbulb/RaunTruth#1879): the shell holds the model, its log and the view
  state (`req/shell/study/watched`), and all that passes is messages. The study's logic runs in a worker, which has no
  page.
  Tentative, how it is done:
  - A study names what each of its parts watches: the model, a key of the view state, a value of the page's. A part is
    sent those keys alone, once an event, and of them the ones whose value changed. A model is sent once, then only as
    what changed of it, so a hover sends no model.
  - An image is told of by its name, size and scale, never where it is kept. The file a study writes of its model is
    given the image's name and SHA-256 by the shell, where it names an image, and where the image is kept, where it leaves
    room for that (a `location` of null).
  - The algorithm chosen is told to whichever part watches it, and so are the Model menu's toggles, choices and sliders
    (`req/shell/image/toolbar`). The shell keeps each toggle as the user left it, for each study, on the device (set by the
    owner on 2026-12-31, missingbulb/RaunTruth#1879).
  - A part may watch how many edits the image's log counts, for a line that says so.
  - A panel is mounted once the logic has said what the study's own view state is, so it never finds a key of it missing
    and nothing it writes of it is lost.
  - One table says who writes each key of the view state. A write of another's
    key is refused whole, with what came with it, and so is an action while the user is not annotating, or before there
    is a model.

  Test: `web-tests/test_sandboxed_state_js.py`, `web-tests/test_sandboxed_state_page.py`.
  </details>

- `req/shell/study/sandbox/unanswering` A study that fails or does not answer costs the user its own part of the page
  and nothing more.
  <details>

  Set by the owner on 2026-12-30: the status line says "This study stopped answering." beside a button "Restart
  study", shown only when it happens.
  Tentative, the rest of it (missingbulb/RaunTruth#1879 asks for the sandbox and does not say):
  - An error in a study's code is written to the page's log, and so to a problem report, as "The study's code failed:"
    and the kind of error, never its text, which could hold a file's name; a message the page took no notice of, as
    "Ignored a message from the study:" and why (the words approved by the owner on 2026-12-31). The page goes on.
  - A study asked something has 2 seconds to answer; a run of the algorithm has no limit and can be stopped. Past the
    limit the shell stops waiting, says so on the status line and offers to start the study again; a late answer is
    dropped.
  - The image, the model, its log and the draft are the shell's: nothing marked is lost, and the study started again
    is handed them as they stand.
  - An algorithm that does not stop when told is ended all the same.

  A study's logic runs in a worker, so one that never yields is stopped like one that does not answer. Not covered: a
  panel's own drawing code that never yields freezes the page, but in a Chromium that gives the frame a process of its
  own: the other browsers run a frame on the page's thread, which the page cannot then interrupt.
  </details>

- `req/shell/study/sandbox/view-changes` A drawing that depends on the view is sent again only when the zoom crosses a
  threshold the study named, the depth colouring changes, or the user sets the spacing between slices.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879): the shell tells the study of those alone, and
  nothing is recomputed while the stack turns. A zoom that crosses no threshold sends nothing.
  Tentative: the study is told once per crossing, in either direction, with the zoom it is now at; a zoom exactly on
  a threshold has crossed it. The 3D view's zoom, in times the whole stack, has thresholds of its own. `page.framed` says
  whether the area being worked is alone in view (`req/shell/analysis/area-key`).
  Tentative: of the depth colouring it is told which channel, over which slices and by which colours; of the spacing,
  how wide and high a pixel is, how far apart the slices are now and whether anyone stated it. A study may also have
  a point of the stack looked at from the side, and is told of the element under the pointer. Test: `web-tests/test_model3d_page.py`,
  `web-tests/test_drawings_page.py`, `web-tests/test_study_drawings_js.py`.
  </details>

- `req/shell/study/sandbox/voxels` A study whose code reads the stack is handed one copy of it for each image opened.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879). The copy is at full resolution and is let go with the
  image. A mask the study makes from it is handed to the shell, not copied back. Memory shared between the two is
  considered only if the copy misses its target (`req/checks/study-cost`).
  Tentative: a flat image's planes are handed over the same way; only the hidden frame of
  `req/shell/study/sandbox/panels` is handed either.
  Tentative: the copy is handed over when the study asks, a slice of a channel to a message, each slice once an image. A
  mask is of the volume the 3D view draws, whose size the study is told, and one of any other size is refused.
  Test: `web-tests/test_model3d_page.py`.
  </details>

- `req/shell/study/scorer` A study that makes a model scores one model against a ground-truth model in `scorer.py` at the top of its folder: how it scores, in words, and the code that does it.
  <details>

  Set by the owner on 2026-12-07. `scorer.py` holds `SCORING`, the outline the page shows under How precision and recall
  are scored, and `score(model, truth)`, which compares two documents of the study's model schema
  (`req/shell/study/model-schema`) and returns the counts precision and recall are made of. Neither reads the
  shell's fields: a model scores the same whatever its history says. The lab scores an algorithm by turning its output
  into a model first, so what is scored is what the page would save. Test: `web-tests/test_study_models.py`.
  </details>

- `req/shell/study/settings` What a study's owner changes lives in the study's settings file on Drive, set on Study Setup; `study.json` holds only what is tied to the code.
  <details>

  Changed by the owner on 2026-12-17 (approved by the owner on 2026-12-17). The settings file also holds who marks an
  image's areas, `areas_by`: `owner` for those who manage the study alone, `taggers` for anyone who may save to its data
  folders too (`req/shell/data/annotations`); any other value is none. Where the file holds none the page goes on with
  `owner`, what every study did before, and the next ordinary write of the file writes it; no write is made to fill it in, and
  a file saying `taggers` is never overwritten by it. Test: `web-tests/test_study_root.py`.

  Changed by the owner on 2026-12-15. The label of each result measure is dropped: Results titles a measure by its
  own title from `study.json` (`req/setup/results`), Study Setup sets no label, and a `measures` key a settings file
  still holds is kept as it is and read by nothing, so no fallback label is written into it. What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Built: both pages read the settings file's name,
  description, article, channels, areas and ring colour; Study Setup writes them. On 2026-12-20
  (missingbulb/RaunTruth#1407), every study's settings file having been seen to hold them, `stage`, `article`,
  `channels` and the ground truth's `areas` and `ring` left every `study.json` with a root. Changed by the owner on
  2026-12-20: `title` and `description` stay in `study.json` too, as the name and description the build gives the
  Study Directory and a shared link's preview (`req/shell/site/icons`); the page still shows the settings file's once
  it has read it, and a name changed in Study Setup reaches a link's preview only once `study.json` says it too. The
  settings file
  (`req/shell/study/one-file`) holds the study's name (`title`), its `description`, its `article`, its `channels`
  (each one's name, colour, whether it shows at first, depth colouring and description), the ground truth's `areas`
  and `ring` colour, and the label of each result measure (`measures`, by the measure's `key`, which `study.json`
  keeps for each measure, one of its own); the repo holds no copy and no fallback for any of them.
  `study.json` keeps `root`, how the settings file is found, and everything tied to the code: `python`, `phases`,
  `actions`, `modelMenu`, `progress`, `summary`, what each measure counts, `files`, `services`, `offline`, and `view`,
  the brightest projection among it. It holds no `stage` (`req/shell/study/stage`). Both pages read these settings
  from the settings file as the study comes in, by the read that brings its stage, and the study page shows the study
  only once they are in; a study opened offline shows them as this device last read them. The owner's rule of 2026-12-09, for
  this and for every value the page needs and the storage lacks: the page goes on with the value it selects in its
  place, and writes that value into the storage with the next ordinary write of that file, by whoever makes it; it
  never makes a write of its own to fill it in. So a study whose settings file lacks one of these is shown with the
  fallback, and the next save of the settings file by a study owner's page (a setting changed, a stage change, a lock)
  carries every such value with it, every other key kept, unknown ones included, but for the keys no page reads any more, which the owner listed on 2026-12-13 to be dropped on that save: `extractions`, `curated`, `submissions` and `review`. The fallback is what the study's `study.json` holds while
  it still holds the key, which the studies of today do until each one's settings file is seen to hold them all, the
  keys then leaving `study.json`; after that, and for a study set up from then on: its id as its name, no
  description, no article, the channels its files name, 4 areas, a green ring, and each measure labelled by its key. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): a study with
  no root, the Image Viewer, keeps `title`, `description` and `channels` in `study.json`, having no settings file.
  Test: `web-tests/test_study_root.py`, `web-tests/test_study_settings_page.py`, `web-tests/test_study_contract.py`.
  </details>

- `req/shell/study/stage` A study's stage, Setup, Develop, Analyze, Review or Public, is kept in its study file and set by the owner in Study Setup; it opens and closes actions as the table in the map says.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Built: the switcher shows each study's stage as the
  Study Directory holds it; since 2026-12-20 (missingbulb/RaunTruth#1407), every study's settings file having been
  seen to hold its stage, no `study.json` with a root names one, and whether a study has a stage at all is whether it
  has a root. `study.json` names no stage: the
  settings file's is the only one, and a study whose root holds no settings file, or whose file names none of the
  five, is in Setup. The switcher's list shows each study's stage as the device last read its settings file, the Study Directory's
  standing in until then (`req/shell/study/directory`); the study on show is drawn by its own settings file. A study with no root,
  the Image Viewer, has no stage. The names shown for the stages are being changed apart from this
  (missingbulb/RaunTruth#1373); the stored keys stay.

  Changed by the owner on 2026-12-09: wherever a person reads a stage's name, it is shown as Initialize (Setup), Tag &
  Optimize (Develop), Finalize & Analyze (Analyze), Submitted (Review) and Published (Public), names that replaced the same
  day's earlier ones, cut off in narrow windows for being too long: in Study Setup's stage strip, where at 900 px wide no
  name is cut off and the strip stays inside the window, the switcher's stage tag and the stage popup, the Promote and
  Move back items and dialogs (the freeze dialog's title "Promote to Submitted"), the stage table's sentences, the
  sharing's title and notes and the status line. The stored keys stay as they were, "Setup" to "Public", in the study
  file, `study.json`, the page's `data-stage` attributes and the code, so no study file is rewritten;
  `web/shell/stages.js` maps each key to its shown name. Analyze now means "Models and results are finalized: locked models replace the algorithm's answer in the study's
  numbers."; Review's sentence stays as it was. Test: `web-tests/test_setup_study_saga.py`,
  `web-tests/test_stage_table.py`.

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`, `req/shell/batch`): the map's row for marking an
  extraction GT or official is locking an image's model, on the study's own page, open in Develop and Analyze as marking
  was; the batch run is on the study's own page, from the avatar's menu, open in Setup, Develop and Analyze and closed
  in Review and Public, where nothing counts but what was frozen. What each stage means: Develop, "Locked models score
  the algorithm: each version's precision and recall is recorded."; Analyze, "Locked models replace the algorithm's
  answer in the study's numbers."; Review, "The results are frozen: the locked models are committed and the scores
  published. Locking and data are closed." The phrase a stage change's dialog uses for the action is "locking an image's
  model". Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): locking stays closed in Setup, as marking was; and the batch run closes in Review and Public.

  Set by the owner on 2026-11-22 (`dev/requirements/study-stages-map.md`, `dev/requirements/study-stages-spec.md`, WP6), in place of PreGT, GT,
  PostGT and Published. The stage is a key of the study file (`req/shell/study/one-file`), read, signed in or not (a visitor who never signs in reads the link-shared study file by the site's key, once on load, the one read the page makes of Google signed out; the switcher lists the study on show by the stage so read, Public listed and Review not, and `study.json`'s stage stands in until the read answers or if it fails), when the study comes in, when the user signs in
  or out and when the user saves; `study.json`'s `stage` is the one the study has until its file names one of the five (every study but the Image
  Viewer starts in Develop), and `null` for a study outside the model, the Image Viewer, which has no stage and so no annotating, marking, batch run
  or data to close. The one table of what each stage opens is `web/shell/stages.js`, read through `stageAllows(action)` by the shell, Study Setup and
  Data Management: Study Setup's data (open in Setup, Develop and Analyze, closed in Review and Public), viewing and running the algorithm
  (every stage; who may is Drive's sharing), running on one's own images (every stage), Start Annotating (open in Setup, for trial, Develop and
  Analyze, closed in Review and Public), marking an extraction GT or official (Develop and Analyze), a batch run (every stage; in Review and Public
  it counts once marked) and the numbers shown (none in Setup). `web-tests/stage_table.json` transcribes those rows of the map's table, and a
  test holds it to the map and to `stages.js`. The header's switcher (`req/shell/header`) shows each study's stage at the end of its row as a small
  label, in 10 px type, the stage's name bordered in its colour: red for Setup, yellow for Develop, green for Analyze, blue for Review, green and
  filled for Public. A study listed to everyone while signed out is one whose study file says Public for the study on show, which the page reads by the site's key (set by the owner on 2026-11-22), and for every other study one whose `study.json` says Public; the page reads no other study's file for that. The test
  for the signed-out read: `web-tests/test_study_members_page.py` (a file at Review shows as Review, annotating closed and not listed; at Public, listed), `web-tests/test_account_page.py` (the one read). Where Study Setup promotes or moves the study back the page takes the new stage at once. Public drops the steps that serve making ground truth
  (the study's postprocessing is not shown). The popup is `shell/study/stage-popup`. Test: `web-tests/test_study_contract.py`,
  `web-tests/test_status_bar_page.py`, `web-tests/test_stage_table.py`, `web-tests/test_stage_table_page.py`.
  </details>

- `req/shell/study/stage-popup` Hovering a study's stage label lists the five stages, what each means and what moves a study on; for the study on show it also gives the gate's conditions as the page measures them and one line for each action open to this user.
  <details>

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`): the gate's line in Develop, Analyze and Review is
  "N of M images have a locked model.", in place of the GT and official marks counted before; the Annotate line counts
  the images with no locked model ("Analyse: 12 images still need it", "Analyse: every image has a locked model").
  Set by the owner on 2026-12-08: the popup names neither the batch run nor the lock among what a user can do; the
  marking line and the Study Setup batch line are gone with them.

  Set by the owner on 2026-11-22 (`dev/requirements/study-stages-spec.md`, WP6). The popup opens beside the switcher while a label is hovered,
  listing the five stages in order with what each means, the hovered study's highlighted and the ones before it crossed out, and what the study needs
  to move on. For the study on show, below them: the gate's conditions the page can measure, from the study file's index and marks (in Develop, "n of
  m images have a GT mark"; in Analyze, how many have an official mark; in Setup, how many images the index lists), and one line for each action
  open to this user in this stage: viewing and running the algorithm, running on their own images, for someone the store lets save "Annotate: 12
  images still need it" (the images in the study's index, hidden ones left out for those who may not manage it, that carry no GT mark), and for
  someone who may write the root the Study Setup actions the stage opens. Someone who may not save has no Annotate line, nor has anyone in a stage that
  closes annotating. Decided by the owner, 2026-11-23: the gate's wording for each stage, which the page can measure only in part (the owner's judgement is the real gate).
  Test: `web-tests/test_stage_popup_page.py`.
  </details>

- `req/shell/study/switch-in-place` Switching study happens in place: no reload, and the new study starts as a fresh load of its address shows it.
  <details>

  Choosing a study in the switcher, or going back and forward between studies, changes the address
  and swaps the study without reloading the page: the leaving study's Python goes with it, and the new
  study's starts at its first run (owner, 2026-12-30, `req/shell/study/sandbox/algorithm`). The image on show is
  unloaded, as Unload does, and nothing of it carries over (its
  steps, its results, Python's copy of it), so the new study starts as one just opened. The study that leaves
  takes its frames and its drawing with it, and an answer its Python was still working on is
  dropped. Set by the owner on 2026-11-07, in place of a reload: the page then is what loading the new
  study's address afresh shows, element by element (each one's attributes, text, form values, scroll and open
  popups) and in the shell's own state, nothing of the study before left anywhere: not the zoom, the 3D view's
  parts, a folder Data Management had open, an edit, the remote files dialog's listing, or a ground-truth line.
  What the browser keeps carries over as a reload would keep it (who is signed in, the theme, the
  user's choices, the images kept here), and so do the tab's own measures in the status bar. Test:
  `web-tests/test_study_runs.py`; and `web-tests/test_shell_states_page.py`, where the longest path of the shell's
  study and of each study whose `states.json` says why it `switch`es ends by going to another study and back, the
  study back compared with a fresh load of its address (set by the owner on 2026-11-20, in place of every path: the
  other paths' last states add little the first does not; narrowed to those studies, and to the study back, on
  2026-12-21).
  </details>

- `req/shell/study/viewer-choice` The shell chooses the viewer per image: a flat image in 2D, a stack in 3D where
  the study draws in 3D, else in 2D.
  <details>

  Changed by the owner on 2026-12-07: the viewer is not a study setting, and `study.json` names none. A stack opens
  in 3D but where the study draws over none there, which its logic says (`on3d`, tentative), and in 2D then. Key E
  switches it either way (`req/shell/image/views-2d`). A study that wants no stacks refuses them by the files it
  accepts. Test: `web-tests/test_viewer3d_page.py`, `web-tests/test_study_contract.py`.

  Both viewers are behind one interface: show the opened image, draw the study's layers over it, report a pick and a
  lasso in image coordinates, zoom and pan. The 3D viewer (`req/shell/viewer-3d`) keeps that interface and shows a stack
  in 3D in the 2D view's place.
  </details>

- `req/shell/study/visibility` A study's address opened by someone who may not see it says so, naming the account signed in.
  <details>

  Set by the owner on 2026-11-04; rewritten on 2026-11-21. Every study under `studies/` is listed: the header's switcher
  may offer it, to those `req/shell/study/members` says, and a `study.json` names no `visibility`. The shell's tests
  run on a study of their own, `web-tests/studies/teststudy/`, which the tests' server serves beside the real ones and
  the site never publishes (set by the owner on 2026-12-02). A study's address opened by someone who may not see it, signed in with an account
  Drive does not let read its root, says that account cannot open it, naming the account, and offers Sign out; signed
  out, it says the study is "not open right now". Either way the study's own code is not fetched, and the Image Viewer
  opens instead. Where Drive cannot be asked (offline, the token run out with nothing learned), the study opens.
  Test: `web-tests/test_study_members_page.py`, `web-tests/test_study_contract.py`.
  </details>

- `req/shell/study/watched` A study's controls are drawn from the shell's watched state: each names what it shows and is redrawn once, at the end of the event, only when that changed.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313). The shell keeps, beside the model its log holds,
  the view state of the study's page: its own keys (`selected`, `hover`, `task`, `area`, `preview`, `tagging`,
  `areas`, `mask`, `zoom`) and the keys the study's logic declares (`export const viewState = {…}`, each
  with its first value); writing a key nobody declared is refused. A part registers a watch under a name: what it
  selects from one snapshot (`model`, `shown`, the view state, the page's state) and how it draws it. A change to
  the log or to the view state is drawn at the end of the event it happened in, every selection made on the same
  snapshot before anything is drawn, and a watch is drawn only when what it selected is no longer the same;
  a list is drawn item by item, only the items that entered, changed or left. A canvas and the 3D view still
  paint once a frame at most. A watch ends with the study, or with the signal it was given. The shell counts
  every draw by its watch's name, which the tests read. Test: `web-tests/test_watched_state_js.py`,
  `web-tests/test_watched_page.py`, `web-tests/test_image_point_page.py`, `web-tests/test_study_contract.py`.
  </details>

- `req/shell/summary/download` Download Summary, a download icon on the Summary box's header, saves the study's summary as one standard CSV.
  <details>

  Changed by the owner on 2026-12-30: Summary shows no result, and offers no download, until something is counted or
  marked; a real 0 after a run still shows. A model shown read-only, of the store or a file of this computer, has its
  own result in Summary, and both Download Summary and Download Analysis are offered, the second giving the document as
  it was read. The studies count the watched state's `result`. Tests: `web-tests/test_left_bar_page.py`,
  `web-tests/test_annotate_mode_page.py`.

  Changed by the owner on 2026-11-24: the button is not at the box's foot with its name written out but on the box's
  header, a download icon alone, Download Summary its tooltip, as Download Analysis is on the Analysis box's.

  Set by the owner on 2026-11-16: the study works out the numbers worth reporting, the shell exports them, the same
  way for every study. A study hands the shell its summary as data, `shell.summary.set({over, rows})`, and takes it
  back with `set(null)`; while it has one the box's header carries Download Summary. The file, `<image name>_summary.csv`, is
  one table with a row per measurement: `image`, `study`, `counted_over` (what the study says it counted over, such as
  a mask), `measurement`, `unit`, `value` for a single number, and `n`, `mean`, `sd`, `median`, `min`, `max` for a
  distribution, a column left empty where the row has none. A summary goes with the study that set it, and with the
  image: opening another image or study takes the button away until the study sets one again. Test:
  `web-tests/study_page_driver.mjs` (TestStudy).
  </details>

- `req/shell/summary/mask` Define Area of Interest, at the Summary box's top, lassoes the area the study's summary counts; the shell draws and keeps it, the study decides what lies inside.
  <details>

  Changed by the owner on 2026-11-24: the button reads Define Area of Interest, not Add mask.

  Set by the owner on 2026-11-16, in place of the studies' own masks: one mask for every study, offered only
  by a study whose `study.json` says it can count inside one (`"summary": {"mask": true}`; every study filling the
  Summary box says true or false). Define Area of Interest switches to the image, shows all of it (a stack seen from straight above,
  held still, the area running through every slice) and lets the user lasso an area by dragging; Esc cancels, and a
  lasso a few pixels across is no area. Lassoing again adds an area by exclusive or, so one inside another cuts a hole.
  The borders show as a pulsing dashed line over the image, or over the stack following the view as it turns, and the
  inside is tinted a very transparent white only when areas overlap or nest. Clear mask, shown while a mask is on,
  removes it. The mask is kept in the image's pixels on this device, per study and file name, under the study's
  `<id>-mask-v1:<file>` key (a study's mask from before may keep its own key), and the Storage tab lists it with the image's
  selections. It shows only while the summary does, which is in view mode and edit mode alike (owner, 2026-11-30: "Why
  is the summary box contents affected by the fact we're in edit mode or view mode? It shouldn't"). The study reads `shell.mask`: `polygons()`, `inside(x, y)`, `damaged()` and `on(fn)`
  for each change; `inside` is false in a damaged area (`req/shell/data/damaged`). Set by the owner on 2026-11-17: an
  image with an area of interest starts with it as its mask (`req/shell/data/area-of-interest`), and a mask the
  viewer draws is theirs, kept as above. Test: `web-tests/test_study_contract.py`,
  `web-tests/test_study_index_page.py`.
  </details>

- `req/shell/support-requests` Where a person meets something the site is known to lack, one click opens an email saying
  they would use it but for that.
  <details>

  Set by the owner on 2027-01-01: "it's very important to allow users who stumble upon our app to be able to send us
  notes saying that because of one missing feature, they won't use us. And to simplify and streamline this feedback
  process." The email opens in the person's own mail program, addressed, its subject and one sentence written; the
  page sends nothing itself. It is offered only where the lack is met, so it intrudes on nobody else. The words and
  places were approved by the owner that day:
  1. The landing page, "(no Box yet: request)" beside the companies a person may sign in with, and "request" beside
     phones and tablets and beside other browsers, whose email leaves the browser for the person to name.
  2. A Box link pasted where a link is asked for (Add my Study's root folder, signed in or not, the Image Viewer's
     link box, Study Setup's Add folder): "Box is not supported yet. Tell us you need it", the second sentence the
     link. A web link of any other service the page does not know keeps the refusal it had and adds "Ask for new
     storage system support", whose email leaves the service for the person to name ("without us recognizing a
     specific service"). No email holds the pasted link.
  3. Tip 37, on where a study is kept: "Box is not supported yet: ask for it now".
  4. An image that does not open because the page has no reader for its kind (BigTIFF, a compression, a tiled
     cellSens image): "Tell us you need it" beside the status line's message, its email naming the kind and never
     the file. A broken file offers nothing.
  Supporting Box itself was weighed the same day and left out. Test: `web-tests/test_support_request_js.py`,
  `web-tests/test_study_request_page.py`, `web-tests/test_setup_study_saga.py`, `web-tests/test_idle_tips_page.py`,
  `studies/viewer/web-tests/test_image_browser.py`.
  </details>

- `req/shell/tools/ruler` A Ruler beside Zoom measures a distance on the image, in µm when the file gives a scale.
  <details>

  The Ruler button arms it: dragging from a point shows a circle of the reach around it, and on
  release the ruler alone stays on the image between the two points with their distance beside it.
  The distance is in µm when the file gives the pixel's size, its width and height each counted on
  its own axis, which may differ; in pixels when it does not. A click with no drag measures nothing.
  Once the ruler is down the image pans again; pressing the button again takes the ruler away, as
  does opening another image. The ruler keeps its place and size through zoom and the study's own
  drawing. On a stack in 3D (`req/shell/viewer-3d`) the Ruler works the same, on the plane of the top slice
  shown, where its first point lands: while dragging, a transparent white orb shows the reach around that point in
  depth too, and on release the ruler alone stays between the two points with their distance, through the view's turns,
  zoom and pans (owner, 2026-11-15). Test: `web-tests/test_ruler_page.py`, `web-tests/test_viewer3d_page.py`.
  </details>

- `req/shell/version-history` Clicking the version opens a Version history; a bubble points at it after an update.
  <details>

  Clicking the version in the status bar (it has no tooltip) opens a Version history popup: each
  release, newest first, with its date and what changed for the user. Each pull request that
  changes what users see tells it in a `Version-history:` line of one of its commit messages, at
  most 20 words, or says `Version-history: none`; a pull request changing `web/` without one, or
  whose line names a study, is blocked by the `version-history-told` work check, on the pending change as on
  the pull request, and no pull request edits a shared file for it. The history is the shell's: it
  names no study, and a change inside one study is not told (owner, 2026-12-16). The
  site build files each line under the release that first carried its pull request, read from
  main's history, after the releases told before in
  [`web/version_history.md`](../../web/version_history.md), which alone tells every release up to its newest. The browser remembers the version last seen; when the page has been
  updated since and the history names a change in between, a bubble points at the version saying
  "Click here to see what was updated since v…", until the user opens the history or closes the
  bubble with its ×. The history then marks the releases that are new. Its "Don't show the popup after updates"
  box turns that bubble off for good, a setting that follows the user and Settings also offers (owner, 2026-12-15)
  (`web-tests/test_version_history.py`, `web-tests/test_version_history_page.py`).
  A change that a tip of the empty viewer teaches ends with a link reading "Tip #N" (owner, 2026-12-21): it opens a
  popup over the history holding that tip's card, its number, title, picture and words as the empty viewer draws
  them, ‹ and › beside its number paging through every tip of the page, and Close, which Esc does too. The
  `Version-history:` line names
  its tips at its end, `(tip 34)` or `(tips 6, 34)`, words the 20 do not count; a change told before then names them
  in [`web/version_history_tips.md`](../../web/version_history_tips.md), by its pull request.
  </details>

- `req/shell/viewer-3d` The 3D viewer shows a z-stack in 3D, turning it by mouse; its channel rows drive it.
  <details>

  Changed by the owner on 2026-12-08: "The viewers' backgrounds should look the same ... They both should align to the
  dark-mode settings." Round the stack's box the 3D view shows the page's own background, light or dark as the theme
  is, as the 2D viewer shows round its image; the stack's box itself stays dark, as an image's is, and the box's size
  is written in the page's text colour. Test: `web-tests/test_viewer3d_page.py`.

  Set by the owner on 2026-10-31, moving the 3D MicroViewer into the shell. The page reads a stack as its
  flattened planes, which the 2D view shows unchanged, and every slice of every channel
  (`req/shell/image/open`). A stack opens in 3D or in 2D as `req/shell/study/viewer-choice` says, and key E switches
  it (owner, 2026-12-07, in the place of 2026-11-03's 3D only); where the browser lacks WebGL2 it shows in 2D alone. The 3D view casts rays through the stack in the browser (WebGL2), looking straight down
  as the microscope does. Dragging turns it about the screen's two axes, on past looking straight
  across, a sideways scroll spins it about the line of sight (owner, 2026-11-03), the wheel zooms,
  shift-drag pans, and a reset button puts the view back to the top. A Panning tile at the bottom left of the 3D view always shows,
  on while panning is on and off while off, its tooltip saying to press Shift to pan (owner,
  2026-11-07), its key "shift" with it (owner, 2026-11-08; drawn as `req/shell/image/keys` says since 2026-12-01); clicking it turns panning on or off, so that a plain drag
  pans instead of turning. Holding shift turns it on until shift is let go, which returns it to the state
  the tile holds. That state lives only while the page is open: it is never stored or restored (owner,
  2026-11-05). Panning is the bottom row of the image's keys legend (`req/shell/image/keys`, owner, 2026-11-16).
  Reset, on key R in the keys legend, its tooltip "Reset view to top", puts
  the view back to looking straight down, at the zoom the stack loaded at (owner, 2026-11-29; from the toolbar to the
  legend, owner, 2026-12-30); no menu of other views (owner, 2026-11-08), and the 2D view's Zoom, which zooms
  the 3D view (owner,
  2026-11-04) and its Ruler, measuring on the top slice shown (`req/shell/tools/ruler`, owner, 2026-11-15); the 2D view's other tools step aside. Brightest shows the brightest point along each
  ray, Surface a lit surface where the signal crosses a level, and colour by depth paints by the
  depth of that point so crossings at different depths read apart: the study's `view` sets the render
  it opens with. The depth is a row of the image box under the
  channels' rows, as a channel's row holds its points (owner, 2026-11-04): its first and last slice
  shown on one slider, and in the colour picker's place the spacing between slices, a box that reads with
  its unit ("1 µm") and steps up and down by its arrows and the arrow keys (owner, 2026-11-07). No count of the
  slices shown sits beside its name, and each row's picker sits at the box's right edge, its slider filling the room
  before it; a palette picker is framed as the colour picker is (owner, 2026-11-07). Colour by depth is each
  channel's own (owner, 2026-11-07): a small icon tick on each channel's own row beside its colour picker, no words
  and no palette bar beside it (owner, 2026-11-07). Set by the owner on 2026-11-24: the tick looks like a button, framed,
  and lit while it is on, and with its picker it is as wide and as tall as the spacing box under it, so the three line
  up. While it is ticked the
  row's colour picker becomes a palette picker, since the channel is then drawn in a range of colours by the depth
  of each point, not in one colour by its brightness alone. Two channels coloured by depth each take a different
  palette, so they read apart; a study's `channels` may tick it from the start (`depth`: true, or a palette's name).
  A study drawing over the stack reads the depth colours of the first shown channel coloured by depth. The slice
  spacing comes from the file, else from the study file's z-step (`req/setup/z-step`, saying who set it), else
  1 µm, called a guess, which the spacing's tooltip says; no text over the 3D view says it (owner, 2026-11-07). Every shown channel is drawn in its colour between the black and white
  points of its row, which redraw the 3D view as they move. The study's `view` sets the render and the
  spacing it opens with. A study draws over the 3D view, over the stack or beside it
  in the same camera, picks and drags there, and can keep only the stack inside or outside a mask of
  its own. The stack's own picture is drawn again only when what it is made from has changed (the camera, the
  slices and channels shown, a mask): the ruler and a study's marks are drawn over it as it stands (owner,
  2026-11-20). Test: `web-tests/test_viewer3d_page.py`.
  </details>

- `req/shell/views/second` Removed by the owner on 2026-11-29: there is no item view and no Items switch; what was found shows on the image alone.
  <details>

  Removed by the owner on 2026-11-29: the Items mode goes, the toolbar's switch, the shell's `views` and the studies'
  `views` slot with it; a study shows what it found on the image, its Analysis Tasks and its Summary. What follows is
  the item view as it was set, kept for the record.

  Set by the owner on 2026-11-02. A study with an item view (`#items-view` in its `views` slot) gets
  the shell's switch at the toolbar's left. The cards are small viewers of what was found; the switch reads
  "Items" with how many there are, and "Image" in the item view. The study counts them (`views.count(total)`,
  null until it has any) and hears which view is shown (`views.on(fn)`).
  Set by the owner on 2026-11-07: the shell turns the switch on once the study has counted its items and off
  while it has not; a study never turns it on or off itself. Set by the owner on 2026-11-24: while the study has
  counted none (before its algorithm has run on the image) the switch is not shown at all, rather than shown off. While the study makes ground truth for the user
  (annotating in a Setup, Develop or Analyze study, `req/shell/annotate/choice`) there is no item view and no switch:
  the tasks are listed in the left bar (`req/shell/ground-truth/tasks`), the image in the main area. Changed by the
  owner on 2026-11-19: a study's item view, shelved since 2026-11-04, is removed (missingbulb/RaunTruth#740), and with it
  the shell's `data-shelved` mark.
  Test: `web-tests/test_status_bar_page.py`, `web-tests/test_study_contract.py`.
  </details>

- `req/shell/waiting/slow-computers` Kind to slow computers: a slow button is held until its action is done; low memory is warned of.
  <details>

  A button whose action can take a while (Load, the study's slow actions — a finder, a
  CSV download, a ground-truth export, restoring defaults, say) is disabled the moment it is pressed, with a small spinner after its label,
  and comes back only when its action is done, including the worker's answer. A failed request
  frees its button. Browsers do not say how much memory is free, so when the browser reports 4 GB
  or less in all (Chrome and Edge report it), a popup on opening asks the user to close other tabs
  and apps, with tips (tab groups, the shortcut that reopens closed tabs, Memory Saver) and "Don't
  show this again". The page running out of memory shows it whatever was chosen, saying so. An
  image chosen while the study's own code is still coming in opens once the study is in, as loaded,
  the study's first step the one to do. Test: `web-tests/test_slow_computer_page.py`.
  </details>

- `req/shell/waiting/visible` Visible waiting: a spinner and the elapsed time, and a sweeping light while the study works.
  <details>

  While an image is read, the page shows a spinner and the elapsed time; while a study's
  action runs (a finder, say), a photocopier's light sweeps back and forth over the image, with
  what it is doing and the elapsed time below. Set by the owner on 2026-11-10, the light is the shell's: a
  study says only that it works and what it is doing, and over an image the shell sweeps it, in every study
  alike. Test: `web-tests/test_status_bar_page.py`, `web-tests/test_tagger_saga.py`.
  </details>

## `req/setup` Study Setup, the study owner's page

- `req/setup/algorithm` Study Setup's Algorithm section shows the algorithm's measured scores per version, the current algorithm and the scorer in pseudocode, and the development history as a timeline.
  <details>

  Changed by the owner on 2026-12-15. Algorithm is a section of the settings page, in the Finalize & Analyze group
  after Results (`req/setup/settings-page`): an aspect of the finished study, not of its running. What it reads and
  shows is unchanged; the trigger is no longer a sub-tab chosen. Approved by the owner on 2026-12-15 (it moves when the read is made, not what is read, nor how often):
  the section reads once per study in a visit, when it first comes into view on the settings page or is the one asked
  for, by its rail entry or its address; until then its place keeps its room and shows the page's waiting control
  (`req/setup/loading`). What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Three parts, in one column. **Scores**:
  a table of the study's algorithm versions with both kinds of score: the lab's grade, F1 on tiles judged by an AI,
  and precision, recall and F1 against the owner's locked models. The current algorithm is the centre of the table, in
  full weight; the older versions are less prominent, there for context. A score nobody measured shows "—". Beside each
  kind of score the table's head says what it was
  measured on, in one dim line (approved by the owner, 2026-12-09): for the owner's models the metrics file's own
  words, for the lab's grade "judged by an AI, not the owner".
  **Pseudocode**: the current algorithm alone, about eight lines, with no
  per-version layers, and the scorer the same way. **Development history**: one row per version, with its date, its
  idea, and how much it took to reach that performance: cycles, tokens, owner prompts, options considered, images
  tagged, and its F1. A count nobody recorded shows "—", under the dim note "Counts recorded from the next version
  on." (approved by the owner, 2026-12-09), which shows only while a row lacks a count. All of it is read from the
  study's development-history file, its metrics (`req/setup/algorithm/history`) and its list of algorithms
  (`web/algorithms.json`), which says which version is the current one, as the site publishes them, each asked for once, when
  the sub-tab is first chosen in a visit and never before; the sub-tab shows nothing of GitHub's and asks it for nothing; a study with no such file shows the three parts empty, their heads standing, and no line in their place.
  **Tentative**: the file's reads go through the page's calls,
  the site's logo turning (`req/setup/loading`). Test: `web-tests/test_setup_algorithm_page.py`.
  </details>

- `req/setup/algorithm/history` A study keeps its algorithm's development history in one file, created or updated whenever the algorithm is, by the skills that make a version.
  <details>

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370).
  `studies/<id>/web/development_history.json` (format `rauntruth-development-history/1`), published with the study's
  page code (`req/shell/site/published-files`, `req/shell/study/layout`). It holds, for the current algorithm, its
  pseudocode, about eight lines, and the scorer's; and one entry per version, newest first: the version's key as the
  study's list of algorithms names it, its date, null where nobody recorded it and never a guess, its idea in one sentence, the lab's grade where there is one (F1, and
  what judged it), and the counts of what it took: cycles, tokens, owner prompts, options considered and images
  tagged. A count nobody recorded is null, never zero and never a guess: the versions made before 2026-12-09 carry
  their date, idea and scores, taken from the study's ledger, and null counts. Precision, recall and F1 against the
  owner's locked models are not copied into it: they are the metrics file's (`web/algorithm_metrics.json`), joined by
  the version's key. The file is the record of how the version was made, so whoever makes a version writes its entry
  in the same change: `image-algorithm-development` and the skills of its family that end in a new or changed version
  (`algorithm-ideation`, `mutating-an-algorithm`, `fusing-algorithms`, `tuning-parameters`,
  `refitting-on-new-ground-truth`, `speeding-up-an-algorithm`, `borrowing-published-pipelines`, and a study's
  own skills of that family) say so, and say what each count is: a cycle is one scored round of the inner loop; tokens
  are the session's, as the harness reports them, null where it does not; an owner prompt is one message from the
  owner in the work that made the version; an option considered is one candidate scored or shown, kept or dropped;
  images tagged is how many images had a locked model when the version was scored. A check of the repo fails a study
  whose list of algorithms names a version its development history lacks. Test: `web-tests/test_study_contract.py`.
  </details>

- `req/setup/aspects` Study Setup is a layout of its own: the five stages across the top, a rail at the left, and beside it either Images & Models, a view of its own filling the window's height, or the one scrolling page of settings.
  <details>

  Set by the owner on 2026-12-30. Images & Models chosen in the rail brings the rail, and the folders in it, back to
  their top. Test: `web-tests/test_setup_page.py`.

  Changed by the owner on 2026-12-15. No tabs and no sub-tabs. **Images & Models** is the rail's first entry, the
  study's image folders listed under it; choosing it or a folder swaps the main column for the image browser
  (`req/setup/images-models`), filling the window's height with its own scrolling. Below it the rail is the table of
  contents of the one scrolling page of settings (`req/setup/settings-page`), and choosing one of its sections swaps
  the main column to that page. Each of the two keeps its scroll while the other shows. Literature and Results are
  sections of the settings page, no longer tabs. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): the page opens on Images & Models, every folder's
  images listed. The page still has no image viewer and no left bar. Test:
  `web-tests/test_setup_study_saga.py`. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Built so far: the rail, its sub-tabs, a panel
  each, and one column on a narrow window. The image folders stand in the rail under Images & Models, and Images & Models is one
  column on a wide window (`req/setup/images-models`). The rail holds four tabs: **Study
  Settings**, **Images & Models**, **Literature** and **Results**. Sub-tabs nest inside the rail under their tab,
  indented, never as a second column: under Study Settings, Study · Image View Defaults · Models · Algorithm ·
  Permissions · Sources (`req/setup/settings`, `req/setup/settings/view-defaults`, `req/setup/settings/models`,
  `req/setup/algorithm`, `req/setup/permissions`, `req/setup/sources`); under Images & Models, the study's image
  folders (`req/setup/images-models`). A tab's panel is one column, which reflows on a narrow window: no topic columns
  side by side, and no second column of what is chosen. Images, Ground Truth and People are gone as aspects: what
  Images held is Images & Models', Sources' and Image View Defaults'; Ground Truth's set-up of Analysis Files is gone
  (`req/shell/ground-truth/setup`) and its counts are Models'; People is Permissions. Results is as it was, its layout
  still open, only placed under the new rail (`req/setup/results`). No row carries a badge saying where its value
  lives: Sources says it once. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): the page opens on Images & Models, every folder's images listed, as it
  opened on Images; choosing a tab with sub-tabs chooses its first. What follows is the layout before it, kept for the
  record. Test: `web-tests/test_setup_study_saga.py`.

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`): Images shows an image's Analysis Files with the
  locked one carrying the lock (`req/setup/marks`), and Ground Truth no longer holds the images whose Analysis Files
  are newer than their GT (`req/setup/promote`); it counts the images with a locked model.

  Set by the owner on 2026-11-24 and 2026-11-25, replacing the Data Management column beside the shell's left bar and viewer. Under the
  header the page shows the stages (`req/setup/promote`), then a narrow rail listing the aspects, Images, Ground Truth, Literature, People and Results,
  one chosen at a time, its panel filling the rest of the page; the status bar stays. Images holds the folders
  tree with the study's folders to add and the Study images rules (the grouping tag, the tags that hide), the chosen folder's images as a
  grid or a list, and beside them what is chosen: a folder's sums and Update previews, the Tags box, an image's Analysis Files and
  their marks, and Open image… (`req/setup/image`). Ground Truth holds the set-up of Analysis Files, how many images have one and
  have a GT mark, and the images whose Analysis Files are newer than their GT. People holds the sharing check and the people. Results holds the results. Literature
  holds the study's papers against the repo's summaries (`req/setup/literature`). The status line, where the study's own page asks for an image
  or tells of one loaded, says Ready.: the page has no Load. The
  page opens on the same layout every time: Images, nothing chosen, the tree's folders unfolded, whatever it showed the visit before;
  it keeps no aspect, fold or choice. Set by the owner on 2026-11-26, after the walk of 2026-11-25: there is no Run on all images aspect,
  the images of a folder being selected on Images and acted on together (`req/setup/batch`); and an image chosen, in the grid or in the
  tree, keeps its folder chosen: the folder stays highlighted in the tree, its images and its sums stay on show, and what is set on the
  image shows beside them. Set by the owner on 2026-12-07: Images' places stand whether or not anything is chosen, so the page
  does not shift as a choice is made: with nothing chosen the folder's images, Selected Folder, Selected Image, Tags and
  Analysis Files show empty, each saying in one dim line what it waits for (No folder chosen, No image chosen, No folder or
  image chosen), their controls disabled; no other line asks for a choice. Test:
  `web-tests/test_setup_study_saga.py`.
  </details>

- `req/setup/batch` On Study Setup the owner selects images by click, Ctrl/Cmd-click, Shift-click, checkbox or tag, and acts on the selection from the detail pane: tags it, hides it from members, requests a model or takes the request back.
  <details>

  Accepted by the owner on 2026-12-30: a person may select several images and look for a description to give them
  all, and a description stays one image's.

  Accepted by the owner on 2026-12-30: a person may tick several images and then click one card to look at it, and the
  ticks go: a plain click selects that card alone.

  Set by the owner on 2026-12-30: hovering Request a model says "Marks the images as Wanted in the members' list. It
  runs nothing." Test: `web-tests/test_setup_page.py`.

  Changed by the owner on 2026-12-17. Request a model is a flag on each image, as Hidden from members is: a checkbox,
  ticked where every image selected is requested and part-ticked where some are, that asks for a model of each when
  ticked and takes the request back when unticked (the index entry's `requested` key dropped), in one save; it is held
  back while an image selected has a locked model. Test: `web-tests/test_setup_images_saga.py`. What follows is the
  requirement before it, kept for the record.

  Changed by the owner on 2026-12-16. The bar at the list's foot is gone; the detail pane, which shows the selection,
  acts on it: its tag field adds a tag to every image selected, a chip's × or a tag on some's + takes it off or gives
  it to the rest, Hidden from members (ticked where every image selected is hidden, part-ticked where some are) hides
  them or shows them again (`req/shell/data/hidden`), and Request a model asks for a model of each, held back while one
  has a locked model; the selection stays once a write is done. Esc lets the selection go. Test:
  `web-tests/test_setup_images_saga.py`. What follows is the requirement before it,
  kept for the record.

  Changed by the owner on 2026-12-15, a third time. Add a tag… adds a tag the study holds as the kind it holds it as,
  its Hidden tag box showing that kind and not changing it, and refuses nothing for its kind
  (`req/shell/data/hidden-tags`). Approved by the owner on 2026-12-15: a filter that takes a selected image out of the
  list takes it out of the selection, so the bar counts, the detail pane shows and the bar acts on the same images; and
  Take a tag off… is off while no selected image holds a tag of its own. Fixed on 2026-12-15 after verification: with
  no card to range from, Shift-click adds that card and ranges from it next, and a range keeps what a folder's checkbox
  or Select all selected; a Hide that fails keeps the selection and says why in the line under the bar. What follows is
  the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15, after the build was verified. Add a tag… is refused, saying so, where a selected
  image holds the tag as the other kind (`req/shell/data/hidden-tags`). A tag dialog stays open until its save is done;
  a save that fails says so in the dialog, in an error line, and keeps what was typed.

  Changed by the owner on 2026-12-15. The selection is of Images & Models' cards (`req/setup/images-models`). A plain
  click selects that card alone; Ctrl/Cmd-click and the card's checkbox add it to the selection or take it out;
  Shift-click, on a card or its checkbox, selects from the last one clicked through this one, across folders, over
  what is listed. A folder's checkbox selects its listed images (ticked for all, a dash for some), and the list's
  select-all what the filter lists. On the keyboard, ↑/↓ move, Shift+↑/↓ extend, Space toggles, Ctrl/Cmd+A selects
  all listed and Esc none. The selection survives scrolling and the rail. **The bar**, docked at the
  list's foot and there only while something is selected: a button clearing the selection, "N selected", Add a
  tag…, Take a tag off…, Request a model (off, saying why, with an image whose model is locked selected, as before)
  and Hide. Add a tag… writes the tag, or a hidden tag (`req/shell/data/hidden-tags`), on each selected image, and
  Take a tag off… takes one off each, in one save of the index file (`req/shell/study/one-file`). There is a Tag…
  again: the owner's call of 2026-12-15 reverses that of 2026-12-09. Approved by the owner on 2026-12-15:
  the bar's and the dialogs' words. Test: `web-tests/test_setup_images_saga.py`. What follows is the requirement
  before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The selection is of rows of Images &
  Models (`req/setup/images-models`): each row has its checkbox, and the bar of a selection keeps **Hide** and the
  request. Approved by the owner on 2026-12-09: the request
  reads **Request a model**; with no Analysis folder to keep a marker file in, a request is a flag on the image's
  entry in the study index, written by the study owner's page in one write for the selection, and the Needs GT
  markers of before are no longer read; there is no **Tag…**.

  Changed by the owner on 2026-12-07: the batch run moves to the study's own page (`req/shell/batch`). The bar of a
  selection keeps **Hide** and **Request GT**; Run analysis, Replace models, Mark official and the list of a run's
  results are gone, and Study Setup writes no run record and no mark. **Tentative**: Request GT is off for an image
  whose model is locked, saying so, as it was for one with a GT mark. What follows is the requirement before it, kept
  for the record. Test: `web-tests/test_setup_images_saga.py`.

  Changed by the owner on 2026-11-29 (`req/shell/extractions/layout`): the run's record is
  `Runs/<stem>__<sha8>.<algorithm>__<code version>.json` in the Analysis folder, the Runs folder made by the first one
  written, and the model it writes where the image has none is `<stem>__<sha8>.json` beside `Runs`. An image whose
  subfolder of before holds `model.json`, or a `run_<algorithm>__<code version>.json` of the same run, counts as having
  its model, or that run, as it did. Mark official marks the record's id, as before.

  Changed by the owner on 2026-11-29 (phase E of [the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes), and the owner's call of
  that day on batch runs): Run analysis also writes the run's document as the image's model (`req/shell/extractions/model`)
  where the image has none, and leaves a model that is there alone, its row saying "· its model kept". **Replace models**, a
  checkbox in the bar beside Run analysis and off until the owner ticks it, writes the run's over the model there, keeping
  Drive's old revision; an image whose run file is there already is not run again, its model written from that file where it
  has none or Replace models is ticked ("already had one · its model written from it"). The run's own
  `run_<algorithm>__<code version>.json` stays the record of the run, and what Mark official marks. A model the run writes
  names no one, as its run file does. Tentative: the checkbox, its words "Replace models" and its place in the bar (Study
  Setup offered no option of a run before, so it follows the bar's own controls), and the two row endings above. Test:
  `web-tests/test_setup_images_saga.py`, `web-tests/test_truth_folders.py`.

  Set by the owner on 2026-11-26, after the walk of 2026-11-25, reversing the Batch run box of 2026-11-22 (`dev/requirements/study-stages-spec.md`,
  WP5), which chose an action and then its images: "we should have the option to select images, and then allow the user batch operations".
  Each image of the folder on show has a checkbox, and Select all above them ticks or unticks them all and says how many are selected.
  A selection shows a bar of what can be done to it. **Run analysis** presses the study's first step on each selected image in turn, as
  the main app's user does, with the study's default algorithm (`req/shell/processing/algorithms`): no algorithm is chosen here. It writes the
  document that makes (the model and the log that made it, with the version of the site and of the study's code, and no person's name) to
  the image's subfolder of the Analysis folder as `run_<algorithm>__<code version>.json`. An image whose subfolder already holds that file
  is skipped, so a stopped run goes on from where it was; a run that has run, or skipped, an image has reached it. The study's code
  version is the first eight characters of its hash, or `unknown` where Python did not tell it. A token that has run out holds the run
  until the user signs back in (`req/shell/account/sign-in-again`), and it goes on; any other failure stops it naming the image.
  While it runs the tree, the cells and the selection wait. As each image is run its result is listed under the bar, the study's
  measures (`req/setup/results`) read from the document the run made and from no file; an image skipped says it already had one. Once
  a run has reached images the bar says to mark them official to see them in Results, and **Mark official** marks each official, in one
  write; it then reads Official ✓ · Undo, and Undo takes those marks off, in one write. In Review and Public a run is exploratory and
  counts only once marked (`req/setup/marks`). **Hide** takes the selected images out of what the study shows: each is tagged `hidden`, and
  `hidden` is added to the tags that hide (`req/shell/data/hidden`) where it is not one, so the owner brings an image back by taking the tag
  off it. **Request GT** marks each selected image that has no ground truth and no request as needing it (`req/shell/data/preview-images`),
  a file each, and says how many. Hide and Request GT show while the stage lets the study's data change. Decided by the owner, 2026-11-23:
  the parameters of a run are the study's own at the time (a threshold in its panel); they are kept in the file but do not tell one run
  from another, which the algorithm and the code version do. The bar offers no Delete: the owner dropped it on
  2026-11-26, the sign-in's permission letting the page change only files it made; Hide takes images out of the study,
  and Drive itself deletes them. Test:
  `web-tests/test_setup_images_saga.py`.
  </details>

- `req/setup/data` Study Setup holds everything Data Management did: folders, Drive access, previews, tags and descriptions, hide rules as actions on a tag, requests for a model; the areas are marked on the study page.
  <details>

  Changed by the owner on 2026-12-15, after the build was verified. There is no grouping tag
  (`req/shell/load/study-images`): the hide rules alone are actions on a tag. What follows is the requirement before it,
  kept for the record.

  Changed by the owner on 2026-12-15. The hide rules and the grouping tag are no longer controls of the list, Group
  Load by and Hide images tagged, but actions on a tag, in the tags panel of Images & Models
  (`req/setup/tags-panel`). The folders and the files accepted are on Folders & sources, Drive access on People &
  sharing, and the z-distance on Image view defaults, sections of the settings page (`req/setup/settings-page`). What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Built so far: Images & Models holds a folder's images, their tags and descriptions, Group Load by, Hide images tagged, the previews and the requests, with no Set up Analysis Files and no Analysis Files box; the folders and the files accepted are on Sources, and the z-distance on Image View Defaults. What Data Management held is spread
  over the new tabs: the folders to add and to take out, and the files accepted, on Sources (`req/setup/sources`); a
  folder's images, their tags and descriptions, Group Load by, Hide images tagged, the previews and the requests on
  Images & Models (`req/setup/images-models`); Drive access on Permissions (`req/setup/permissions`); the z-distance
  on Image View Defaults (`req/setup/settings/view-defaults`). The set-up of Analysis Files is gone
  (`req/shell/ground-truth/setup`).

  Set by the owner on 2026-11-22 (`dev/requirements/study-stages-spec.md`, WP5), and placed on 2026-11-24 in Study Setup's own
  layout (`req/setup/aspects`): the data requirements of `req/shell` (those tagged `data/...`) are those of Study Setup's Images and
  Ground Truth aspects, and each reads as it does there, a folder's images filling the grid beside the tree, and an image's areas
  marked on the study page since 2026-12-08 (`req/shell/data/annotations`), where Open image… leads (`req/setup/image`). Set up Analysis Files makes the one folder they are kept in
  (`req/shell/ground-truth/setup`). The study's own drawers, item view and steps do not show on Study Setup. Test:
  `web-tests/test_data_mode_page.py`, `web-tests/test_study_index_page.py`.
  </details>

- `req/setup/folder-walk` Images & Models lists the study's folders in parallel and reads their previews files, at most six of those listings and downloads at once, starting with every folder the study index names, and asks every folder's access in one request.
  <details>

  Set by the owner on 2026-12-15. The listed folders and every folder an image of the index is in are asked for together as the
  study comes in; a subfolder the index does not name is asked for as soon as its parent's listing names it. The folders are
  then read in the same order as before, so the cap on the folders listed (200) and what a walk cut short by it means for the
  index (`req/shell/data/index`) stay as they were: a walk is cut when folders are still waiting to be listed at the cap. A
  cellSens image's folder (`req/shell/image/cellsens`) is not listed where the index holds the image with its .ets and the
  .vsi is unchanged since. Each folder's access (Writable, View only) is asked for every folder in one batch request. A study
  of up to six folders the index names takes one round of listings, whatever its depth. The previews files share the six
  (the owner's choice of 2026-12-15 for the study's opening fan-out): those the settings file names with their SHA-256 are
  asked for once the listings of the folders the index names are, ahead of the subfolders found on the way; those found by
  a listing after the walk. Test: `web-tests/test_data_mode_page.py` with `web-tests/data_walk_driver.mjs` and
  `web-tests/setup_previews_cap_driver.mjs`, which counts what is in flight as the page sends it.
  </details>

- `req/setup/github-facts` Study Setup reads the study's fact that lives only in the public repo (its model format) from GitHub, once per study in a visit, shown as a call in the status bar.
  <details>

  Changed by the owner on 2026-12-15. The fact is shown in the Folders & sources section of the settings page
  (`req/setup/sources`); the one request, once per study in a visit, is unchanged, and nothing is read on opening
  Study Setup. Approved by the owner on 2026-12-15 (it moves when the read is made, not what is read, nor how often):
  the section reads once per study in a visit, when it first comes into view on the settings page or is the one asked
  for, by its rail entry or its address; until then its place keeps its room and shows the page's waiting control
  (`req/setup/loading`). What follows is the requirement before it, kept for the record.

  Approved by the owner on 2026-12-08 (missingbulb/RaunTruth#1370) as a network call, on two conditions: a GitHub fake
  in `web-tests/fakes/` like Drive's, and the call shown in the status bar with GitHub's logo turning, as Drive's
  calls are (`req/shell/status-bar/calls`; the indicator as drawn approved on 2026-12-09). The site
  publishes a study's `study.json`, its page code and its algorithm's modules, but not its model schema
  (`req/shell/site/published-files`), so that is read from the repo itself: the model format (the
  schema's title and the version of the study's model) from `studies/<id>/model.schema.json`, on the repo's default
  branch, with no sign-in and no token, sending nothing but the request. The scorer's own words on how it scores are
  the site's published `scoring` (`web/algorithm_metrics.json`), which holds them evaluated; the scorer itself is a plain
  link to its file on GitHub and is never fetched (the orchestrator's decision of 2026-12-09, keeping within the owner's
  approval). Approved by the owner on 2026-12-09: one request, to `raw.githubusercontent.com`, the first time the Sources sub-tab is
  chosen for a study in a visit (the Algorithm sub-tab shows nothing of it, so it asks for nothing), and not again in that visit; nothing is read on opening Study Setup, and the study's
  own page never reads GitHub. The fact shows as a row of plain text, as the section's other rows do (`req/setup/sources`). Where GitHub does not answer, the
  fact's place says so and everything else on the
  sub-tab stands. Test: `web-tests/test_github_facts_page.py` with `web-tests/github_facts_driver.mjs`, for the read, its fake
  (`web-tests/fakes/github_repo.mjs`) and its call in the status bar; `web-tests/test_setup_study_saga.py`, for the
  fact's place; `web-tests/test_setup_algorithm_page.py`, for the Algorithm
  sub-tab asking GitHub for nothing.
  </details>

- `req/setup/guess` Guess values from images fills the view defaults a study has not set from what its images say.
  <details>

  Set by the owner on 2026-12-30: the pixel sizes the images gave, which are shown and not kept, are headed "Found in
  the images just now:", so that they are not taken for a setting. Test: `web-tests/test_setup_settings_page.py`.

  Set by the owner on 2026-12-29 (missingbulb/RaunTruth#1850). Pressed, the button reads the first 64 KB of each
  TIFF of the study's folders, in one request each: ImageJ writes its header and labels there, before the pixels. No
  image is read whole, nothing is read until it is pressed, and nothing read is kept beyond the page's visit but the
  settings it fills, written in one save. It never changes a value the study has: a channel is added for each that
  most images hold, in the colour, and by the name, most of them give it, and the z-distance is the one the stacks
  state most; where none states one it is left as it is, an empty field hinting the 1 the 3D view takes (changed by the
  owner on 2026-12-31: a guess no image made read as one found in them). A
  series name ImageJ keeps, which does not say which channel is which, offers the words the images share as the
  channels' names, for the person to pick. The **Pixel size** row then draws the share of images of the commonest
  pixel size as a bar, its figure beside it; its hover help counts the images of each size, and a link beside
  it, saying how many differ, selects those in Images & Models, the status line saying why (owner, 2026-12-30). An
  image that cannot be read is counted in a line under the settings, the
  others being used. Test: `web-tests/test_setup_settings_page.py`, `web-tests/test_data_mode_page.py`.
  </details>

- `req/setup/image` An image on Study Setup links to the study page at the image's own address, which opens it.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Open ↗ on an image's row of Images &
  Models (`req/setup/images-models`) opens the study page in a new page at the image's own address, `/app/<study>#<sha>`
  (`req/shell/image/address`), which stays in the address; `#image=<its id in the store>` is gone, and no id of the
  store is in any address. The row opened in place offers a copyable link to the image, and one to the image with its
  model (`#<sha>+model`). Each is copied by a click, the status line saying "Link copied." (approved by the owner, 2026-12-09).
  A refused copy says "Could not copy the link." (tentative). Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): each is a link-shaped control showing its address; an image the index does not hold yet has no Open ↗ and no links until the
  index is written, which the page does as it lists the folder.

  Set by the owner on 2026-11-24 and 2026-11-25, and changed on 2026-12-08 (missingbulb/RaunTruth#1320, step 2): the image dialog is
  gone, its areas marked on the study page (`req/shell/data/annotations`). Choosing an image chooses it: in the grid, its cell is
  outlined and the grid stays; in the tree, the grid steps aside, as no folder is chosen. Its name, tags, description and Analysis
  Files show beside the grid, with Open image…, a link that opens the study page in a new page with the image open; choosing reads
  nothing of the image itself. Test:
  `web-tests/test_setup_images_saga.py`, `web-tests/test_image_address_page.py`.
  </details>

- `req/setup/images-models` Images & Models is three panes: the study's tags, its images as Open Image's cards under their folders, and what is selected; chips filter by model state, and a button shows the images as members see them (`req/setup/images-models/as-members`).
  <details>

  Changed by the owner on 2026-12-30. The image count is plain text, with no underline and no hover help; while the
  Study index is well nothing is said of it, and its failure stays a visible line. The list's checkboxes, a card's,
  a folder's and Select all, are 18 px. Test: `web-tests/test_setup_images_saga.py`.

  Changed by the owner on 2026-12-30. A folder's `⋯` menu holds Update previews and Show in Drive, with no tagging of
  the folder (`req/shell/data/tags`). A filter or chip that matches no image leaves no folder heading: the list reads
  "No images match." Test: `web-tests/test_setup_images_page.py`.

  Changed by the owner on 2026-12-18 (missingbulb/RaunTruth#1644): As members see it is a button opening the study's
  Open Image dialog over Setup (`req/setup/images-models/as-members`), no longer a switch redrawing the list, and By
  folder is the list's only way. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-16. The detail pane shows the image's tags as the study page's tag field does: its
  chips inside one field, a folder's dashed and a hidden tag marked off the page, and a tag typed into the field and
  Enter or Add adds it, with no Hidden tag box (`req/shell/data/hidden-tags`). The image's picture shows whole in its
  box, whatever its shape. Test: `web-tests/test_setup_images_saga.py`. What follows is the requirement before it, kept
  for the record.

  Changed by the owner on 2026-12-15, after the build was verified. As members see it lists the images as Open Image
  does, flat and sorted by name, with no grouping. Fixed on 2026-12-15 after verification: switching to As members see
  it clears the selection, nothing is selected there, and the detail pane shows its empty line. A folder's heading
  shows while nothing filters the list, or while it holds folders, even with no image of its own, so Tag every image in
  this folder… is there for a folder of folders. A save of a tag that fails says so in an error line, keeping what was
  typed. The detail pane clears its Hidden tag box once a tag is added, and shows its Tags on all and On some headings
  only over tags. The selection's bar keeps to one row at 1400 px in the widest font the tests' machines draw. What
  follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15. Images & Models is a view of its own (`req/setup/aspects`) in three panes:
  the study's tags (`req/setup/tags-panel`), at the left; its images, in the middle; and what is selected, at the right.
  **Cards**: the images are Open Image's cards (`req/shell/image-cards`), plus a checkbox, the model's last edit and
  the study's count beside the model's icon, and two modest grey icons at the right edge, Open (the study page at the
  image's address, `req/setup/image`) and Show in Drive (the store's own page for the file, a link, no request). The
  model drawn over the thumbnail, the repeated-name ⚠ and its banner stay
  (`req/setup/images-models/repeated-names`). The chips All · Locked · Unlocked · No model, with their counts, stay over
  the list: they are where the counts of images with a model and with a locked one live. **Folder headings** stay at
  the list's top as it scrolls; each has a checkbox (all, some or none of its listed images, `req/setup/batch`), its
  tags, and a `⋯` menu: Tag every image in this folder… (the folder's tag, `req/shell/data/tags`, in place of the
  field in the heading), Update previews and Show in Drive. "View only" or "No permission" shows only where the
  folder is not writable, and "Writable" never; Update previews shows as a button in the heading only while the
  folder's previews or model summary are out of date. **The detail pane** replaces the row opened in place: with one
  image selected, its larger picture, folder, size, the model's facts, its tags (its own with ×, a folder's dashed
  and named "from folder X" in words), its hidden tags, Add a tag, its description, Open, Show in Drive, the two
  links to copy and Lock on the study page ↗; with several, the tags on all of them (× takes one off all) and those
  on some (+ gives it to the rest), and Add a tag to them all; with none, one dim line.
  What the pane says of a save, or why a tag was refused, stands right under the tag field, in view where
  the person typed (missingbulb/RaunTruth#1818). **As members see it**, a
  switch beside By folder, the default, draws the list as Open Image draws it for a member: hide rules applied,
  grouped by the grouping tag, no hidden tag, no checkbox. **The rail's folders** scroll the list to the folder.
  **Removed**: the Study images heading, Group Load by and Hide images tagged as controls (`req/setup/tags-panel`),
  and the Study index line while all is well, its sentence now the hover help on the image count; an index not
  written, or not made by this page, stays a visible line. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): the rail's folders no longer filter the
  list, so a selection survives choosing one; the phone layout folds the tags pane above the list and the detail
  pane under it. Approved by the owner on 2026-12-15: the new words and hover help. Test:
  `web-tests/test_setup_images_saga.py`. What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Set on the combined mock-up, 2026-12-09.
  **Rows**: one row per image and its model, holding the image's thumbnail with the model drawn over it, the model's
  lock state, when the model was last edited, the study's count (its first result
  measure) and Open ↗ (`req/setup/image`). An image with no model shows its thumbnail alone and no count. **A row
  opened**: clicking a row opens it in place, under itself, one at a time, opening another closing the first: the
  image's facts (its folder, tags and description) beside the model's (its state, what it started from, the areas
  reviewed, its history), with "Lock on the study page ↗" (approved by the owner; an image with no model offers none), a link to the image's address, and, for an image with a model, one to its address with
  its model: Lock and Unlock stay on the study page only, and Setup shows the lock state and links there. On a narrow
  window the model's facts go under the image's, and, on a phone, a row takes two lines: the thumbnail and the name, cut short, above, and Open ↗ with the row's facts under, nothing clipped. **Chips**: above the rows, All · Locked · Unlocked · No model, each
  with its count, one chosen at a time, All at first; a chip shows the rows of that state. **The rail**: the study's
  image folders nest under Images & Models, each with a thin bar showing how many of its images have a locked model;
  choosing a folder lists its images, choosing Images & Models itself lists every folder's. **The list's settings**:
  Group Load by and Hide images tagged (`req/shell/load/study-images`, `req/shell/data/hidden`) sit with the list, as
  settings of it. The selection's actions are `req/setup/batch`'s. The files the page keeps beside the images are
  never rows (`req/shell/data/hidden-files`), and an image whose name repeats is marked
  (`req/setup/images-models/repeated-names`). What the rows show is read as the page's reads are
  (`req/setup/loading`), and no model's file is read to list them: a folder's listing gives its images and which
  have a model; the thumbnail comes from the folder's previews; the lock from the settings file; when the model was last
  edited from the listing's date of its file; the model's drawing, count and facts from the folder's model summary
  (`req/shell/extractions/summary`), one read per folder, sent with the others once the settings file is in
  (`req/shell/study/reads`). A row whose model is newer than its summary entry, or has none, shows what is known and
  nothing else: its thumbnail with no drawing, its lock and its last edit, and "—" for the count, with no mark and no
  line about it; opened, its model's facts show "—" the same way. **A row opened comes into view**, with what it opens, when it is opened below the fold, by a click. **Nothing in the list moves once it is shown**: the settings file gives the Study images section, its hide rule included, before the rows are listed, so the section is drawn from it whether or not the index is written, and the list's head waits for it; a study hiding no tag keeps no blank room for tags, and offline the section is not drawn, the study's settings being unknown. Updating the folder's previews brings it up to date. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): Unlocked counts the images with a model that
  is not locked; the thumbnail of an image with no preview is the store's own small picture or none;  an image's tags and description are edited in the row opened, as the Tags box did; Update
  previews is a button at the head of a folder's rows, while the stage lets the study's data change. Test:
  `web-tests/test_setup_images_saga.py`, which checks the Lock link, the row opened coming into view, and the list
  standing still.
  </details>

- `req/setup/images-models/as-members` Images & Models' As members see it opens, over Study Setup, the study page's own Open Image dialog, listing what a member is shown, with no Open button.
  <details>

  Accepted by the owner on 2026-12-30: a person may look for a window named after the members' view, and what opens is
  the members' own dialog under its own title, Open Image.

  Asked by the owner in the review of missingbulb/RaunTruth#1643 and built on 2026-12-18 (missingbulb/RaunTruth#1644), in place
  of the switch that redrew the list (`req/setup/images-models`). **As members see it** is one button over the list,
  with By folder gone from beside it. It opens the dialog the study page opens from Load (`req/shell/drive/dialog`,
  `req/shell/load/study-images`), the same markup and the same code: the study index read afresh, the images its
  hiding hides left out (`req/shell/data/hidden`), no hidden tag on a card or a chip (`req/shell/data/hidden-tags`),
  flat by name, the chips, each card's thumbnail from its folder's previews, its model's icon, Wanted, its size and
  when this person last opened it on the study page. **Nothing opens**: the Open button is not shown, and a
  double-click or Enter on a card does nothing and reads nothing of the image. Cancel closes it; the selection in the
  list stays as it was. The page behind the dialog is out of focus, so it does not read as Open Image itself (owner,
  2026-12-30). The dialog keeps its title, Open Image. **Tentative**: a model saved from this device but not
  found in the store shows no icon here, as Setup keeps no record of the saves the study page made. Approved by the
  owner on 2026-12-18: the button's hover help, "Open Image as the study's members see it: the images it hides left
  out, no hidden tag, nothing to open." Test:
  `web-tests/test_setup_images_saga.py`.
  </details>
- `req/setup/images-models/model-column` An image's card in Images & Models says its model's state: the cube where it has one, locked or not; Wanted where one was requested and none is saved; 100% where it is final, else how much of the study's tasks are done.
  <details>

  Set by the owner on 2026-12-16. The card's side column, beside the last edit and the count, shows **100%** where
  the study calls the model final (`req/shell/ground-truth/final`), with Final in its hover help, else the tasks done on
  it out of all the study's tasks, as a whole percentage (set by the owner on 2026-12-30, missingbulb/RaunTruth#1879,
  in place of a mean of each task's share), where the study's module gives it by its optional `progress(model)`, from 0
  to 1; a study giving none shows neither. A study whose logic runs in the sandbox is asked there for this, for whether
  the model is final and for its drawing, and none of its code runs in Study Setup's page (`req/shell/study/sandbox`).
  Tentative: a study not yet moved to the sandbox still gives the mean, until it is moved. An image whose model was requested (`req/setup/batch`) and has none saved reads **Wanted**, as
  the members' Open Image shows it (`req/shell/extractions/marks-shown`). The cube's hover help names who saved the
  model last, as its history says, after whether it is locked; the time is the card's last edit. All of it comes from
  the folder's model summary (`req/shell/extractions/summary`), whose entries now hold `final`, `progress` and
  `saved_by`; an entry written before them is read again once. Tests:
  `web-tests/test_setup_images_saga.py`,
  `web-tests/test_setup_images_page.py`.
  </details>
- `req/setup/images-models/name-filter` A field over the images lists those whose name holds what is typed.
  <details>

  Asked by the owner on 2026-12-29, to pick images by name and tag them. What is typed is a part of the name, in either
  case, spaces around it left out, `*` standing for anything; the list follows each letter. It is a filter as the chips
  are, never a selection of its own: with a chip on, an image is listed when both let it through; the chips count the
  images the name lets through; a folder left with none loses its heading, unless it holds folders; an image taken out
  of the list leaves the selection, and Select all, a folder's checkbox, a Shift-click and a click on a tag take the
  images listed (`req/setup/batch`, `req/setup/tags-panel`). The tags' own counts stay the study's. Esc in the field,
  or the × it shows while something is typed, clears it, and another study starts with it empty. Nothing typed is kept, sent or logged. Test:
  `web-tests/test_setup_images_saga.py`. Approved by the owner on 2026-12-29: the (?)
  beside the field, "Part of a name. * stands for anything, as in treated*20x."
  </details>

- `req/setup/images-models/repeated-names` While a data folder holds two or more images of one name, Images & Models shows a banner above the rows and a ⚠ on each such row and on the folder in the rail.
  <details>

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Option A, chosen by the owner on
  2026-12-09: the visible side of the rule that the page refuses to save a model for an image whose name repeats in
  its folder (`req/shell/extractions/unique-names`). Until the names are unique, both show. **A banner above the
  rows**, one per affected folder: "<folder>: 2 images share the name r_4. Rename them in Drive so each can have its
  own model.", with "Open the folder in Drive ↗", a link to that folder in Drive in a new page; the count is the
  number of images sharing that name, and a folder with several repeated names has a banner for each. **A ⚠ mark** on
  each repeated row and on the folder in the rail, with the tooltip "Another image in this folder has this name.
  Rename one in Drive so each can have its own model.", shown in the page's own help box (`req/shell/help`). Both go
  as soon as a listing of the folder finds the names unique. Test: `web-tests/test_setup_images_saga.py`.
  </details>

- `req/setup/literature` Study Setup lists the papers in the study's Literature folder against the repo's summaries of them, and says a line only where something is amiss.
  <details>

  Changed by the owner on 2026-12-15. Literature is a section of the settings page, in the Initialize group
  (`req/setup/settings-page`): a plain card of rows, with no box inside it. The hint and the "N papers, N with a
  summary." line are gone; a line shows only where something is amiss: no Literature folder, an empty folder, the
  site listing no summary for the study, or a failed read. What it reads is unchanged; the rail's Literature aspect
  is gone. Approved by the owner on 2026-12-15 (it moves when the read is made, not what is read, nor how often):
  the section reads once per study in a visit, when it first comes into view on the settings page or is the one asked
  for, by its rail entry or its address; until then its place keeps its room and shows the page's waiting control
  (`req/setup/loading`). What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-11-25: the folder named Literature in the study's root holds the papers the repo's summaries came from, and a
  simple list of its files, with which have a summary and which summaries have no paper, is enough. The rail's Literature aspect, when it is
  chosen and never before, lists that folder once (one listing of the store a visit, set by the owner on 2026-12-10, `req/shell/drive/storage`; the folder itself is found in the
  listing of the root the page has already read) and shows its files by name, each a link that opens the file in the store in a new page.
  The site publishes, in `literature.json` beside the page, each study's article summaries (`studies/<id>/docs/literature/*.md`): the
  file, its first heading, and the paper it says it was read from. A file there is an article summary when its name carries a year, as the
  intake's slugs do (`song-2022-concussion.md`), or when it names a PDF; the folder's notes and indexes are not. A summary names its paper
  as the first file name ending `.pdf` it writes in backticks, a leading `Literature/` left off. Pairing, in this order: a paper is the one a
  summary names when their names are equal, letter case and surrounding space aside; else a paper and a summary pair when their file names
  are equal once the extension is dropped and everything but letters and digits is, lower-cased. A paper paired says "summary", with the
  summary's heading; one unpaired says "no summary in the repo". The summaries no paper pairs with are listed after, under "Summaries with no
  paper here". A root with no Literature folder says so and lists nothing of the store; a study with no summaries published says so. The
  listing goes through the page's calls (`req/setup/loading`): the place is emptied and marked loading, and the store's logo turns. Test:
  `web-tests/test_setup_study_saga.py`, `web-tests/test_published_site.py`.
  </details>

- `req/setup/loading` What Study Setup reads from the store is shown where it will land: the place is emptied of the choice before, shows that it is loading, and a late answer for an earlier choice paints nothing.
  <details>

  Changed by the owner on 2026-12-15. On the one settings page (`req/setup/settings-page`) a section not yet read
  shows this control in its place; choosing a folder in the rail scrolls Images & Models to it and empties nothing. What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-11-24. Choosing a folder empties the grid and the folder's sums at once and shows a progress bar there,
  "Loading <folder>'s images from Google Drive…", until its images are drawn; the same holds for the folders tree while the study's
  folders are read and for an image's Analysis Files. Each goes through the page's network calls (`req/shell/status-bar/calls`),
  which gives the place to the latest call for it: an answer that arrives for a choice since replaced is dropped, and the page
  records that it was. The sharing check and the results keep their own lines saying they are
  being read (the images newer than their GT, which kept one too, are gone, changed by the owner on 2026-12-07, `req/setup/promote`), and are named in the status bar while they are. It adds no call and moves none. Changed by the owner on 2026-11-29: this
  is the page's one waiting control, on Study Setup and the study's own page alike, for whatever is being checked before the page can
  say it, a permission included: it stands in the place and says what is being done, and the answer replaces it; a default is never
  shown first and corrected after. A sign-in run out is not waited for here: the page asks for it once, over the whole page
  (`req/shell/account/sign-in-again`). Test: `web-tests/test_setup_study_saga.py` and `web-tests/test_setup_page.py`
  with `web-tests/setup_driver.mjs`.
  </details>

- `req/setup/marks` Retired: Study Setup has no Analysis Files box; an image's one model shows on its row of Images & Models.
  <details>

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The Analysis Files box is gone: an
  image has one model, shown on its row of Images & Models with its lock (`req/setup/images-models`), and the page
  lists no other file of an image.

  Changed by the owner on 2026-12-07: the GT and official marks merge into the owner's lock on an image's model, made on
  the study's own page (`req/shell/extractions/lock`), and the old `gt` and `official` keys are ignored. The box keeps
  the list of the image's Analysis Files, each labelled Model, Yours, or by the algorithm version that made it or "by
  hand", with the time it was last saved, and the locked one carries the lock icon; the GT and Official buttons are
  gone. A folder's cells show the lock where the image's model is locked, in place of Ground truth and Official. The
  owner will rethink how an image and its model are split here. What follows is the requirement before it, kept for
  the record. Test: `web-tests/test_setup_study_saga.py`.

  Set by the owner on 2026-11-22 (`dev/requirements/study-stages-spec.md`, WP5). Choosing an image on Study Setup lists its extractions,
  each labelled by the algorithm version that made it or "by hand", with the time it was last saved, and each with GT and Official
  buttons, pressed where it holds that mark; pressing one marks, pressing a pressed one takes the mark off. The study file
  keeps `marks: {<image's SHA-256>: {gt: {file, by}, official: {file, by}}}`: the file's Drive id, and its author's email
  (null for a batch's). A later save by the author replaces the file's content, so the mark follows it: the main app shows
  the new model as GT at once and the dataset SHA changes. Marking another extraction GT replaces the first; GT and official
  are separate marks and may name one file or two. Each write reads the study file afresh and merges. A folder's cells say
  Ground truth and Official for the images that have them. Decided by the owner, 2026-11-23: the list names no one, only a marked
  extraction's author, since an extraction's author is read from its file on marking. Test:
  `web-tests/test_setup_study_saga.py`.
  </details>

- `req/setup/open-reads` Study Setup's open reads the study root's listing, settings file and index file once, shared by everything the open does, and writes the index and settings files only when what it would write differs.
  <details>

  Set by the owner on 2026-12-15. The page's mount, the sharing check made on opening and the index's own check after the
  folders are listed share the one read of the root the mount makes; the sharing check reads afresh only when pressed (Check
  again), after a Fix and after a stage change. The index built from the listings is compared with the one read, and the save,
  with its fresh read and merge before the write (`req/shell/drive/storage`), happens only when they differ. A save writes the
  index file only when the index or the tags changed, and the settings file only when its own document did; the answer a save
  built is what the page reads next, with no listing of the root after it. A returning manager's open of a study whose index
  is up to date asks Drive nothing twice and writes nothing. On a device where the signed-in account opened the study
  before and its file ids are kept (`req/shell/study/remembered-reads`), the open asks these reads ahead, the open's own
  reads then taking their answers: the root's listing beside the check whether the account may open the study, and once
  it may, the account's roles in the root. Where the device also keeps the account as the study's manager, the root's
  sharing goes in the first round too, and the data folders' first listings and the rest of the sharing check in the
  second, ahead of the roles' answer; for any other account, none of those is asked before the roles say it manages
  the study. Test: `web-tests/test_setup_page.py` with `web-tests/setup_open_driver.mjs`;
  `web-tests/test_page_loads_page.py` for the rounds; `web-tests/test_study_remembered_reads_page.py` for the accounts.
  </details>

- `req/setup/page` Study Setup is the site page `app/setup`, opened by Manage this study,
  beside the study switcher, by those Drive lets write the study's root, online only.
  <details>

  Changed by the owner on 2026-12-30. The study's own page offers Study Setup by a button beside the study switcher,
  Manage this study, shown only to someone Drive lets write the study's root, in place of the avatar's menu's Study
  Setup…; it opens in a new page as before, bearing the same small icon. Offline it is dimmed and does nothing, saying
  it needs the internet. Leave Study Setup… stays in Study Setup's own avatar menu. Study Setup's top bar holds no Add
  my Study button: adding a study is the switcher's last item, on both pages (`req/shell/study/request-form`). Test:
  `web-tests/test_setup_page.py`, `web-tests/test_data_mode_page.py`, `web-tests/test_study_request_page.py`.

  Set by the owner on 2026-12-15: opened with no study in its address (`app/setup` alone), Study Setup opens the study
  switcher's list and nothing more. No study comes in, the Image Viewer's included, nothing is said of the account, and Drive is
  asked nothing of a study's folder; a study chosen there comes in at its own address. Changed by the owner on 2026-12-15: the title button then reads "Select Study", and the list
  holds only studies with a settings file to manage, as it holds only those the account may see: a study with no root (the
  Image Viewer among them) is left out, while the study's own page still lists it; signed out it holds none and says "Sign in to see your studies"; a search that finds nothing says "No study matches."

  Corrected by the owner on 2026-11-29: Study Setup says nothing of the account before Drive has answered. While Drive is asked, its
  note is the page's waiting control (`req/setup/loading`), "Checking with Google Drive whether this account may write this study's
  folder…"; with the sign-in run out, which Google renews only in a click, the page asks for that click
  (`req/shell/account/sign-in-again`) and Drive is asked once it is given; the folders never show on roles kept from before. The avatar's item opens Study Setup by its link alone, a
  click being allowed one window, which replaces the walk of 2026-11-25's opening of an empty page while the sign-in was renewed.

  Set by the owner on 2026-11-22. The avatar's menu of the study's own page holds Study Setup…, for someone Drive
  lets write the study's root; it opens `/app/setup?study=<id>` in a new page (a new tab), the item carrying the small
  "opens in a new page" icon at its right edge (set by the owner on 2026-11-24), renewing a token run out in its click as Drive's
  reads do. The study's own page holds none of Data Management's elements (no `#data-*`, folder view, Tags or
  Selected Folder box). On Study Setup the same menu item reads Leave Study Setup… and goes back to the study. The
  page has a layout of its own (`req/setup/aspects`), loaded with `setup.js`, which loads none of the study page's code; its study is the one `?study=`
  names, its switcher lists the studies' setups. Someone Drive does not let write the root is told so in place of the
  folders; opened offline, it says it needs the internet and makes no Drive call, and shows the folders once the
  network is back. The page and what only it loads are left out of the list kept for working offline; no study may
  be named `setup`. Set by the owner on 2026-12-08 (#1320): its status bar has the status line, the calls in flight, an
  online icon that opens nothing, Report a problem (`req/shell/report/bug`) and the version; it has no resources meters,
  Resources and Offline, Manage storage, Settings or Prepare for Offline, which stay the study page's. Test:
  `web-tests/test_setup_page.py`, `web-tests/test_published_site.py`.
  </details>

- `req/setup/people` Retired: the People tab is the People & sharing section of Study Setup's settings page (`req/setup/permissions`).
  <details>

  Changed by the owner on 2026-12-15. Permissions is the People & sharing section (`req/setup/permissions`).

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Replaced by the Permissions sub-tab
  (`req/setup/permissions`).

  Set by the owner on 2026-11-22 (`dev/requirements/study-stages-spec.md`, WP5; reading a study's sharing is
  approved). The three shares: reading the root (sees), writing the Analysis folder (hands in work), writing the root
  (manages); a person who holds none is not listed. Set by the owner on 2026-11-26: under the people a line says who may hand in work, and
  "Nobody but you can hand in work." where no named person other than the one signed in may write that folder. Anyone with the link is said once, beside the people. The
  links are the Drive sharing forms, `https://drive.google.com/drive/folders/<id>?usp=sharing`, for the root and the
  extractions folder. Test: `web-tests/test_setup_sharing_page.py`, `web-tests/test_setup_sharing_rules.py`.
  </details>

- `req/setup/permissions` Study Setup's People & sharing section shows a row for each folder and file shared, above a table of people against Sees, Submits models and Manages.
  <details>

  Changed by the owner on 2026-12-30: each item is a row, OK or with its Fix (`req/setup/sharing-check`), in place of the
  cards. The rows say who opens the root by link and link to each folder's sharing, so the line and the links that stood
  under the table are gone. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-18 (missingbulb/RaunTruth#1422). The middle level is named **Submits models**, in
  the table's head and wherever the page says it, in place of Hands in models. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15. The sub-tab is the People & sharing section of the settings page, in the
  Initialize group (`req/setup/settings-page`); what it shows and reads is unchanged. What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). It replaces the People tab
  (`req/setup/people`). The three levels are Drive's sharing alone (`req/shell/data/roles`): **Sees**, reading the
  root; **Hands in models**, writing the data folders; **Manages**, writing the root. Above, each correction the
  sharing check finds (`req/setup/sharing-check`) is a card of one line: the item, what to change, and its Fix or its
  link; a card unfolds to the picture of Drive's own dialog. Below, a table with a row per person and the three levels
  as columns, a mark where the person holds the level; a person who holds none is not listed; anyone with the link is
  said once, beside the table. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): someone who may write some of the data folders and not all holds Hands
  in models in part, the mark saying how many of the folders, a folder whose sharing could not be read being one they
  are not known to write; the links to Drive's sharing forms are one for the root
  and one per data folder. Test: `web-tests/test_setup_sharing_page.py`, `web-tests/test_setup_sharing_rules.py`.
  </details>

- `req/setup/promote` Study Setup promotes the study to the next stage and moves it back, and promoting to Review freezes locking and data.
  <details>

  Changed by the owner on 2026-12-17: every stage change, promoting to Review included, asks in one dialog of three parts: a line
  saying what the move means (at most 15 words), then Gained and Lost, a short list each of what the owner ("You"), members or
  everyone can do or see after the move and could not before, or could before and no longer can. A list with nothing in it shows no
  heading. The texts are the owner's, one per move between neighbouring stages, in `web/shell/stages.js`; every action the stage
  table opens or closes by a move stands in its lists. Promoting to Review's own freeze dialog and its Freeze button are gone, the
  freeze told by its Lost list. This replaces the dialog's two sentences of 2026-11-25 below.

  Changed by the owner on 2026-12-09: the strip carries less. Each stage is a block in its own colour holding its name alone,
  centred; the current one is taller, in larger type and outlined in white, the others dimmed. Hovering a stage, anywhere on its
  block, shows what it is and what moves the study on (the stage table's two lines) as its help; no word such as "current" or
  "done" stands on a block and no line runs under the strip. Promote to <stage>… and Move back to <stage>… are the items of a
  menu under a cogwheel button left of the strip, each asking first as below, the keyboard back on the cogwheel once it is done.
  This replaces the actions on their stages and the line under the stages, set on 2026-11-24 and 2026-11-25. A stage's help
  opens below its block, lined up with it, covering nothing of the strip (`req/shell/help`).

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`): marking is locking, so promoting to Review closes
  locking and the study's data, and its dialog says so ("Promoting to Review freezes the study: locking closes, and so
  does the study's data."). From Review on the owner's lock button is gone from the study's own page. Approved by the owner on 2026-12-08: the
  check for images whose Analysis Files are newer than their GT is gone with the GT mark, both its button, Find images
  with newer Analysis Files, and its list in the freeze dialog, since a locked model can't be updated; the batch run no
  longer stays open in Review (`req/shell/batch`). What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-11-25, after the walk: every stage change asks first. Promote to a stage and Move back to one each open a
  dialog of the freeze dialog's shape, naming the stage, what it is and what the change opens and closes of the page's actions, read from
  the stage table (`web/shell/stages.js`), with the change's own button and Cancel, which writes nothing; promoting to Review keeps its own
  dialog. The two actions look like buttons on their stages, not links, and each reads with "…" as one that asks.

  Corrected after the walk of 2026-11-25: the line under the stages says what the stage is and, after it, what moves the study on to the
  next one, as the stage popup does.

  Set by the owner on 2026-11-22 (`dev/requirements/study-stages-spec.md`, WP6). Set by the owner on 2026-11-24: the stage is a
  progression of the five stages across the top of Study Setup, each in its own colour (Setup red, Develop yellow, Analyze green, Review
  blue, Public all four), the current one selected, those before it marked done, and what the current one means under it. Promoting is
  the next stage's own action, "Promote to <stage>…" on it, and moving back the one
  before's, "Move back to <stage>…"; the other stages do nothing. Only the owner (whoever may write the root) reaches it, and
  nothing is measured to suggest either. Each writes the stage into the study file, keeping its other keys, and the page takes it at once: what the
  stage closes shows (`req/shell/study/stage`) and the sharing is checked again for it (`req/setup/sharing-check`). Before Review a button in the Ground Truth aspect, Find images with newer Analysis Files, lists each
  image whose GT mark names an extraction that another, unmarked, extraction of the image is newer than, for the owner to look at and mark first;
  the listing (one extractions listing per GT-marked image) runs on that press and never on opening Study Setup, on a mark or on a stage change
  (set by the owner on 2026-11-22).
  Promoting to Review runs it once more first and asks, in a dialog that says marking and data close, what people save afterwards is kept but not counted, and lists
  those images; Freeze writes Review and Cancel writes nothing. From Review on the GT and official buttons are gone from an image's
  extractions and every control that changes the study's data is gone (folders, set-up of extractions, previews, tags, descriptions, areas, hide rules, the
  grouping tag, Needs GT, and the study index is no longer written), while the stage, the sharing and the batch run stay. Moving back reopens them. The main app's Save of a
  session begun before the freeze still writes the person's extraction, and says it was saved "after the freeze, not counted". Test:
  `web-tests/test_setup_study_saga.py`.
  </details>

- `req/setup/results` Study Setup's Results box lists one row per image with a locked model, with totals and a CSV, reading nothing until Show results is pressed.
  <details>

  Set by the owner on 2026-12-30: Show results' help reads "Reads each image's locked model, only when you press it.
  To run the algorithm on many images at once, use Batch run… on the study page, in the menu under your picture."
  Test: `web-tests/test_setup_page.py`.

  Changed by the owner on 2026-12-15. Results is a section of the settings page, in the Finalize & Analyze group,
  Algorithm after it (`req/setup/settings-page`). A measure's column is titled by the measure's own title from
  `study.json`; the settings file's `measures` labels are not read (`req/shell/study/settings`). The hint line is
  hover help on Show results. Approved by the owner on 2026-12-15: that hover help's words. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Results' layout is still open; on 2026-12-18 the owner chose to decide it once a study reaches that phase (missingbulb/RaunTruth#1668). It is
  as it was, only placed under the new rail (`req/setup/aspects`) as the fourth tab. Each locked model is read from
  its file beside its image, by the id the lock names. The label of each measure is the settings file's
  (`req/shell/study/settings`); what a measure counts stays `study.json`'s.

  Changed by the owner on 2026-12-07 (`req/shell/extractions/lock`): Results read each image's locked model in place of
  its official extraction, and its line says "Reads each image's locked model, only when you press Show results." An
  image with no locked model has no row. The line saying how many images the page ran and did not mark official, with
  its link back to the images, is gone with the batch run on Study Setup, and so is taking the table down when a mark
  is written on the page, since Study Setup writes none. **Tentative**: with none locked the box says "No image has a
  locked model."

  Corrected after the walk of 2026-11-25: the Algorithm column reads the key of the run as the studies record it. A table read before a mark
  was made or taken off on the page is taken down when the mark is written, with no read of its own, and Show results reads again.

  Set by the owner on 2026-11-22 (`dev/requirements/study-stages-spec.md`, WP8; reading each image's official extraction on that press alone is
  approved). Nothing is read on opening Study Setup, on a mark or on a stage change. Pressing Show results reads the study file's marks and
  then each official mark's extraction, and lists one row per image with an official mark, by image name: the image, the algorithm and the
  first eight of its code version where a batch run made the extraction, "by hand" where a person's did, and the study's measures, the
  columns its `study.json` names under `results.measures` (`{title, path}` for a number in the extraction's document, `{title, count}` for
  the lengths of the lists at those paths added), the totals last (the images and each measure summed). An image with no official mark has no
  row. Download CSV saves the same rows and totals from the page as a file, asking the network for nothing. Decided by the owner, 2026-11-23: the measures
  a study declares count what each extraction's document holds and are not the study's final numbers; the box shows in
  every stage. Test:
  `web-tests/test_setup_study_saga.py`.
  </details>

- `req/setup/settings` Study Setup's About section sets the study's name and description, and its Article section, last on the page, the article's link; all three kept in the settings file.
  <details>

  Changed by the owner on 2026-12-15. The Study sub-tab is two sections of the settings page
  (`req/setup/settings-page`): **About**, first in the Initialize group, with the name and the description, and
  **Article**, alone in the Submitted & Published group, last on the page, with the article's link. The fields, their
  refusals and their writes are unchanged. What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Built for the Study, Image View Defaults, Models and Permissions
  sub-tabs; Algorithm and Sources are still to build. Each sub-tab (`req/setup/aspects`) is
  one long column of rows, a label and its control or value, with no badge on a row. **Study**: the study's name, its
  description and its article's link (`req/shell/study/settings`, `req/shell/study/article`), each a field with its
  value as the settings file holds it. A change is written to the settings file when the field is left or Enter is
  pressed, in one write that keeps every other key, and said on the status line once saved
  (`req/shell/status-bar/saved`); changes made one straight after another, on any of the sub-tabs, are written one after
  another, so that none undoes another; the page takes it at once, the header's title and the switcher's row following. A
  name left empty is refused, saying why, and the value before stays; an article that is not a link is refused the
  same way. A description or an article emptied is written as empty and stays none when the study comes in again, the
  `study.json`'s standing in only where the file says nothing. While the stage closes the study's data (`req/setup/promote`) the fields show their values and cannot be
  changed. The refusals read "A study needs a name." and "An article is a link, starting https://."
  (approved by the owner on 2026-12-09, who minds text that is always on show, not a line that explains an error).
  Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): the rows' labels are Name, Description and
  Article. Test: `web-tests/test_setup_study_saga.py`.
  </details>

- `req/setup/settings/looks` Every colour and line width a study draws over the image is the study's to set on Study Setup: declared in its `study.json` with its default, overridden in the settings file, and drawn with by the study page.
  <details>

  Changed by the owner on 2026-12-30. A width's box is labelled Width, and a width refused says why under it, in red.

  Changed by the owner on 2026-12-20 (`req/shell/study/defaults`). A look's `part` is no longer declared: it is the part
  whose picture draws the look as its own, which the build publishes in the `study.json` the site serves; a picture
  drawing another part's look around its own (the model's outlines around an edit, say) marks that drawing
  `data-context`, and every look is drawn as its own in exactly one part's picture. A look a picture draws, its own or
  around its own, is drawn there again in a colour or width as it is chosen, and once it is written, whichever part's
  section it was changed in. Test: `web-tests/test_study_looks_figures.py`, `web-tests/test_setup_study_saga.py`.

  Set by the owner on 2026-12-18 (missingbulb/RaunTruth#1563): a study's look is customization, the study owner's to
  change without a code change or a release, never a tagger's personalization. **Declared**: `study.json`'s `looks`
  lists each mark the study draws over the image, its `key`, its `part` (`view`, the model shown over the image;
  `view2d`, the model drawn flat beside the image; `edit`, the tools that change a model; `cards`, the tagging cards), its
  `label`, and its default `colour`, `width` or both; a colour that differs by theme is `{dark, light}`. **Kept**: the
  settings file's `looks`, `{key: {colour?, width?}}`, holds only what the owner changed, written in one write that
  keeps every other key (`req/shell/study/settings`); a key the study no longer declares is kept and read by nothing.
  **Set**: one row per declared mark, its label, a colour picker for a colour and a number for a width, and a reset
  back to the default shown while the mark is changed; `view` rows in a Model view section, `view2d` rows in a 2D view
  section, `edit` rows in a Model edit section, `cards` rows in Tagging settings (`req/setup/settings/tagging`), and
  the shell's own looks, every study's areas of interest, damaged areas and the area being drawn (part `areas`), in an
  Areas section, all in the Tag & Optimize group (`req/setup/settings-page`); a study's keys never repeat the shell's.
  **Pictured**: a study gives each part a picture file, `web/looks/<part>.svg`, one `<svg>` holding a nested `<svg>`
  per picture, each drawn as the real page draws it with `var(--look-<key>)` and `var(--look-<key>-w)`; every look of
  the part is drawn in one of them. Each picture stands beside the rows of the looks it draws first, a picture with
  none of its own not shown, and is drawn again in a colour or width as it is being chosen, before it is written; the
  Areas section's picture is the shell's. The pictures are Study Setup's alone, not kept for working offline
  (`req/setup/page`). A study's `web/looks/ring.svg` is its item ringed, the ring's element of
  class `ring` drawn in `var(--gt-ring)`, Tagging settings' preview (`req/setup/settings/tagging`); a summary's charts are not looks, until a study needs them to be (the owner, 2026-12-18); a
  section with no rows for the study is not shown. A width takes 0.25 to 8. Nothing can be changed in a stage that
  freezes the study's data. **Drawn**: the study page takes them the next time the study comes in, each mark's colour
  and width as the CSS properties `--look-<key>` and `--look-<key>-w`, and as the study's `shell.look(key)` for what it
  draws on a canvas; an override shows in both themes. The item being judged, its area's frame and the tagging cards'
  outline of it are drawn in the Ring colour (`req/setup/settings/tagging`), never a look of their own. A marking a
  person used to set for themselves in a study's own menu (nor's Finalists and Rejected colour and width) is a look,
  and the menu no longer offers it; what a browser kept of it is read by nothing. Dark rims, halos and plates under a
  mark, which keep it readable over any colour, and the page's own controls are not looks. **Tentative**: the rows
  carry no hover help; the labels and the sections' names wait for the owner's review. Test:
  `web-tests/test_setup_study_saga.py`, `web-tests/test_study_looks_page.py`, `web-tests/test_study_looks_figures.py`.
  A picture holding more than a picture may (`req/shell/study/sandbox/drawings/svg`) is not shown. Test:
  `web-tests/test_look_pictures_js.py`.
  </details>

- `req/setup/settings/models` Retired: the Models sub-tab is Tagging settings (`req/setup/settings/tagging`); its counts are Images & Models' chips.
  <details>

  Changed by the owner on 2026-12-15. The Models sub-tab is Tagging settings (`req/setup/settings/tagging`); its two
  counts are Images & Models' chips (`req/setup/images-models`), and the measure's label is dropped
  (`req/setup/results`). What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Rows as drawn on the mock-up, less the
  models folder, which the storage of the same day took away (`req/shell/extractions/layout`): **images with a model,
  and locked**, two counts over the study's images, from the folders' model summaries (`req/shell/extractions/summary`), which list no folder and read no model and so count a model only once Update previews has read it, and the settings file's locks, read
  when Models is chosen, or a study comes in with it on show, and "—" until then and for a study whose images are not
  indexed; **areas
  per image**, how many areas the ground truth's walk cuts an image into (`req/shell/ground-truth/areas`); **ring
  colour**, the colour of the ring around a ground-truth item; **measure label**, the label of each result measure,
  one row per measure the study's `study.json` counts (`req/setup/results`), named by the measure's key where the
  code gives it no title. The three settings are the settings
  file's (`req/shell/study/settings`), written as the Study sub-tab's are (`req/setup/settings`); the study page takes
  them the next time the study comes in. Tiles per image takes the counts the shell's Tiles menu offers; a label left
  empty is refused. **Tentative**: the two counts are rows labelled Images with a model, its value "n of m", and Locked, its value
  the number; no row names where models live, which Sources says. Test: `web-tests/test_setup_study_saga.py`.
  </details>

- `req/setup/settings/tagging` Tagging settings holds the areas per image, the ring colour and who marks an image's areas, each with hover help, and a preview showing the first two.
  <details>

  Changed by the owner on 2026-12-17 (approved by the owner on 2026-12-17). The section also holds a checkbox, "Taggers mark
  damaged areas and areas of interest", with its `(?)`: "Ticked, anyone who may save to the study's data folders adds and
  removes an image's damaged areas and area of interest. Unticked, only those who manage the study do." It is the settings
  file's `areas_by` (`req/shell/study/settings`): ticked writes `taggers`, unticked `owner`, in one write that keeps every other
  key, the status line then saying "Saved who marks the areas to the study."; where the file says none it shows unticked and
  nothing is written. It cannot be changed in a stage that freezes the study's data. Test:
  `web-tests/test_setup_study_saga.py`.

  Set by the owner on 2026-12-18 (missingbulb/RaunTruth#1563): the preview draws the study's own picture of an item
  ringed, its `web/looks/ring.svg` (`req/setup/settings/looks`), filling the preview, its ring in the colour chosen and
  its other marks in the study's looks; the grid lies over it and the area holding the ring's middle is the one framed.
  A study with no such picture keeps the ring alone in the first area. Test: `web-tests/test_setup_study_saga.py`.

  Approved by the owner on 2026-12-15, after the verification: where neither the settings file nor the study's code
  sets them, Tiles per image shows the whole field and Ring colour the page's own ring colour, what a tagger gets, and
  the preview draws them; nothing is written until the owner changes one.

  Set by the owner on 2026-12-15, in place of the Models sub-tab (`req/setup/settings/models`): the section, in the
  Tag & Optimize group of the settings page (`req/setup/settings-page`), holds what shapes the study's tagging, the
  actions that bring an image to fully tagged and ready to lock. **Tiles per image**, how many areas the ground
  truth's walk cuts an image into (`req/shell/ground-truth/areas`), taking the counts the shell's Areas menu offers,
  and **Ring colour**, the ring around the item being judged, are the settings file's (`req/shell/study/settings`),
  written as About's are (`req/setup/settings`); the study page takes them the next time the study comes in. Each
  label has a `(?)` saying what it sets. A **preview** beside them draws the grid of that many areas, one framed, and
  a ring in that colour, and follows either setting as it changes; it is drawn by the page and reads nothing. The
  counts Images with a model and Locked are gone from the settings: they are the chips of Images & Models
  (`req/setup/images-models`). **Label of <measure>** is gone: Results titles a measure by its own title
  (`req/setup/results`); a `measures` key a settings file still holds is kept as it is and read by nothing.
  **Tentative**: the preview is a plain drawing, not one of the study's images. Approved by the owner on 2026-12-15:
  the section's name and the two hover helps' words. Test: `web-tests/test_setup_study_saga.py`.
  </details>

- `req/setup/settings/view-defaults` Study Setup's Image view defaults section holds the study page's channel control, each channel named in it, setting how each first shows, and the z-distance.
  <details>

  Changed by the owner on 2026-12-30. A channel's name is typed in its control, in the name's own place, and its
  description alone in the field under it. Unnamed, the field offers what the channel is called without a name, its
  colour; emptied, the study names it nothing. A description, as it is typed, puts the (?) by the name.
  Enter saves the field in every browser, Safari's included, which gives Enter to the names the field offers.

  Changed by the owner on 2026-12-29 (missingbulb/RaunTruth#1850). Each channel has a block of its own: its control,
  then its name and description, which the control shows as they are typed. A line under the title says that these
  are only defaults, which everyone can change for themselves, so that the study's owner need not weigh them.
  The line's words were approved by the owner on 2026-12-29.

  Changed by the owner on 2026-12-18 (missingbulb/RaunTruth#1422). Depth colouring is built: each channel's row has
  the 3D view's Colour by depth tick and, ticked, its palette picker in the colour picker's place, the same code
  (`web/shell/depth_pickers.js`), on every channel whether or not the study's images are stacks. A tick or a
  palette chosen writes the channel's `depth`, the palette's key, or `null` unticked, as a moved point is written; the
  study page's 3D view then starts that channel coloured by depth in that palette. The note below that it is not built
  yet no longer holds. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15. The sub-tab is the Image view defaults section of the settings page, in the
  Initialize group (`req/setup/settings-page`); what it holds is unchanged. What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Not built yet: depth colouring, which the control draws only where a viewer adds it to its
  rows. It replaces Channels. The control is the
  study page's own (`req/shell/channels/rows`), the same code: one row per channel the study names, with its checkbox
  for whether it shows at first, its name, its slider's black and white points, its colour picker, and depth colouring
  where the study page offers it; so there are no separate View, Black point or White point rows, and the brightest
  projection stays a matter of the code, in `study.json`. The control is as narrow as on the study page, not the width
  of the column. What is set there is what an image first shows with on the study page: it is written to the settings
  file's `channels` (`req/shell/study/settings`), in one write a moment after the last change, and said on the status
  line; a point moved and put back where it was writes nothing. Under it, the **z-distance**, the µm between a stack's slices (`req/setup/z-step`). Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): with no
  image open the control has no pixels to show, so it shows the rows alone; a channel's name and description are
  edited in fields under the control, the control itself having none; a study that hides its channel rows
  (`view.hide`) shows the z-distance alone. Test: `web-tests/test_setup_study_saga.py`,
  `web-tests/test_image_box_page.py`.
  </details>

- `req/setup/settings-page` Study Setup's settings are one scrolling page of sections grouped by the stage they belong to, each group in its stage's colour; the rail lists them, follows the scroll, and each section has an address.
  <details>

  **Tentative** (after the verification of 2026-12-15): The rail leaves a chosen section's mark once the page moves from where it came to rest, a dragged scrollbar included.
  Fixed on 2026-12-15 after verification: at the page's very top the rail marks its first section, About, however many
  sections' tops sit above the reading line. Test: `web-tests/test_setup_study_saga.py`.

  Set by the owner on 2026-12-15, in place of the sub-tabs (`req/setup/aspects`), as Google Calendar's settings are
  laid out. Groups, in the stages' order, and their sections: **Initialize**: About (Name, Description), People &
  sharing (`req/setup/permissions`, `req/setup/sharing-check`), Folders & sources (`req/setup/sources`), Image view
  defaults (`req/setup/settings/view-defaults`), Literature (`req/setup/literature`). **Tag & Optimize**: Tagging
  settings (`req/setup/settings/tagging`), Model view and Model edit (`req/setup/settings/looks`). **Finalize & Analyze**:
  Results (`req/setup/results`), Summary (`req/setup/settings/looks`), Algorithm (`req/setup/algorithm`). **Submitted & Published**: Article (`req/setup/settings`). The owner chose no group of its
  own for the study's name and description, which are Initialize's About. A group carries its stage's colour (the
  stages' own, `req/setup/promote`) as a dot beside its name, in the rail and on the page, and a line down the left of
  its sections; the group is named in words, so colour is never the only sign. A section is a card on the page's
  background, nothing boxed inside it. **The rail**, under Images & Models and its folders (`req/setup/aspects`),
  lists the groups and their sections; clicking one scrolls its section to the top of the page (at once where the
  page's motion is off), moves the keyboard to its heading and puts its address in the address bar without a new
  history entry. As the page scrolls, the rail marks the section the reader is in, one at a time: the last whose top
  has passed a line 30% down the page, and the last section at the page's end. **Addresses**: `#about`, `#people`,
  `#sources`, `#image-view`, `#literature`, `#tagging`, `#results`, `#algorithm`, `#article`, and `#images` for Images
  & Models; the page opened at one shows it; an address it does not know opens Images & Models. **What a section
  reads**: People & sharing reads as the page opens, as before; Results only on Show results; About, Image view
  defaults, Tagging settings and Article from the settings file the open already read. Approved by the owner on
  2026-12-15 (it moves when a read is made, not what is read, nor how often): each of Folders & sources, Literature
  and Algorithm reads once per study in a visit, when its section first comes into view or is the one asked
  for, by its rail entry or its address; a place not yet read keeps its room and shows the page's waiting control
  (`req/setup/loading`). The page opens on Images & Models, so opening Study Setup makes none of those reads.
  From Submitted on, the fields that change the study's data are disabled where they stand (`req/setup/promote`). On
  a window narrower than 700px the rail is one row across the top. Approved by the owner on 2026-12-15: the
  sections' names, Submitted & Published as a group's name, and every other new word on the page. Test:
  `web-tests/test_setup_study_saga.py`.
  </details>

- `req/setup/sharing-check` Study Setup checks the study's Drive sharing against what its stage needs and lists each correction; Fix shows the item's sharing before and after, and changes it only once the owner confirms.
  <details>

  Changed by the owner on 2026-12-30: "it should be in the top level "People & sharing" box, and a ok label/fix button
  next to each folder." The box lists every item it checks, the root, each data folder, the settings file and the index
  file, a row each: its name, linking to its sharing in Drive; who may open it (Restricted, or Anyone with the link can
  view or edit); and at its end OK, or one Fix, or where the page cannot make the change the link to make it in Drive.
  What is to change stands under the row and unfolds to why. A row with two corrections offers the first, the other
  after it is made. The dialog speaks of its one item alone, naming no other.

  Approved by the owner on 2026-12-30 ("Add the Drive call"): where the link may edit an item, the one press takes that
  link off and shares the item by link again to view, one more call to Drive, made only there; the dialog says the link
  goes from Editor to Viewer. Where Drive refuses the second, the first stands and the row offers to share it by link.

  Changed by the owner on 2026-12-30. A Fix opens a dialog of the one item it changes, in place of the line that asked in
  the list, in the words and pictures of Drive's own sharing dialog, read in the order it needs
  reading (owner, 2026-12-30): first the change itself, in its own colour, Anyone with the link losing or getting access;
  then the sharing **After** it, whole, the general access and each person with their role; last and small, the general access **Before**. Its title and its button name the change.
  Taking the link off the root may take it off the items inside it too, so the one press then reads
  the sharing of each item the link opened, the data folders and the index file as the settings file before, and shares
  by link to view each that lost it (approved as network calls by the owner, 2026-12-30: one read an item, one change
  an item that lost its link). One refused leaves the rest, and shows as its own correction. An item the link did not
  open is not shared. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). With models beside their images
  (`req/shell/extractions/layout`) the items checked are the root, each data folder, the settings file and the index
  file; the Analysis folder and the Previews folder are no longer checked. What a stage needs: the settings file, the
  index file and each data folder readable by link in every stage, as before; while people annotate (Setup, Develop,
  Analyze) at least one person other than by link may write each data folder, the level that hands in work
  (`req/shell/data/roles`). Giving taggers write access to the data folders is approved by the owner (2026-12-09), who
  accepts that it lets them edit or delete images. The corrections show as one-line cards on Permissions
  (`req/setup/permissions`).

  Set by the owner on 2026-11-22 (`dev/requirements/study-stages-spec.md`, WP5; changing one item's sharing, only on that
  correction's Fix press, is approved, 2026-11-21). It checks again on opening, on each promotion or move back, and on a Check
  again button. What a stage needs: before Review (Setup, Develop, Analyze) the root is shared with named people only,
  never by link; from Review on it is shared by link; in every stage `Data`, `Previews`, the extractions folder and the
  study file are readable by link; while people annotate (Setup, Develop, Analyze) at least one person may write the
  extractions folder. A study whose file names none of the five stages is in the one its `study.json` names (`req/shell/study/stage`).
  Each correction names the item, what to change, a link to that item's sharing dialog and a picture of Drive's own
  dialog; one the site can make has a **Fix** button, which asks to confirm what will change, makes that one change
  and checks again; Cancel writes nothing. Nothing else changes sharing: not opening the page, not a promotion, not
  Check again. Where Drive refuses the change (403), that correction drops its Fix, keeps its link and picture, and
  says to change it there. A correction for an item whose sharing this account may not read has no Fix,
  only the link; the owner of the extractions folder counts as someone who may write it; an `anyone`-with-the-link edit
  permission on an item is wrong sharing, not a writer: it has its own correction, whose Fix (after its confirmation, like any other)
  takes off that one permission, and a link that only reads is then offered by its own correction (owner, 2026-11-23). Set by the owner on
  2026-11-26, after the walk of 2026-11-25: taking the link off the root takes it off the study file too, where the file had none of its own, so
  the root's confirmation says the study file will then be shared by link itself, and the one Confirm makes both changes; where the
  second is refused the first stands, and the study file's own correction shows. Set by the owner's second walk, 2026-11-26: Check again says on the status line that the check ran and how many things it found to change, and leaves a Show how the person opened open. Test: `web-tests/test_setup_sharing_page.py` (the fake
  Drive's permissions seeded per case, each rule, Fix, Cancel, Drive refusing), `web-tests/test_setup_sharing_rules.py`
  (the rules per stage).
  </details>

- `req/setup/sources` Study Setup's Folders & sources section lists where the study's things live: its Drive folders and files, its GitHub repo, its algorithm and its UI controls, with one Open ↗ per section.
  <details>

  Changed by the owner on 2026-12-15. The sub-tab is the Folders & sources section of the settings page, in the
  Initialize group (`req/setup/settings-page`); what it lists is unchanged. Approved by the owner on 2026-12-15 (it moves when the read is made, not what is read, nor how often):
  the section reads once per study in a visit, when it first comes into view on the settings page or is the one asked
  for, by its rail entry or its address; until then its place keeps its room and shows the page's waiting control
  (`req/setup/loading`). What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). Images & Models lists the folders again after one is added or taken out here. Approved by the owner as drawn on
  2026-12-09, with one change: Open ↗ appears once per section, not on every row. **Google Drive**: the root, the data
  folders, the Literature folder, the settings file, the index file, and the files accepted (`study.json`'s
  `files.accept`), as rows of plain names, with one Open ↗, to the root folder in Drive. **GitHub**: the study's
  folder in the repo, its `study.json`, its algorithm, its model format and its scorer (`req/setup/github-facts`), and
  its UI controls (its page code), as rows of plain names, with one Open ↗, to the study's folder on GitHub. The
  folders the study's images come from are added and taken out here (`req/shell/data/folders`), in the Google Drive
  section, while the stage lets the study's data change. Approved by the owner on 2026-12-18 (missingbulb/RaunTruth#1422): the sections' heads read Google Drive and
  GitHub; each row is a name and, where it has one, a value (the files accepted, the model format's title); adding a
  folder keeps the controls it had (the folders of the Data folder not listed, each with Add to study, a listed one
  with Remove from study, except the study's top Data folder, which has none, and a pasted link). Set by the owner on
  2026-12-31, Remove from study asks first, naming the folder and how many images leave the study with it: those no
  other listed folder holds; the number is left out while the folders are still being listed.
  **Tentative, for the owner to approve as network calls**: when the sub-tab is
  first chosen, the names of the root, the data folders and the Literature folder are asked of Drive in one batched
  request, whatever their number, and a name is asked for once in a visit; the Data folder is listed, for its folders to
  add, only for someone the stage and Drive let add one, and again after each change of the folders. Test:
  `web-tests/test_setup_study_saga.py`.
  </details>

- `req/setup/tags-panel` Images & Models lists every tag and hidden tag flat with its count; a click on a tag selects its images, and its pencil renames it, its bin takes it off every image and its eye makes it hidden.
  <details>

  Changed by the owner on 2026-12-16. The ⋯ menu and the filter are gone. A click on a tag selects the images listed
  carrying it, with Ctrl, Cmd or Shift beside the selection (`req/setup/batch`), No tags those carrying none. Beside
  each tag, while the study may be changed: a pencil, Rename…; a bin, Take off every image…; and an eye, making the tag
  hidden or a hidden tag one members see (`req/shell/data/hidden-tags`), drawn on a hidden tag always and on the others
  under the pointer. No tag hides images any more (`req/shell/data/hidden`). Test:
  `web-tests/test_setup_images_saga.py`.
  What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-15, a third time. Each string is listed once, under Tags or under Hidden tags as the
  study holds it (`req/shell/data/hidden-tags`), counting every image holding it, its own or a folder's. Renaming a tag
  onto a string the study holds gives it that string's kind. Fixed on 2026-12-15 after verification: a filter on a tag
  that no image carries and no rule names any more, taken off the selection or every image, is let go, and one on a
  tag renamed follows it, so the list never stays empty with nothing pressed to clear it. Test:
  `web-tests/test_setup_images_saga.py`. What follows is the requirement before
  it, kept for the record.

  Changed by the owner on 2026-12-15, after the build was verified. The panel lists the tags flat, one row per tag, with
  no heading over values: a colon is part of a tag's text. The menu has no Group Open Image by this tag, and no row
  carries a grouping mark. Rename… and Take off all N images… act on the tag's text whichever kind holds it, N counting
  every image holding it either way; renaming onto a tag already held merges the two, and taking a tag off every image
  takes away the hide rule naming it, in the same save. Hide these images from members adds or takes away its rule in
  what the save finds, keeping a rule another manager wrote since. What follows is the requirement before it, kept for
  the record.

  Set by the owner on 2026-12-15, in place of Group Load by and Hide images tagged. The panel at the list's left
  (`req/setup/images-models`) lists **Tags**, then **Hidden tags** (`req/shell/data/hidden-tags`) under a heading of
  their own, each with the number of images carrying it, its own or a folder's; a multi-value tag is a heading with
  its values under it; a tag a hide rule names is listed even at 0. A click filters the list to its images, a second
  click clears; several combine as Open Image's chips do (`req/shell/load/study-images`). A tag's `⋯` menu: **Show
  only these images**; **Hide these images from members**, a tick, which adds or removes the tag among the hide
  rules (`req/shell/data/hidden`); on a multi-value tag's heading, **Group Open Image by this tag**, a tick, which
  sets or clears the grouping tag (`req/shell/load/study-images`); **Rename…**; **Take off all N images…**, which
  asks first, naming the count. A hidden tag's menu holds Show only these images, Rename… and Take off all N images…
  alone: the study page never sees a hidden tag, so it neither hides nor groups by one, and nothing turns a hidden tag
  into a tag or back. A tag with a hide rule, and the grouping tag, carry a mark in the panel. **Rename** and **Take
  off all** are one save of the index file, the one adding a tag makes (`req/shell/study/one-file`): every image's and
  folder's record changed, and the index entries with them. Renaming a tag a hide rule or the grouping names renames
  it there too, in the same save. A name refused as a tag (`req/shell/data/tags`) is refused here, saying why.
  **Tentative**: renaming to a name already in use merges the two; taking a tag off every image leaves a hide rule
  naming it. Approved by the owner on 2026-12-15: the panel's headings, the menu's items and the marks' hover
  help. Test: `web-tests/test_setup_images_saga.py`.
  </details>

- `req/setup/z-step` Study Setup's Image View Defaults sets the µm between a stack's slices, kept in the settings file with who set it, for a stack whose file does not record it.
  <details>

  Changed by the owner on 2026-12-29 (missingbulb/RaunTruth#1850). The z-distance shows only where the study's
  images hold a stack, as their previews or Guess values from images (`req/setup/guess`) tell, or where the study
  states one.

  Changed by the owner on 2026-12-15. The field sits in the Image view defaults section of the settings page
  (`req/setup/settings/view-defaults`); what it keeps and refuses is unchanged. What follows is the requirement before it, kept for the record.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370).
  The field sits on Study Settings' Image View Defaults sub-tab, under the channel control, as the z-distance (`req/setup/settings/view-defaults`); what
  it keeps and refuses is unchanged.

  Set by the owner on 2026-12-07, moving the z-step out of `study.json`: the z-step describes the study's images, so it is the study file's, `spacing: {um, by}`. A value not above
  0 is refused, saying why; an empty field takes it out. The 3D view, a stack's thumbnail and its preview read it where
  the file records none. Test: `web-tests/test_setup_study_saga.py`.
  </details>

## `req/checks` The repo's checks

- `req/checks/ci-sets` Every PR runs every test on Chromium before it can merge, the tests of the repo's own Claudinite checks among them, and a test that would skip there fails instead.
  <details>

  Set by the owner on 2026-11-20, in place of the fast set each PR ran and the full set only main did. Each PR runs
  the whole set on Chromium (`.github/workflows/tests.yml`), split across runners side by side, each running the tests
  of one area named for what it covers (named areas set by the owner on 2026-12-01, every study's own tests an area of
  their own on 2026-12-22; `dev/tools/test-image/groups.json`,
  read by `shard.py`; test `dev/tools/test-image/test_shard.py`). Set by the owner on 2026-12-21, in place of five
  groups evened out by hand by their time on the clock: the runners share the cores, so a test is weighed by the CPU
  seconds it and its processes spend (`cpu_cost.py`, folded into `cpu_costs.json` by `cpu_costs.py`); seven runners
  in all, each area one, then each one left to the area whose runners carry the most each; an area of more than one
  runner is named `<area> i/n` and split between them by whole files, the costliest file first to the least loaded part. Each runner starts the longest
  of its tests first on two workers per core (set by the owner on 2026-12-11). One workflow runs
  the tests (set by the owner on 2026-12-12, in place of a second Full tests workflow running the same set unsplit), on
  each push to a pull request and to main (set by the owner on 2026-12-16). Every run runs every test: the
  Claudinite checks and the runners on Chromium, no test left out for where it runs or how long it takes (set by the
  owner on 2026-12-16, in place of the render-cost tests run on a pull request only where its change reached them, and
  of a test timed against a bound run nightly alone; a test bounds the work it counts, never the time it takes, so the
  machine's load cannot fail it). A download of the repo that stands still for 20 s is given up and asked for again, the
  second time with no such limit (asked for by the owner on 2026-12-29, after a checkout stood for five minutes).
  The workflow holds the build and the tests alone; a job of any other kind joins it
  only on the owner's explicit approval (set by the owner on 2026-12-16). Each test's time and its CPU
  seconds come from a run of their own: the weekly `test-balance` task (`nor-finder`) runs
  every test in main's Chromium image and lands them (set by the owner on 2026-12-16, in place of the nightly Tests run recording them).
  Firefox and WebKit run in a workflow of their own, nightly (`req/checks/other-engines`). The `full` mark still names the tests that
  drive Node, Pyodide or a browser, or measure speed or memory, so `-m "not full"` runs where neither is installed
  (`web-tests/test_ci_split.py`); the loop a session works in is `req/checks/quick-loop`. The repo's Claudinite checks run on every PR and every push to main, in a job of
  their own (set by the owner on 2026-11-16), so a PR breaking one is red before it merges.
  </details>

- `req/checks/ci-sets/one-image` Every CI test run runs in its engine's test image, which already holds everything the tests use, with no way off the machine.
  <details>

  Set by the owner on 2026-11-20. Each engine's image (`dev/tools/test-image/`) holds the Python packages, Node, the
  page's libraries and Pyodide's packages, the studies' vendored wheels and the files the tests would
  otherwise fetch once, and that engine's browser alone, so a Chromium run pulls half what an image of all three
  weighed. The site's code is never in them: each run mounts the checkout. They are tagged by a hash of what they take in
  and the engine: the files they are built by, the Python packages, the
  libraries the page pins and what each study names for its Python and its services, never the page's code or a
  study's other settings (set by the owner on 2026-11-21). One is built only when that changes
  (`.github/workflows/test-image.yml`), its layers in the order each changes, least often first, from the layers of the
  engine's image built last wherever they still match; each week the images no run needs any more, older
  than 14 days and neither main's nor a cache tag, are deleted (set by the owner on 2026-11-21; weekly, by the
  `image-prune` task, since 2026-12-16; `dev/tools/test-image/prune.py`, test `dev/tools/test-image/test_prune.py`); each run pulls it and runs the tests in it on a network with no way off
  the machine (`dev/tools/test-image/run.sh`), so a test that downloads anything fails rather than slowing every run. Test: `dev/tools/test-image/test_inputs.py`.
  </details>

- `req/checks/ci-sets/release-gate` The site is released nightly, aimed at about 05:00 Israel time, and on demand, and only once main's newest commit that is not a release has passed the tests.
  <details>

  Set by the owner on 2026-12-12, and on 2026-12-16 to a release nightly and on demand in place of one per push to main.
  On 2026-12-20 the owner set the nightly release at about 05:00 Israel time. GitHub fires this repo's early-morning
  schedules about six hours late, so the cron is set that much earlier than the time wanted.
  The Release workflow (`.github/workflows/release.yml`) runs nightly and by hand (`gh workflow run release.yml`). It
  takes main's newest commit that does not carry the release's own trailer, since a release commit only stamps the
  version, and reads the Tests run GitHub records on that commit, waiting while it is going; a failed run, or none,
  releases nothing and fails the night. A pull request's run tests its merge, not main, and never counts. On a pass it
  asks whether anything is left to ship and wakes the release task, which runs only when woken
  (its `tasks.frequency` set to `manual` in the Claudinite settings), so no release goes out ungated; the release task still
  owns the deploy, and the live-site check follows (`req/checks/live-site`). Check: `dev/tools/test-image/tested.py`.
  Test: `dev/tools/test-image/test_tested.py`.
  </details>

- `req/checks/clean-console` A page test fails on any warning or error its case did not declare, and the outside systems the page reaches are faked once, in every test.
  <details>

  Set by the owner on 2026-11-19. Every page test's browser comes from `web-tests/harness.mjs`, which fails the run as
  it exits on a warning or error the page or the browser wrote that no case declared with `expecting()`, by a loose
  pattern; a case declaring one that never came fails too. A case's declaration stands until every open page of the
  site has ended the work the case set off (`web/base/pending.js`, which counts a save waiting to go as work), so a failure
  of that work is heard inside it; a page left working for good fails the case, naming the work.
  A page that says it is at rest while a call to an outside system is on its way, or that waited for the browser (a kept
  file, a body read, a digest) while it counted no work, fails the test at its next rest, naming the call and the page's
  lines that made it (asked for by the owner on 2026-12-23, missingbulb/RaunTruth#1781).
  A driver still running
  at its test's bound is asked to stop, and says what the page did lately before it ends. Each context it opens reaches the network through a server
  of its own on the test's machine, which answers the systems the page reaches with the fakes in `web-tests/fakes/` and
  turns away every other request leaving the machine; the run fails when a test's own route answers what a fake does.
  Test: `web-tests/test_harness.py`.
  </details>

- `req/checks/every-study` What must hold of any study is tested once, on every study by its id alone, and a study's
  own tests hold only what is its own.
  <details>

  Set by the owner on 2026-12-22: "These are all generic tests that just need to take the name of the plugin, that is
  the study, and execute it on them." Each study that runs Python is found in the tree and opened on the sample its
  `states.json` names, so a study added is held to all of it with no test of its own.
  Of its algorithm: the page lists the versions Python runs, and shows the numbers the lab wrote of these versions and
  this scorer; its Python imports only what the page installs. Each version finds something in the sample, its answer
  a model holding only what the schema names, each element named once, the same when run again, the image left as it
  was; finds nothing in the sample made black, level, saturated, half saturated or faint noise; and leaves out what
  lies in either half when that half is damaged, or marks the area in the model.
  Of a study that keeps no areas in its model, the answer is the same whatever the pixels inside a damaged area hold
  (the owner, 2026-12-22).
  Its scorer is the study's own to test: no test here says how an answer is to be scored (the owner, 2026-12-22).
  A file is ground truth once each element that awaits a verdict (the study's `awaits`) has one and the whole
  image was checked (`req/lab/gt-tasks-done`).
  Of its ground-truth actions, on that answer and on the study's own actions, kept as data in its
  `web-tests/actions.json`: the file the page saves is the model Python made; after every action it is a model of the
  schema and reads back with the work done on it; a verdict is the history's and never the file's; an action that
  changes nothing, or whose element is gone, is skipped with a reason; every action is undone and redone step by step,
  changes nothing in place, and says in words what it did and where; the history replays to the file; and the model is
  final once every element has its verdict and the image was looked over.
  Of its Processing box: each version it offers has a name, an icon and its steps as an outline, and the default's note
  shows them as a list and, in bold, the precision and recall measured on it, or none where none was.
  In Pyodide: every module imports, and the default version finds what the lab's Python finds.
  Of its page: every part it gives the shell shows once its algorithm has run, each control of its panels named and
  uncovered; an edit is undone and made again; and an edit undone and made again, the analysis started again, the
  image opened again, and another study and back each keep no more nodes or listeners, however often they are done.
  What the study's own code waits for of the browser is counted as the page's work, as the page's own is
  (`req/checks/clean-console`).
  Every button of the task on show, every kind of item in the menu over the image and every key the study declares is
  taken, twice, and taken back: only what changes the file is undone, the file and the Summary come back as they were,
  made again they are as the gesture left them, a key does what its control does, and
  in view mode none of these changes anything. And the walk, each step answered
  as its own buttons offer, ends with the ground truth final, every task done and Save saying so, as it says
  before that it is not, and undone is the run's again.
  Test: `web-tests/test_every_study_algorithm.py`,
  `web-tests/test_every_study_actions.py`, `web-tests/test_every_study_page.py`,
  `web-tests/test_study_imports.py`, `web-tests/test_study_models.py`.
  </details>

- `req/checks/fixed-chance` The page draws every random value from one source, which a page test seeds with a fixed value, so the page under test never acts by chance; the explorer's own walks still choose their seeds at random.
  <details>

  Set by the owner on 2026-12-20, after a tip card picked at random made two walks of one seed part. On the site,
  `web/base/random.js` gives the browser's own randomness; every page test's browser gets it from a fake seeded the same
  every time, and a check refuses any other source of chance in the page's code, a study's included. Tests:
  `web-tests/test_fixed_chance_page.py`, the check's own tests.
  </details>

- `req/checks/host-matrix` Every place the page loads code from the package host has a test for each way the load fails when the host cannot be reached, or the owner's word that the case is not supported.
  <details>

  Set by the owner on 2026-12-17 (missingbulb/RaunTruth#1652, from #1639): the code the page loads from jsDelivr at
  pinned versions (Pyodide and its Python packages, the HEIF and JPEG 2000 decoders) never changes behind the page, so
  its cases are reachability alone, in a small table apart from the store matrix. One table,
  `web-tests/host_matrix.json`, says for what the service worker holds (the file kept, or nothing) and each change to
  the host's reach (offline, down, blocked, slow) whether a load succeeds or fails; a copy kept past its age still
  answers while the host is offline or down. Every place in the shell's code that loads from the host does so inside
  `hostLoad("<site>", …)`, found from the code itself, and a census fails on a load from the host outside one, and
  while any cell on which the table says a load fails has neither a test that makes the change, drives that place's
  load and shows the page saying it failed, nor an `unsupported` test, nor a `// kept away: <held> x <change>: <why>`
  line above it. A study's own loads from the host are outside this table. A decoder whose load failed is loaded again
  by the next file that needs it. `dev/requirements/host-matrix.GENERATED.md` shows the table and what claims each
  cell. Test: `web-tests/test_host_cells_page.py`, `web-tests/test_host_census.py`.
  </details>

- `req/checks/hostile-study` A test study written to break out tries every way out of the sandbox, and reaches nothing
  in any engine the tests run.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879), for all that `req/shell/study/sandbox` says a study is
  never given, from its page code and from its algorithm. Undecided: whether a study in the page tests is the way to
  check it (owner, 2026-12-30: "Not sure this is the right way to check that"); until then the sandbox is tried by
  itself, outside the page.
  Tentative: what it reached is read outside the browser too, by the server and the network it tried, not only from
  what the study says, and each try is shown to have run and to get out where there is no sandbox. It also
  sends malformed messages and refused drawings of every kind (`req/shell/study/sandbox/messages`,
  `req/shell/study/sandbox/drawings`). It runs on Chromium on every pull request, and on Firefox and WebKit in their
  own run (`req/checks/other-engines`).
  Not built yet: the study and its test.
  </details>

- `req/checks/live-site` After each release, and every night, every study on the released site is opened as a visitor not signed in and run, on the real Google and CDNs.
  <details>

  Set by the owner on 2026-12-09, after a study shipped unable to open any image (#1365): it runs after the release and
  gates none. A Release run wakes the release only when the release's own precondition says something is left to ship,
  asked before waking (`req/checks/ci-sets/release-gate`); it then waits until the site serves a release holding main's
  commit, and checks nothing when none comes within 30 minutes. A run with nothing to ship checks what the site serves. Each study with a Drive root has its Drive
  dialog list its folder, opens an image drawn from it at random (set by the owner on 2026-12-31, in place of the first
  one) and runs its Run step to a result, with nothing said in the console. The image is named in the log, and a second
  attempt opens the same one, so a broken image is not cleared by drawing another. The studies are checked in an order
  drawn each run, so what Google refuses late in a run does not fall on the same study every night, and each attempt's
  whole log (the page's console, its errors, every request and its answer) is kept with the run, passed or failed, less
  any key or token (both set by the owner on 2026-12-31).
  It is read-only: a write to Google is refused, and the site's visit counting is never loaded. A study that fails is
  tried once more and fails the run only when both attempts do. An attempt that met Google refusing for load or a CDN
  failing is inconclusive, and a study whose folder a visitor not signed in cannot see is
  unchecked; neither fails the
  run. Check: `dev/tools/live-site/check_site.mjs`, which the Release workflow runs in the test image. Test:
  `dev/tools/live-site/test_released.py`, `dev/tools/live-site/test_drawn.py`,
  `.claudinite/local/packs/nor-finder/tests/test_release_ships.py`.
  </details>

- `req/checks/other-engines` Every night, once Tests passed on main's newest commit, a workflow of its own runs the full set on Firefox and WebKit; a daily task sets an agent fixing it when its last run failed.
  <details>

  Changed by the owner on 2026-12-16: the Firefox and WebKit runs left the Tests workflow, which runs on Chromium alone
  alone, so a failure on another engine no longer turns Tests red or holds up anyone's work on Chrome. The
  Non-Chromium Browser Tests workflow (`.github/workflows/other-engines.yml`) runs nightly on main, once Tests passed
  on its newest commit that is not a release (`dev/tools/test-image/tested.py`), and by hand; a night where that run
  failed runs none. Its failures open no
  issue: the daily `other-engines-fix` task (`nor-finder`) reads the workflow's last finished run
  (`python3 dev/tools/build/other_engines.py last OWNER/NAME`) and, where it failed, an agent reads the same run with
  the same command and has an Opus subagent (set by the owner on 2026-12-22) fix what failed in a
  pull request that waits for the owner; where it passed, or no run has finished, the task does nothing. Test:
  `web-tests/test_other_engines.py` (the run's verdict; the workflows themselves are reviewed, not tested). What follows is the requirement before it, kept for the record.

  Set by the owner on 2026-11-03. The nightly full run (the workflow's own schedule) runs the full
  set again on Playwright's Firefox and on its WebKit, standing for Safari; a push to main does not, and
  neither gates a release. Each engine's set is split across runners by the groups the Chromium set is (`shard.py`), so
  no engine's night waits on one runner. An engine whose browser `web/browsers.json` does not list (`req/shell/browsers/supported`) reports
  its failures as a warning on the run and the night stays green; once its browser is listed, a failure
  fails the night as any other test does. A test that needs what only Playwright's Chromium offers is marked
  `chromium_only` and left out of those runs: the page's memory, read through Chromium's DevTools, and working
  offline, whose stand-in Google Drive answers the service worker's requests, which Playwright routes in Chromium only; and a check of that kind inside another test (the listeners a
  study leaves, the page's own thread's load) is made in Chromium only. Each page test's driver launches the engine `PW_ENGINE` names, so the
  same run can be made by hand: `python3 dev/tools/build/other_engines.py firefox`. Test:
  `web-tests/test_other_engines.py`.
  </details>

- `req/checks/page-loads` Each load of the study app and of Study Setup is held to its reads of Drive and of the user's app folder in rounds, to the round after which it is usable, and to how often each of its parts is drawn; none may change unseen.
  <details>

  Asked for by the owner on 2026-12-15: page loads that are shortest, predictable and parallel, with the fewest
  updates of the page. In Chromium, on the tests' fakes, a returning signed-in user who manages the study opens: the
  study app with no study, with a study, with an image addressed, with an image and its model addressed, and with a
  study whose settings file, changed on another device, is answered after every read of Drive's; Study Setup with no
  study and with a study, after a visit that left the study's files as Study Setup keeps them. Every answer from Drive
  and from the user's app folder is held; once the page is at rest, nothing of the site's on its way and every other
  call held, what it holds is one round, let go together. Recorded per case: each round's requests (a batch's parts
  under it), the round after which the page is usable, and per part of the page the batches of changes to it before
  then (from the end of the markup's parsing), the rests at which it showed something new, and the batches after it
  until idle. Each equals what `web-tests/page_load_counts.json` holds, fewer as more; it changes only by a run asked
  to record it (`PAGE_LOADS=update`), which plays each case three times, refuses one that differs between them, and
  fails so the change is read. Test: `web-tests/test_page_loads_page.py`.
  </details>

- `req/checks/quick-loop` One command runs the short browserless tests a change reaches, in under a minute.
  <details>

  Set by the owner on 2026-12-23, in place of the loop of 2026-12-11, which ran every short test and a few long ones
  and took two minutes: a session runs what takes seconds after nearly every edit, and what takes minutes is worth no
  more than the pull request's own run, which takes five. `python3 dev/tools/test-image/quick.py` runs, of the tests
  whose file drives no browser (`test_kinds.GENERATED.txt`) and which took at most 3 s in `long_test_durations.json`,
  a test that file does not name among them, those the change reaches (`req/checks/quick-loop/reads`); a test marked
  `every_loop` is held to no time, and runs where the change reaches it. `--with PATTERN` adds every test whose name
  holds it, a browser's or a long one too. Where a changed test file holds tests the loop leaves out, it ends by
  naming them. `quick.py list` says what would run and why, and runs nothing. It does not replace the whole set,
  which runs on the pull request. A green quick loop that took over a minute ends by saying it should be optimized
  (set by the owner on 2026-12-16, in place of a CI job judging the short tests' summed seconds against a budget).
  Test: `dev/tools/test-image/test_quick.py`.
  </details>

- `req/checks/quick-loop/failed` One command reruns the tests that failed last alone, whatever each takes.
  <details>

  Set by the owner on 2026-12-22: many cases in one test are fine where they shorten the run, and a first failure
  hiding a later one costs little when the loop reaches the next one fast. `quick.py failed` runs the tests pytest
  recorded as failed in the repo's last run, long or short, and nothing else; where none failed, the quick loop.
  Test: `dev/tools/test-image/test_quick.py`.
  </details>

- `req/checks/quick-loop/reads` The quick loop picks by a map of what each test reads, kept out of the repo.
  <details>

  Set by the owner on 2026-12-23, in place of a map in the repo of what the long tests read, which every pull request
  moving a file had to carry. The daily `test-read-map` task (`nor-finder`) runs the loop's tests in main's Chromium
  image while `TEST_READS` names a folder: a test's own Python, each Python and each Node it starts write there the
  files of the repo they open, import and list (`reads.py`, `reads_recorder.mjs`), and `reads.py fold` makes the map
  of it, adding each test file's imports as its text names them and, for a file the session's build wrote, what the
  build read to write it. The run's workflow keeps it as the `test-read-map` artifact for 90 days. `read_map.py`
  takes the newest one a run on main left, asking GitHub through `gh` at most once a day on each machine, a refusal
  counting as asked (approved by the owner on 2026-12-23), and the loop says how old the map is; with no map, it says
  why and runs every test it holds. The change is what differs from where the branch left main, committed or not, and
  the files not yet tracked. A changed file reaches the tests that read it or that read a file importing it now; a
  new file, those that listed its folder, and failing those, the readers of its nearest neighbours; a changed test
  file, its own tests; any change, a test that asks git for every file; and a change to what the run itself reads, or
  to `requirements.txt`, all of them. A test the map has not met always runs. Test:
  `dev/tools/test-image/test_reads_map.py`, `dev/tools/test-image/test_read_map.py`,
  `dev/tools/test-image/test_quick.py`.
  </details>

- `req/checks/render-cost` Each study's page is held to counts of what one action redraws, the same for a model ten times larger, and none may rise unseen.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313). For each study a test plays a fixed set of actions
  (a verdict, its undo, a selection, a drag, a run of verdicts, standing idle, and what the study adds; the test study
  adds the shell's zoom and pan, which a study's own adds only where it owns them) on a model of the usual size and
  then on one ten times larger, one after the other, a drag being ten moves and a run of verdicts five or as many as a
  study's sweep needs (the owner, 2026-12-21), in the 2D view and, where the study has one, the 3D view, and counts: the
  draws of each watch, the changes to each region of the page, the canvas and 3D drawing calls and frames, the browser's
  layouts and style recalculations, and the nodes and listeners left after an edit and its undo, played twice and
  counted after a garbage collection in that scenario alone (the owner, 2026-12-17), on the usual size alone (the owner,
  2026-12-21). Every count is at most the one recorded in the study's `web-tests/render_counts.json`, but for a kind of
  count the baseline names unsteady, having seen it differ between plays of the same page, which it only records; for an
  action
  recorded as scaling, the counts are equal at both sizes, but for the Summary's text, held to each size's own record
  (its shares round differently on the larger model; the owner, 2026-12-20); idle counts nothing; an edit and its undo leave nothing
  behind.
  The page's cadences are held before it comes to rest, so that a tick is drawn before the counts start.
  The browser draws a frame only once it is at rest, every sandbox's answer in, so that layouts and style
  recalculations count the work done and never which frame an answer fell in. Test: `web-tests/test_held_frames.py`.
  A second test runs every action's `run` on models up to forty times larger, frozen, and counts the items
  it replaced. A recorded count changes only by a run asked to record it (`RENDER_COUNTS=update`,
  `MODEL_EDIT_COUNTS=update`, as the `adding-a-study` skill's page layers say), which fails so the change is read.
  Time and memory are
  measured only when asked, printed and kept nowhere (the owner, 2026-12-20, missingbulb/RaunTruth#1438: no one read the
  rows a week of changes should have added). Test:
  `web-tests/test_every_study_render_cost_page.py`,
  `web-tests/test_render_cost.py`, `web-tests/test_counts_from_rest_page.py`, `web-tests/test_model_edit_cost.py`.
  </details>

- `req/checks/shell-states` A tree of the shell's elements says what each shows in every state its paths reach; each state's expectations are computed from it, and a browser walks the paths to check it.
  <details>

  Set by the owner on 2026-11-04: a harness for developing the page and its requirements and for keeping what works
  working, which the owner does not review; its tentative and undecided cases are questions for the owner.

  Changed by the owner on 2026-12-20: the generated files are not committed. The tests that read them, and the
  explorer, write them from the tracked rules first; a one-line change to the rules no longer rewrites thousands
  of generated lines in a pull request.
  `dev/requirements/shell-states.json` lists the shell's elements as a tree, each
  under the one holding it; each study with a `studies/<id>/states.json` grafts its own elements in there, under the
  shell's elements holding them, may say where a shell element differs there (its rule), and may add roots and paths
  of its own (`req/checks/spec-layout`), with the sample image or z-stack its paths load and what stands in for what
  its page reaches off the site. The shell's paths
  open the study the file names, TestStudy; a study's own paths open it, on the shell's tree with its own elements
  alone grafted in. Each element gives only what differs from its parent: cases over the state (the
  study's stage, who is signed in, whether the store lets them save, whether they are annotating and by which route, whether this device holds a draft, whether Study Setup is open, the image open and whether it is a z-stack, the study's step done, the view, what Data Management
  has selected, whether the page is online, whether the image fits the view, whether it is larger than the view,
  whether a notice shows, and what the study says of itself in its
  `study.json` and panels: whether it opens images from the computer, has steps after Load, and has an item view,
  `req/shell/views/second`), each citing the requirement that decides it and marked tentative or undecided where the owner has
  not decided (an undecided case is shown and not checked). Its paths start from a few roots (a study's stage, who is signed in and whether they may save) and take actions one after another, each state one more action on the one before: loading an image, one
  larger than the view, a z-stack or a file from the study's Drive folder, Unload, the study's first step, the view switched, how to annotate chosen
  (from scratch, from the work kept here, from an annotation of Drive, the study opening afresh in annotation mode), a draft saved, Study Setup opened and left (the page opening afresh), another study and Back, the notice's OK, zooming in until
  the image no longer fits, Study Setup's folder, preview and Load Original, and
  the network lost and back.
  `dev/tools/build/shell_states.py` computes from it, as the tests run, the browser test's expectations,
  every element at every state; it writes no file (set by the owner on 2026-12-20). It fails on what the walk would leave unchecked: a case no state
  reaches; a case decided only where a parent hides or folds the element, which the browser reads as gone whatever
  the case says, unless the element or the case is marked unwalked with why no path shows it (what an unwalked
  element holds goes with it); an element every state shows the same, unless marked steady with why; such a mark a
  state contradicts; an action no path takes; and a value of a var no state has. Without a browser the
  generator must find none of these, every element in each study's tree must be on the shell's page or that
  study's panels (one the page makes as it runs, such as the 3D view's controls, by the nearest element holding it
  that the page does not make), every element of the shell's page and of each study's panels, but what a dialog,
  popup, menu or disclosure holds, must be in the shell's tree or that study's, and the tree must call an element a
  box or a control where the page does. In the full set one page per path takes the actions on its study, the study's stage set for it,
  against a stand-in Google and a stand-in Python answering what the study's own Python answers on loading and on
  opening the image, or the z-stack a path loads, and the study's own Python answering its calls once it takes its
  first step, signed in as an account the study is shown to, and at every state, the study's calls answered, reads each element as shown,
  disabled, held offline, folded or gone. After its last state, back online first, the longest path (the first of
  the longest) of the shell's study and of each study whose own `states.json` says `switch` (vascular, whose 3D view
  leaves with it, and the Image Viewer, of no stage; set on 2026-12-21, in place of every study) goes to another
  study and back (`req/shell/study/switch-in-place`), and the page back must be what a fresh load of that address
  shows in the same browser: the whole page read element by element and the shell's own state, leaving out what
  changes between two readings of the same page (the status bar's measures of the tab, the browser's mark on what is
  scrolled out of view, an attribute left empty, the order of a class list); every difference is listed before it fails. Test: `web-tests/test_shell_states.py`,
  `web-tests/test_shell_states_page.py`.
  </details>

- `req/checks/shell-states/per-study` A study's own paths are computed, and walked, apart from the shell's.
  <details>

  Set by the owner on 2026-12-12 (#1451), restated 2026-12-14: a change confined to one study changes files only
  under that study's folder. `dev/tools/build/shell_states.py` computes the paths and elements of each study walking
  paths of its own apart from the shell's, which hold the shell's paths alone, on TestStudy. The gaps are still
  judged over them all together. The browser test walks the studies' paths together, in shards of their own
  beside the shell's (set on 2026-12-21, in place of a case a study: one browser walks several studies' paths),
  each study's paths whole in one shard, so a run two of its paths ask for is made once.
  Test: `web-tests/test_shell_states.py`, `web-tests/test_shell_states_page.py`.
  </details>

- `req/checks/shell-states/renders` Every state the browser walks is pictured, arrows pointing at what changed there.
  <details>

  Set by the owner on 2026-11-04. With `SHELL_STATES_RENDERS` set, the browser test keeps a picture of each state
  and an `index.html` of them, path by path. Arrows point at the elements that changed since the state before,
  only the outermost of those that changed together, and on a path's first state at what shows folded or disabled;
  a dashed arrow points where an element was before it went, and a red one at an element that is not what the
  rules say. The arrows say where to look, not what to expect. The pictures are made on demand and kept nowhere;
  without `SHELL_STATES_RENDERS`, only a state where an element is not what the rules say is pictured, in the
  test's own temporary folder. With `SHELL_STATES_REVIEW` set, each state where a tentative or undecided case decides
  an element is pictured there, each of those elements framed and numbered, with `review.json` saying which and where; at the end of a path that does not go away and back, its last state's folded boxes are unfolded and pictured again, framing the tentative cases deciding inside them, for the owner to approve the
  cases a few pictures at a time (set by the owner on 2026-12-20). Test: `web-tests/test_shell_states_page.py`.
  </details>

- `req/checks/spec-layout` The shell's requirements are in one spec, and each study's in its own folder.
  <details>

  Set by the owner on 2026-11-05. `dev/requirements/` holds what the shell does whichever study it runs:
  `requirements.md` has only `req/shell` and `req/checks`, and `shell-states.json` only the shell's own elements.
  Everything one study's page must do is under that study's folder: `studies/<id>/requirements.md` holds its
  requirements, one section tagged `req/<id>`, and a study whose elements the shell's states walk (TestStudy
  study) gives them in `studies/<id>/states.json`, grafted into the shell's tree under the element it names.
  Removing a study's folder removes its requirements with it. Test: `web-tests/test_requirement_tags.py`,
  `web-tests/test_shell_states.py`.
  </details>

- `req/checks/storage-reads` What the storage layer asks of Drive for its reads and saves is held to counts at 1, 10 and 100 of what it reads, and none may grow with that size unseen; no save is followed by a read of what it just wrote unless a listed reason allows it.
  <details>

  Asked for by the owner on 2026-12-15: keep the data storage and fetching policy optimized, with no read per item
  where one request serves them all, no chain of reads each waiting on another that could go out together, and no
  re-reading of what the page just wrote. Under Node, against the Drive fake, a fixed set of scenarios (the study's
  opening read, a folder's listing with pictures, the names of folders, their write permission, a model's save, a model
  saved twice, the Study Directory's read of every root) is played at three sizes, every answer held and released a
  round at a time, and counted: requests by kind, the rounds (the longest chain), the most in flight at once,
  requests asked twice, and reads of what the same scenario wrote. Each count equals the one recorded in
  `web-tests/storage_read_counts.json`, and is the same at every size unless the scenario's `grows`, set by hand with
  its `why`, lets it grow linearly, or up to a ceiling it holds at the two larger sizes (`capped`). A recorded count changes only by a run asked to record it
  (`STORAGE_READ_COUNTS=update`), which fails so the change is read; it keeps `grows` and `why`. In the browser,
  Study Setup's stage, hide rule and tag saves are each followed by no read of what they wrote, but for the reads
  `web-tests/own_write_reads_allowed.json` lists with their reasons, an entry that allows nothing failing too.
  Test: `web-tests/test_storage_read_cost.py`, `web-tests/test_setup_study_saga.py`,
  `web-tests/test_study_index_page.py`.
  </details>

- `req/checks/store-matrix` Every place the page asks the storage layer something has a test for each outcome it can meet after a change behind its back, or the owner's word that the case is not supported.
  <details>

  Set by the owner on 2026-12-16 (missingbulb/RaunTruth#1639), from their picture of an
  action, a change in the world behind it, and a second action meeting that change at its door. What the first action
  matters for is what it left the page holding: an id, a copy of a file's contents, a verdict (who may write), a
  listing, or the sign-in. One table, `web-tests/store_matrix.json`, says for each held thing and each change behind
  the page (deleted or binned, renamed or moved, edited elsewhere, sharing changed, sign-in run out or signed out
  elsewhere, offline) which outcome the next request meets (`req/shell/drive/outcomes`), that the layer absorbs it,
  that it cannot happen, or that it reaches no request at all; each such silent case carries the owner's decision.
  Every place in the page's code that settles a store answer (`settle("<site>", …)`) is found from the code itself,
  with the outcomes it handles and what it holds (by its operation, or a `// holds:` line above it), and a census fails
  while any of its outcomes past `ok` has neither a test that drives the chain (something held, the change, the
  place's request) and shows that place's handler ran, nor an `unsupported` test, nor a `// kept away: <outcome>: <why>`
  line above it saying why the page never meets it there. An outcome no change of the table gives for what the place
  holds is no cell: its handler is there for the type alone, and the census lists it apart as one that cannot arise. Set
  by the owner on 2026-12-17: for a read, a sign-in that lost its access is absorbed, as the page asks for the sign-in
  again before it reads. A contract test under Node plays
  every operation of the layer against every change on the Drive fake and checks the outcome the table names. Each
  cell's own work, in CPU time with its waiting left out (on Chromium and under Node), stays under a per-cell budget, and
  the cells together under a wall-clock one, `web-tests/store_matrix_budget.json`, so a busy machine breaks neither. `dev/requirements/store-matrix.GENERATED.md`
  shows the tables and what claims each cell. Since 2026-12-30 a save owes a proof for a file edited elsewhere
  apart from the one for a file renamed, by its policy (`req/shell/drive/save-policy`): that it was refused, or that
  it went through and the file then holds what was saved elsewhere too, or is made anew from what it holds. Test:
  `web-tests/test_store_matrix.py`, `web-tests/test_store_census.py`, `web-tests/test_store_contract.py`.
  </details>

- `req/checks/study-cost` Opening a study, drawing its model and showing an edit each take at most 20% longer than
  before studies were sandboxed.
  <details>

  Set by the owner on 2026-12-30 (missingbulb/RaunTruth#1879), for each study, against numbers taken before the
  change:
  - the time to open the study;
  - the time to draw a model once the algorithm has answered;
  - the time to show an edit, from the action to the frame that shows the changed model;
  - the frames a second while panning and zooming in 2D, and turning the stack in 3D, with a model shown. Tentative:
    held to the same 20%.

  This one check holds time, where `req/checks/render-cost` holds counts alone.
  Tentative: the time held is the processor's, measured against a fixed piece of work done beside it, so that neither
  a slower nor a busier machine fails it.
  Tentative, proposed in the issue and the owner's to change, each reported once and failing no test: a message to a
  study and its answer in 5 ms at the median; a 170 MB stack copied in under 1 s, with no more than one extra copy in
  memory; the largest vascular model built, sent and drawn in under 200 ms; 30 frames a second turning the stack with
  it shown. One that is missed goes to the owner with what was measured.
  Not built yet: the check and its numbers.
  </details>

- `req/checks/study-layers` A check refuses a study file outside its layer's place and an import that crosses the layers.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313). The check reads every script under a study's
  `web/`, the test study's included, and fails on: a script outside the logic, a panel's folder, `model/`
  and `services/`; an import `req/shell/study/layers` does not allow; page, timer or network use in `model/`; a
  page named in the logic; a panel listening to the log. A
  crossing on the kept list passes, and an entry of that list that matches nothing fails. Test:
  `.claudinite/local/packs/nor-finder/checks/study_layers_test.go`.
  </details>

- `req/checks/study-records` What the test tools record of a study's tests is kept in that study's `test-records/`
  folder, and the tools read every part as one record.
  <details>

  Set by the owner on 2026-12-16: a study leaves the repo by deleting its folder, so its tests' times
  and the runner groups its tests join go with it. Each record keeps the shell's part where it
  was (`dev/tools/test-image/`, `dev/tools/perf/`) and a study's part under `studies/<id>/test-records/`, by the same
  file name: what a test of the study measured, and a group's files under the study. Writing a record splits it, a
  study left with no part losing its file; reading
  joins the parts, so `shard.py` and `quick.py` work on the whole. A group's file under a study is matched
  before the shared groups' patterns. Test: `dev/tools/test-image/test_study_records.py`.
  </details>

- `req/checks/test-browser` The page tests' browser keeps what it writes in memory.
  <details>

  Set by the owner on 2026-12-17. A test run's temporary files, which hold the browsers' profiles, caches and shared
  memory, live on a memory filesystem with 2 GiB free that runs what a test writes there: the test image's `/tmp`
  (`dev/tools/test-image/run.sh`), elsewhere `/dev/shm` where it is one; the run's header says where they went.
  Test: `web-tests/test_test_browser.py`.
  </details>

- `req/checks/test-waits` No test waits out a delay the page keeps; a test spending over a fifth of its time waiting is named weekly, and fixed.
  <details>

  Set by the owner on 2026-12-11. Each page test's driver tells where its time went, by reason, in the run's wait
  ledger (`web-tests/wait_ledger.mjs`, `dev/tools/build/wait_ledger.py`): Node's start and the browser's launch, a
  page's loads, the page's own work by the file that began it, a debounce the page held while nothing else ran, a
  sleep, a poll's interval, frames, the driver's actions and its calls into the page (through DevTools too), pages opened and closed, and the
  driver's own steps between them. A run printing every test's time (`--durations=0`,
  as the weekly `test-balance` task's run does) prints a `WAITS` line per passed page test beside it, and
  `dev/tools/test-image/waits.py report` reads that output into the tests waiting most and the time by test length
  and reason. Asked with `WAIT_LEDGER_WHERE`, the ledger also tells each reason's time by the call that spent it (its
  Playwright method, the first place in the tests' own code, the driver) and the page's work by the name it began
  under; `waits.py groups` reads a run into each kind of test's durations and time by reason, `waits.py blocks` into
  each reason's heaviest call sites, each with a figure, and `waits.py record` appends a run's groups and reasons to
  `dev/tools/perf/test_timings.json`, a trend that fails nothing (the `measuring-test-time` skill). A test waits more than it may where its debounces, sleeps and polls together are over 20% of its time
  and at least 0.5 s; a sleep whose site declares it unavoidable counts apart. The weekly `test-balance` task runs
  `waits.py check` on main's last full run, and its agent replaces each such wait with the event or the clock it
  stands for, in the week's pull request, filing an issue for one it cannot. Test: `dev/tools/test-image/test_waits.py`, `web-tests/test_wait_ledger.py`.
  </details>

- `req/checks/test-waits/clock` The page's quiet spells run on the test's clock, moved by the test's waits or by hand.
  <details>

  Set by the owner on 2026-12-11. In every page test the page's pacing (`web/base/pacing.js`) is served with its
  `settle()` alone on a clock the test owns (`web-tests/fakes/real_world_clock.mjs`): a quiet spell is held, still
  counted as the page's work, until the test waits (`idle()`, `until()`, `waitForFunction`, `waitForSelector`), when
  the clock runs and the spell ends at once, a burst of input before the wait still one spell. A case checking a
  delay moves the clock itself, `realWorldClock(page).tick(ms)`. The page's other timers (`every`, `after`,
  `within`) and a release's own files keep real time; a test counting what an action alone draws holds the page's
  cadences (`every`) still on that clock instead, `realWorldClock(page).stillCadences()` (`req/checks/render-cost`). Test: `web-tests/test_study_request_page.py`,
  `web-tests/test_real_world_clock.py`.
  </details>

- `req/checks/test-waits/motion` The page's motions play 20 times faster in a Chromium page test.
  <details>

  Set by the owner on 2026-12-11. Every CSS transition and animation, view transition and scripted animation of a
  Chromium page test's page plays at 20 times a person's pace (`web-tests/fakes/motion_pace.mjs`), so no action waits
  for a moving target to come to rest at a person's pace. Each motion still starts, runs and ends, with its events;
  Firefox and WebKit play them at a person's pace. Test: `web-tests/test_motion_pace.py`.
  </details>

- `req/checks/test-waits/stalls` A test's wait fails within seconds once nothing left can make it hold.
  <details>

  Set by the owner on 2026-12-18. While a page test waits (`idle()`, `until()`, `untilHeard()`, `waitForFunction`,
  `waitForSelector`), the harness watches every open page and the outside server's requests. The wait fails, and the
  run with it unless the case declares it, once for 2 s no page has changed (its work under way, its calls on the
  wire, its document, its clock) and no page timer falls due before the wait's bound, where either the test holds a
  request the page made (a deadlock of the test's own: what it waits for comes only once it lets that request go),
  or a page has work under way with no call on its way (work waiting on what never comes). A call the browser
  answers from what it keeps for the page (its Cache Storage, a body read from it, the storage estimate) is on its
  way for as long as it takes, which a loaded machine makes seconds. The failure names the held requests and the
  page's work. Test: `web-tests/test_harness.py`.
  </details>

- `req/checks/types` Every page file, the shell's and each study's, carries strict types in JSDoc, checked by TypeScript with no build step, and a type error fails the quick loop and every PR.
  <details>

  Set by the owner on 2026-12-13, in one change rather than a pilot, so that it is either wholly in place or wholly
  gone. The files stay `.js` and are served as they are; `tsconfig.json` checks them with `checkJs` under `strict`,
  and the shapes more than one file shares (a study's records, `study.json`, what the page keeps, a worker's messages)
  are declared once, in `.d.ts` files. TypeScript is pinned beside the page's libraries (`web-tests/page_libraries.py`),
  so the cloud VM's setup and the test image install it and a test run fetches nothing. The page, with Python's worker
  (`web/python_worker.js`), and the service worker (`web/sw.js`), which runs in a worker's scope, are two programs
  (`tsconfig.json`,
  `tsconfig.workers.json`). A `.d.ts` file stays home beside its module and never ships
  (`req/shell/site/published-files`). The check is incremental and runs in the quick loop of every change it reads a
  file of, marked `every_loop`,
  whatever it takes (`req/checks/quick-loop`), with no time bound of its own. Test: `web-tests/test_types.py`.
  </details>

- `req/checks/types/no-escape` No page file silences the checker: `any`, `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error` and a cast through `unknown` each need a reason on their own line, and there are at most a fixed few.
  <details>

  Set by the owner on 2026-12-13. JSDoc's `*`, `Function` and `Object` count as `any`. An escape kept on purpose
  names why on its line, `types: <why>`, and the page keeps at most 20 of them. Test: `web-tests/test_types.py`.
  </details>

- `req/checks/types/rollback` One committed script takes the types out whole and changes no token of code.
  <details>

  Set by the owner on 2026-12-13: if the types cost more than they give, everything rolls back at once, with nothing
  to decide. The script (`dev/tools/types/remove.py`) deletes the JSDoc type tags and checker pragmas, the `.d.ts`
  files, the TypeScript configs and pin, these requirements and their tests. It deletes comments only, so the code
  the page runs is what it was, token for token, by TypeScript's own scanner; what the migration changed in the code
  to satisfy the checker stays. Test: `web-tests/test_types.py`.
  </details>

- `req/checks/types/signatures` A function's types say enough to use it without reading its body: no exported signature holds `any`.
  <details>

  Set by the owner on 2026-12-13: the measure that the types are worth their bytes is that a reader needs only the
  signatures, so the bytes they add carry no budget. The signatures-only view is what TypeScript declares from the
  page's files (`--emitDeclarationOnly`); a parameter, return or field there that is `any`, written or inferred, fails.
  A type's words reach its declaration only from a JSDoc block of its own: TypeScript hands the words among several
  `@typedef`s of one block to the wrong ones, so a block that holds several holds no words. Test: `web-tests/test_types.py`.
  </details>

- `req/checks/unsupported` Every case the owner declared unsupported is a test of that case asserting how it behaves today, marked `unsupported`; the census lists them all.
  <details>

  Set by the owner on 2026-12-16, in place of a written list of unsupported cases. The test asserts the case's behaviour
  as it is, wrong as that is, and passes; the mark, `unsupported(issue, why)`, names the issue the owner closed and why
  the case is not supported, and a mark lacking either fails the test (`dev/tools/build/pytest_ci.py`). When the
  behaviour changes the test fails like any other, its failure naming the unsupported case: where the case is now
  supported, the test asserts that and the mark comes off. Every unsupported case is listed, with its issue, in the line
  `dev/tools/build/test_census.py` prints. Tests: `dev/tools/test-image/test_unsupported_mark.py`,
  `web-tests/test_test_census.py`.
  </details>

# Signing in with Microsoft, and studies kept in OneDrive

A design for the owner to review and for the engineer who builds it. It changes no code. Status: proposal; nothing
here is approved but the answers of 2026-12-31 recorded in section 9. It follows `storage-systems-design.md` beside it, whose
contract, registry and checks are built and are taken as they are on `main` at `3d2b4876`.

To review it: section 0, the grid in 1, then 9 (the questions). The rest is for whoever builds it. What Microsoft's
documents say, what was measured, and what nobody has yet seen are told apart in section 10.

## 0. The decisions, in short

1. **One account per company, and one of them is who you are.** A person may have a Google, a Microsoft and a
   Dropbox account on the page at once. Exactly one, Google's or Microsoft's, is the *identity*: the name, the
   author of what they save, and the home of their settings. The others only open files. Proposed since: Dropbox's
   too can be the identity (2.6).
2. **Settings are never merged between identities.** Each identity has its own settings file, Google's in Google's
   hidden folder and Microsoft's in the site's folder in OneDrive. Whoever is signed in, theirs win. A person who
   moves from Google to Microsoft takes their settings along with no new code: a first sign-in with no file
   starts one from what the device holds, as today.
3. **Any identity opens any study.** A study's store decides which company's account reads it. Where that is the
   identity's company, nothing more is asked; else that company's account is connected, as Dropbox is today.
4. **Google Drive gets a connection of its own.** This is the largest change, and the easiest to miss: all five
   studies are on Drive, so a person signed in with Microsoft must be able to connect Google for its files alone.
5. **Signing in with Microsoft never asks for a person's files.** It asks who they are and for the site's own
   folder. OneDrive's files are asked for when a OneDrive study is first opened.
6. **The page does the sign-in itself**, as it does Dropbox's, with the same window and return page. No Microsoft
   library is added.
7. **OneDrive behaves most like Dropbox**: nobody reads without connecting, no SHA-256, one name once in a folder,
   a stale save refused. What was built for Dropbox carries it. Two things are its own: a sharing link cannot be
   closed and opened again under the same address (4.4), and an organization may need its administrator's approval
   (section 5).
8. **Four pull requests**: the split of the sign-in; Microsoft's sign-in; OneDrive; the remaining combinations
   (section 8), after a small one for Dropbox alone (2.6). Dropbox with a Microsoft identity, the owner's last phase, needs tests and words, no mechanism.
9. **One thing could change the design**: whether the lighter file permission reaches a folder somebody else
   shared. It is the first thing to try, before OneDrive is built (section 7, M1).

## 1. Every identity with every store

What is asked of the person, and as whom the study is read. "Today" marks what works already.

| Signed in with | Study in Google Drive | Study in Dropbox | Study in OneDrive |
|---|---|---|---|
| nobody | read by the site's key where shared by link (today) | Dropbox connected first (today); saving then needs no second sign-in (2.6) | "Sign in with Microsoft" first: one window makes them known and opens the files (decided) |
| Google | read and saved as them (today) | Dropbox connected first (today) | Microsoft connected first, for files alone; they stay the Google person |
| Microsoft | read by the site's key where shared by link; Google connected, for files alone, where that is refused or to save | Dropbox connected first | read and saved as them; the files' permission asked for the first time only |

Rules the grid rests on:

- **Connecting never changes who you are.** A Google person who connects Microsoft for a study keeps their name,
  settings and authorship.
- **One account per company.** An identity's company cannot be connected a second time under another account: a
  Microsoft person reads OneDrive as themselves. Someone with two Microsoft accounts signs out and in, as with two
  Google accounts today.
- **Signing out** ends the identity and what rides on it. Accounts connected for files stay until disconnected, as
  Dropbox's does. Switching identity is signing out and in; there is no switch button.
- **Saving needs somebody known**, for the author's name, and the store's account.
- **A Drive study's reading by the site's key is kept for a Microsoft person.** Google is asked for only where the
  key does not open the study, or in the click on Start, Save or Study Setup.
- **Different emails on different systems are normal.** Access is the store account's; authorship is the
  identity's (section 3).

## 2. The sign-in

### 2.1 The split of `web/shell/account.js`

Its 500 lines hold both what is Google's and what is any sign-in's. `google_settings.js` is out already.

| New home | Holds |
|---|---|
| `web/shell/account.js` | The identity, whichever company's: the avatar and menu, the settings that follow a person (`here`, `apply`, `save`, `sync`, `changed`, `noted`), what was learned for them, the waiters and the overlay, the storage event from another tab. |
| `web/shell/identity/google.js` | Google's script and token client, account details, guide, "G", words. |
| `web/shell/identity/microsoft.js` | Microsoft's window, tokens, account details, words, logo. |
| `web/shell/identity/list.js` | The two, in the order the page offers them; the one place an identity is added, as `systems/list.js` is for stores. |
| `web/shell/google_settings.js`, `microsoft_settings.js` | Each identity's settings file, with the same four calls: `find`, `make`, `read`, `replace`. |
| `web/base/sign_in_window.js` | What `dropbox_connection.js` does today for any company: open the window in the click, the one-time code and its proof (PKCE), the answer over the `rauntruth-connected` channel, the code changed for a token. Dropbox's connection then keeps only its addresses, scopes and words. |

```ts
interface Provider {                       // a company whose account may be who you are
  kind: "google" | "microsoft"; logo: Markup; words: ProviderWords; offered: boolean;
  open(scopes: string, hint?: string): Promise<Tokens>;     // in a click: its window
  renew(t: Tokens, scopes: string): Promise<Tokens | null>; // with no click, where it can; null where it cannot
  who(t: Tokens): Promise<Person>;                          // { id, name, email, picture }
  settings: SettingsFile;
}
```

`renew` is what differs. Google's always answers null: a new token takes a click, as today. Microsoft's may answer
without one for a day.

### 2.2 What the device keeps

- Google's key, `rauntruth-google-sign-in`, stays as it is, so nobody is signed out by the change.
- Microsoft's is `rauntruth-microsoft-sign-in`, of the same shape.
- An account connected for files alone is in the same key, marked `files: true` and with no settings, so one
  company has one record. The identity is the record without that mark; there is never a second one.
- `whose`, by which `storage.js` forgets what it read as another person, is made of the company and the account's
  id, not the email: one person may have the same email at both companies.
- `remembered_files.js` keeps a study's file ids by email and root. It takes the same key.

### 2.3 Microsoft's window

- **Flow:** the authorization code flow with PKCE, for an app registered as a single-page application. No secret.
  The code comes back to `/connected`, which Dropbox's window already uses, in the address's query as Dropbox's
  does (asked for by name, `response_mode=query`; that a single-page address may have it is not yet seen). The page must be served with no `Cross-Origin-Opener-Policy`, as it is.
- **Why not Microsoft's library (MSAL):** its current version needs a return page of its own that runs its script,
  and it brings its own store of accounts beside the page's. What it would save is about 100 lines the page already
  has for Dropbox. Cost: the page follows changes in Microsoft's sign-in itself; the documented flow is a standard.
- **Which accounts:** `common`, personal and work or school accounts both.
- **Asked at sign-in:** `openid profile email offline_access Files.ReadWrite.AppFolder`. None is on the list of
  what an organization's default policy keeps from its people.
- **Asked at the first OneDrive study:** `Files.ReadWrite`, or `Files.ReadWrite.All` if M1 shows it is needed.
- **Who they are** comes in the answer that brings the token, so no call is made for it: the id (`tid` and `oid`
  together, as Microsoft asks), the name and the email. The picture would take another call; the avatar then shows
  as it does for a Google person with none (question 7).
- **Tokens:** one of about an hour, and one that renews it for 24 hours, after which Microsoft's window is needed
  again. That window usually closes by itself.
- **Sign out** forgets the record. It does not sign the person out of Microsoft everywhere, as today with Google.

### 2.4 The settings file

`rauntruth-settings.json` in the site's folder, `/me/drive/special/approot`. The same content and the same rules as
Google's file. What differs, and what follows:

| Google's hidden folder | OneDrive's app folder | So |
|---|---|---|
| nobody sees it | the person sees it, under Apps | the file may be edited or deleted by hand: one that does not parse is met as no file and started again from the device, said in the log |
| no part of what they can browse | counts in their storage | a few KB |
| | the permission is marked "Preview" by Microsoft | if withdrawn, sign-in still works and settings stay on the device, which the Settings dialog says |
| | a work account may have no OneDrive | the same |

The last two mean that a sign-in must not fail because the settings file does. Today a failed sync is already only a
warning; this keeps it so and puts the fact in `kept()`, the line of the Settings dialog.

### 2.5 What the person sees

- **Welcome popup and user menu:** a button for each identity, Google's first. The remembered choice is the
  identity's kind, as now.
- **User menu:** one line for each account connected for files, with Disconnect. Today it shows only the first
  (`store_connection.js`), which three companies outgrow.
- **Signing back in:** the overlay, with the identity's own logo and words. An account connected for files keeps
  the dialog Dropbox has.
- **Every "Google" in the page's own sentences about signing in** comes from the identity's words. Outside its own
  files the page does not name Google today, so the list is `account.words`, `SETTINGS_WORDS` and tips 24 and 29.

### 2.6 Dropbox: one window, and it lasts the day

Asked for by the owner on 2026-12-31. The day, and saving under the Dropbox name, can be built before the rest; the
settings file and the button in the welcome popup come with the split of the sign-in (2.1).

**One window.** Today somebody who only uses Dropbox connects it to read a study, then must sign in with Google to
save, only so that the page has a name to write. Dropbox already told the page their name and email. So Dropbox
becomes a sign-in like the other two: the account a person signs in with first is who they are, and any further one
only opens files. (Proposed; the owner leans to it.)

**Where the settings go then.** No server is needed for settings to follow a sign-in, Dropbox's included: each
company can hold one small file for its own person.

| Signed in with | The file |
|---|---|
| Google | the hidden folder Google keeps for the site (today) |
| Microsoft | the site's folder in their OneDrive |
| Dropbox | `/Apps/RaunTruth/rauntruth-settings.json` in their Dropbox, with the permission they already gave |

This changes `req/shell/account/settings-apart` in one word only: settings still go with the sign-in and never with a
study's store. The file is in the person's own Dropbox at a fixed place, even where the study is in Dropbox too, and
the one module that writes it is given no study.

**One person, two sign-ins, one set of settings** is a different wish, and a server alone does not grant it: the
server too must learn that the two are the same person.

| Way | Cost |
|---|---|
| Separate; a first sign-in starts from what this device holds (as today) | a setting changed under one is not seen under the other on another computer |
| Where both accounts are connected in one browser, the page writes the settings to both, the newest winning | no server; a lab's shared Dropbox account would get a person's settings, so it is asked for once |
| A server of the site's own holding everyone's settings, by email or by linked accounts | personal data to keep, protect, delete on request and describe in the privacy page; each company's sign-in checked by the server; one more thing that can be down |

Recommendation: the first, and the second only if people miss it. What is lost at worst is looks and keys to set once
more; no work is in the settings.

**The day.** The page asked for the short token alone because Dropbox's long one has no end by itself and Dropbox
tells pages with no server to do without it. Dropbox does let the site set an end
(`refresh_token_expiration_seconds`), which the earlier decision did not know.

- Asked for: a long token that ends after 24 hours, the same as Microsoft's (the owner, 2026-12-31). One number in one
  place. It opens nothing itself: it only fetches the short one, which carries both who the person is and their
  files.
- The page changes it for a new short one with no window, by the token request already approved, about every four
  hours.
- Disconnect also ends it at Dropbox (`auth/token/revoke`, a new call), since forgetting it here would leave it
  good.

## 3. Who is who, across companies

| Where a person is told by their email | Problem | The design |
|---|---|---|
| `by` of an action, `tagger`, `saved_by` in a study's files | a Microsoft account may have no email, or one its organization set freely | writes the email, else the sign-in name Microsoft gives, which looks like one. It stays what it is today: a name to show, never what decides access |
| "(you)" in the Fix dialog | compares the store's list with the identity's email: wrong already for a Dropbox account with another email | the store says which one is you: `people[].you`, from the account it reads as |
| Study Setup's table of people | rows are keyed by email and one with none is dropped; OneDrive's documents promise a name and an id, not an email | rows are keyed by the store's own id for the person, and show the email where there is one |
| "Someone else's model" (`others-model`) | the same person with two identities is met as somebody else | left so: it asks one question more, and never loses work |
| Roles and files learned for a person | kept under the identity | kept under the account that read them |

**Nothing decides access by an email**, and a check keeps it so where it can (section 6). Microsoft warns that the
email of an account can be set by an administrator to anything. Someone could therefore appear in a file under
another's name. That is so today too: whoever may write a study's folder can write any name into its files.

## 4. OneDrive as a study's store

### 4.1 Links and ids

- `parse` takes the links people copy: `1drv.ms`, `onedrive.live.com`, and an organization's `*.sharepoint.com`.
- A link is opened by `/shares/u!<the link, encoded>/driveItem`, with `Prefer: redeemSharingLink`, which gives the
  person lasting access to a folder shared by link.
- An item's id is only unique in its drive, so the page's id is both: `<drive> <item>`. It is opaque to the page,
  as Dropbox's is. A rename or a move within a drive keeps it. That it is the same for every reader is expected, and
  not said (M2).
- A study is in one drive. A shortcut to a folder of another drive is not followed, and Folders & sources refuses
  such a link in the words it has for another system's.

### 4.2 Its answers to the questions every store must answer

| Fact | OneDrive | How sure |
|---|---|---|
| Reading with no connection | none. For work accounts the documents rule it out. For personal ones the old address that allowed it is reported to have stopped in 2025; what replaces it is undocumented, and not used | documents; reports |
| Whose allowance | the site's **in each organization**, 1,250 units a minute for a small one (a listing or a save is 2, a read 1), and the person's, 3,000 requests in 5 minutes. Personal accounts: not said | documents |
| How a refusal is told | 429, or 503 under load; `Retry-After` says how long, and the page can read it, as it cannot with Dropbox | documents; measured |
| What stops meanwhile | everything of that account | assumed |
| Writes at once to a folder | not said; one at a time assumed | unknown |
| Two of one name in a folder | no | documents, implied |
| Does case tell names apart | not said; assumed not | unknown |
| Is a write seen at once | not said; assumed not: what the write answered is used | unknown |
| Refuses a stale save | yes, by `If-Match`, answered 412 | documents for an upload session; for the plain upload not said, though its address accepts the header (M3) |
| Checksum | `quickXorHash` alone is sure on both kinds of account. SHA-256: "Don't use" | documents |
| Largest plain upload | 250 MB | documents |
| Many asks in one request | yes, 20 | documents |
| Past versions | kept; 30 days on a personal account, an organization sets its own. None can be kept for good | documents |
| Deleting | to the recycle bin | documents |
| Names it refuses | `" * : < > ? / \ |`, and a few reserved names | documents |

`contents_check.js` gains a third kind of check, `quickxor:`, some 30 lines worked out on the page. An image's
SHA-256 comes from the study index and from what the page reads, as built for Dropbox.

### 4.3 Reading and writing

| The page asks | OneDrive |
|---|---|
| list a folder | `children`, 200 to a page, only the fields used |
| read a file | its details, which bring an address good for minutes, then that address with no token. The direct way answers with a redirect a browser may not follow. So a read is two requests, the first also saying whether the kept copy is still right |
| a part of a file | the same address with `Range`; a whole answer is taken too |
| names in several folders, details of several | one request for up to 20 |
| a photo's small picture | asked for the cards in view, gathered up to 20 to a request. `picturesCall` is true |
| create | upload with `conflictBehavior=fail`: 409 is the contract's "changed" |
| replace | upload with `If-Match` of the version it was made from: 412 is "changed" |
| who may write | the person's own permission on the folder; an owner sees everyone's, anyone else only their own |

What follows from the last row: **only the folder's owner sees who a OneDrive study is shared with.** Another
manager gets the panel with their own row, and a line saying so. That line is a text to approve.

### 4.4 Sharing, and the address of a study

A link in OneDrive is made or deleted. It cannot be turned from "anyone" to "people invited" and back, and a new
link is a new address. A study is found by the link in its `study.json`, so closing the link would cut the study off.

- While a study is for its people alone, its `root` is the folder's own address, which opens it for whoever was
  invited. Whether that address is accepted as a link is M4.
- **Fix, to close:** deletes the "anyone" link. The study's `root` must not be that link: the Fix is offered only
  where it is not, else the page says to ask for the change of address first.
- **Fix, to open** (Review and after): makes the "anyone" link, to view. The study then needs the new address in its
  `study.json`, which the page asks for by the email Add my Study sends today. This happens once in a study's life.
- A link that may edit is made view-only by deleting it and making another; the same follows.
- Personal accounts have no link for "people invited"; the people are invited by name in OneDrive itself.
- An organization may forbid "anyone" links. The Fix is then refused, and the page says to change it there.

**Known, and left so.** The owner on 2026-12-31: how studies are found, and `study.json` with it, will soon change,
so nothing is built to make the change of address smooth. Until then a new address reaches the site as a new study
does, by email. Whoever redesigns `study.json` should know that a OneDrive study may need one address for the people
invited and another for everyone.

### 4.5 What cannot be the same as in Drive

| In Drive | In OneDrive | The page |
|---|---|---|
| a visitor reads a public study without signing in | signs in with Microsoft first | says so where Dropbox's does |
| permission for single files, by Google's picker | none; its picker gives no such permission | no Allow, no picker, as for Dropbox |
| a replaced model is kept for good | for as long as versions are | says so |
| Fix keeps the address | a new one | 4.4 |

## 5. Work and school accounts

This is the main risk to whether people can use it, and code does not remove it.

- Since 2025 Microsoft's default policy, which new organizations get, keeps `Files.Read.All` and
  `Files.ReadWrite.All` from being granted by a person: **their administrator must approve the site**. The narrower
  `Files.ReadWrite` is not on that list. Hence M1.
- An organization may set a stricter policy, and one setting stops people from approving most new apps whose
  publisher is not verified. Then even signing in needs the administrator.
- Verification by Microsoft is free, but takes an organization enrolled in its partner program. An individual
  cannot have it.
- Personal accounts have none of this.

The page meets a refusal for want of approval as a state of its own: it says that the person's organization must
approve RaunTruth, and gives the address to send to the administrator. It is not told as a failed sign-in.

Universities are RaunTruth's audience, and many run on Microsoft 365. Some of these people will need their IT
department once, whatever is built.

## 6. Checks and tests

**Checks**

- `microsoft-in-its-files`: the counterpart of `google-drive-in-one-file`. The words Microsoft, OneDrive,
  SharePoint and Graph's address appear only in `identity/microsoft.js`, `microsoft_settings.js`,
  `systems/onedrive.js`, `config.js` and the site's pages. Tip 37's "Microsoft OneDrive and Box: soon" goes when
  OneDrive joins the registry, whose names the tip already shows.
- `storage-system-behind-registry` gets a sister for identities: only `identity/list.js` imports one.
- `email` compared with `===` outside `account.js` is a finding, with today's places listed until section 3 is
  built.
- `StoreFacts` has no default, so OneDrive cannot be added with a question unanswered.

**Tests**

- **A fake of Microsoft's servers**, `web-tests/fakes/microsoft.mjs`: its window, tokens and the Graph calls of
  section 9, turning away any other. Written from the documents, corrected by the first real use.
- **The contract test, the store matrix and the traffic table** run for a third system: each is a row of data.
- **The grid of section 1** is a test of its own: for each of the 9 cells, the study opens, a save carries the
  identity's name, a token that runs out asks its own company and no other, and the settings file touched is the
  identity's. Five are new; none downloads an image.
- **One story from start to end:** a Microsoft person's OneDrive study, set up, tagged, closed and opened to
  everyone.
- **Moving from Google to Microsoft on one device** keeps the settings, and changes nothing in Google's file.
- **Split first, unchanged:** the first pull request passes every sign-in test as it is, with the same requests.

## 7. What must be seen on a real account first

The documents leave these open. M1 and M2 take two Microsoft accounts, one sharing with the other; Microsoft's own
Graph Explorer page can show all of them with no code and no app of ours.

| # | Question | If the answer is bad |
|---|---|---|
| M1 | Does `Files.ReadWrite` list, read and save in a folder someone else shared, opened by its link? The documents name it as enough to open the link, and say no more | ask `Files.ReadWrite.All`: work accounts then need an administrator |
| M2 | Is an item's id the same for its owner and for someone it is shared with? | the study's files cannot hold ids; the design needs a table of names, as was feared for Dropbox |
| M3 | Is a plain upload with a stale `If-Match` refused? | an upload session, two requests to a save |
| M4 | Is a folder's own address accepted where a sharing link is? | a private study's `root` must be an invitation link, which personal accounts do not have |
| M5 | Does the short-lived download address answer a page of another site, with `Range`? The documents say it is meant for that | whole files only |
| M6 | Can a small picture's address be shown with no token, and does a TIFF have one? | fetched with the token, as Dropbox's |

## 8. The order of work

| | Pull request | What a person sees | Needs first |
|---|---|---|---|
| 0 | Dropbox lasts the day, and is enough to save (2.6) | no second sign-in to save, no window every four hours | 2.6 confirmed |
| 1 | Dropbox as a sign-in with its settings file (2.6), and the split of the sign-in (2.1 but for Microsoft), `people[].you`, the keys by company and id, the menu's list of connections | a Dropbox button beside Google's; a right "(you)" on Dropbox | nothing |
| 2 | Microsoft's sign-in and settings, **and Drive's own connection** (section 1's third row) | two sign-in buttons; a Microsoft person works on today's studies | the app registered; questions 1, 4, 7 |
| 3 | OneDrive: the adapter, Add my Study, Image Viewer, Study Setup | studies in OneDrive | M1 to M6; question 6 |
| 4 | The rest of the grid: Microsoft with Dropbox, Google with OneDrive | small wording | 2 and 3 |

Microsoft's sign-in and Drive's own connection go together: without the second, a Microsoft person could sign in and
save nothing, since every study is in Drive.

Not in these: the lab reading OneDrive studies (`lab/fetch.py`), Box, and an account that joins a person's two
identities into one.

## 9. What the owner must decide or approve

Each is its own question.

**Steps only the owner can do**

1. **Register the app** in Microsoft's portal, as a single-page application for "any organization and personal
   accounts", with the two addresses Dropbox has: `https://rauntruth.com/connected` and
   `https://www.rauntruth.com/connected`. It takes an Azure account; Microsoft offers a free one. Then the
   repository variable `MICROSOFT_CLIENT_ID`. It is public, as Dropbox's key is, and there is no secret.

**Decisions**

2. **Personal and work accounts from the start.** Decided on 2026-12-31: both, with the message of section 5.
3. **A Microsoft sign-in lasts what Microsoft gives, a day.** Decided on 2026-12-31. Dropbox's is to last longer
   too (2.6).
4. **Where settings live when Dropbox is a sign-in too, and whether two sign-ins of one person share them** (2.6).
   Recommendation: a file with each sign-in, not shared, no server.
5. **Somebody not signed in opens a OneDrive study: one window opens the files and makes Microsoft their
   identity.** Decided on 2026-12-31. The same thought applied to Dropbox is 2.6, for the owner to confirm.
6. **Fix on OneDrive although the study's address changes** (4.4). Decided on 2026-12-31: not made smooth now, the
   issue noted for the coming change of `study.json`.
7. **The person's picture from Microsoft**, one more permission and one more call. Recommendation: no.

**Network calls, each new** (all from the person's browser, with their own token)

8. **Microsoft's window and token:** `login.microsoftonline.com`, once per sign-in, and once an hour for a new
   token.
9. **The settings file:** `graph.microsoft.com`, `special/approot`: found and read at each visit and written after a
   setting changes, as with Google.
10. **Google's window asked of a Microsoft person**, for Drive's files alone, with Drive's two permissions.
11. **OneDrive's files:** `/shares/…/driveItem` once per study per visit; `children` wherever Drive lists; an item's
    details and its download address wherever Drive downloads; `thumbnails` for the cards in view; upload, folder
    and delete wherever Drive writes; `/$batch` for up to 20 of these.
12. **OneDrive's sharing:** `permissions` in Study Setup; `createLink` and the deletion of a link on a Fix.

**The tests' own parts**

13. **The fake of Microsoft's servers**, `web-tests/fakes/microsoft.mjs`.
14. **Its commands:** `w.microsoft.person(...)`, `.folder(...)`, `.file(...)`, `.study(...)`, `.calls()`,
    `.tokenRunsOut()`, `.needsApproval()`, `.throttles()`, `.down()`; and `device.signedInWithMicrosoftAs(...)`.

**Texts**, each with a screenshot when it is built: the second button of the welcome popup and menu; "Connect
Microsoft" and "Connect Google"; an organization's approval needed; the line for a manager who is not the owner;
where the settings are kept; the new address after a Fix; tips 24, 29 and 37; the privacy page and the terms.

## 10. Where each statement is from

**Measured on 2026-12-31**, with no account, from this repository's environment:

- The token address answers any site's page, and an invalid code is told in a body the page can read.
- Graph answers any site's page, accepts `authorization`, `if-match`, `range` and `prefer`, and lets the page read
  `Retry-After` and `ETag`.
- The first page of Microsoft's window came with no `Cross-Origin-Opener-Policy` in that answer, while Microsoft's
  library notes say its sign-in has it on. The channel `/connected` uses works either way.

**Microsoft's documents, read on 2026-12-31** (`learn.microsoft.com/en-us/` before each):

| Statement | Page |
|---|---|
| Code flow with PKCE, no secret, "a 24-hour lifetime, requiring a new authentication every day" | `entra/identity-platform/v2-oauth2-auth-code-flow`, `…/refresh-tokens` |
| No query in an address registered for personal accounts, exact match | `entra/identity-platform/reply-url` |
| `oid` with `tid` for a person; an email "isn't guaranteed to be correct" | `entra/identity-platform/id-token-claims-reference`, `…/optional-claims-reference` |
| The return page and the opener policy | `entra/msal/javascript/browser/redirect-bridge`, `entra/msal/javascript/v4-migration` |
| What an organization's default policy keeps from its people | `entra/identity/enterprise-apps/manage-app-consent-policies` |
| Verification, and unverified new apps | `entra/identity-platform/publisher-verification-overview` |
| Registering takes an Azure account and a directory | `entra/identity-platform/quickstart-register-app`, `…/quickstart-create-new-tenant` |
| The app folder, for both kinds of account, in the person's quota | `graph/onedrive-sharepoint-appfolder` |
| Opening a link; authentication always, for work accounts | `graph/api/shares-get` |
| Checksums | `graph/api/resources/hashes` |
| Upload, its size, names in conflict; `If-Match` and 412 | `graph/api/driveitem-put-content`, `…/driveitem-createuploadsession` |
| The download address for a page, and no redirect | `graph/api/driveitem-get-content` |
| Listing, small pictures, deleting, batches | `graph/api/driveitem-list-children`, `…/driveitem-list-thumbnails`, `…/driveitem-delete`, `graph/json-batching` |
| Links made and deleted; who sees whose permission | `graph/api/driveitem-createlink`, `…/permission-delete`, `…/permission-update`, `…/driveitem-list-permissions` |
| An id stays through a rename or a move | `graph/onedrive-addressing-driveitems` |
| Limits for work accounts | `sharepoint/dev/general-development/how-to-avoid-getting-throttled-or-blocked-in-sharepoint-online` |
| The picker gives no permission over single files | `onedrive/developer/controls/file-pickers/` |

**Dropbox's documents, read on 2026-12-31** (`docs.dropboxapi.com/dropbox-api/`): the long token, its settable end,
its use with no secret, and that it is not replaced at each use (`docs/get-started/authorization`); no long token
advised for a page with no server (`docs/oauth`); ending both tokens (`api-reference/user-endpoints/auth/token-revoke`).
Measured the same day: its token address tells any site's page that a long token is no good, in a body it can read.

From Microsoft's support pages: the names it refuses, and 30 days of versions on a personal account.

**Reported, not documented:** that personal links stopped opening without an account in 2025
(`github.com/beppler/onedrivedl`, and questions on Microsoft's forum).

**The pages disagree or are silent:** whether personal accounts may share a link with named people (two pages differ;
taken as no); whether a deleted link can ever come back at its old address (taken as no); the email of a person in a folder's permissions; personal accounts' limits; whether a free Azure
account can always make its first directory.

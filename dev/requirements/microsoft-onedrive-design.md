# Signing in with Microsoft, and studies kept in OneDrive

A design for the owner to review and for the engineer who builds it. It changes no code. Status: proposal; what the
owner decided on 2026-12-31 is marked so. It follows `storage-systems-design.md` beside it, whose contract, registry
and checks are built and are taken as they are on `main` at `3d2b4876`.

To review it: sections 0, 1, 2.6 and 9. The rest is for whoever builds it. What Microsoft's documents say, what was
measured, and what nobody has yet seen are told apart in section 10.

## 0. The decisions, in short

1. **One sign-in at a time, and it brings its own storage** (the owner, 2026-12-31). Google with Google Drive,
   Dropbox with Dropbox, Microsoft with OneDrive. The account is who you are, opens the files, and holds your
   settings. No second account is ever connected beside it.
2. **You see the studies of your sign-in's storage.** All five of today's studies are in Drive, so somebody signed in
   with another company has none in the list yet. The owner accepts this: how studies are found will soon change.
3. **Settings are kept with each sign-in, and this computer carries them between the accounts a person says are
   theirs** (2.6). No server.
4. **Dropbox comes first**: a sign-in like Google's, replacing today's connection beside Google's.
5. **The page does the sign-in itself**, as it does Dropbox's, with the same window and return page. No Microsoft
   library is added.
6. **OneDrive behaves most like Dropbox**: nobody reads without signing in, no SHA-256, one name once in a folder,
   a stale save refused. What was built for Dropbox carries it. Two things are its own: a sharing link cannot be
   closed and opened again under the same address (4.4), and an organization may need its administrator's approval
   (section 5).
7. **Three pull requests** (section 8): Dropbox as a sign-in; settings carried by the computer; Microsoft and
   OneDrive together.
8. **One thing could change the design**: whether the lighter file permission reaches a folder somebody else
   shared. It is the first thing to try, before OneDrive is built (section 7, M1).

## 1. What each person sees

| | A study in their sign-in's storage | A study elsewhere, opened by its address |
|---|---|---|
| signed out | does not apply | Drive, shared by link: read by the site's key, as today. Dropbox, OneDrive: "Sign in with Dropbox" or "with Microsoft" |
| signed in | in the list; read and saved as them | Drive, shared by link: read by the site's key, not saved. Anything else: the page says which sign-in it needs, and offers it |

- **Taking that offer changes who is signed in.** It ends the one and starts the other in the same click.
- **A change in progress goes with nobody.** A draft kept on the device stays with its study, as today.
- **What this takes away:** somebody signed in with Google can today open and save a Dropbox study with Dropbox
  connected beside it. They will sign in with Dropbox instead. No study in the site's list is in Dropbox yet.
- **What it makes simpler:** the account that saves is the account whose name is written, the "(you)" of the Fix
  dialog is right, and a token that runs out has one place to be asked for again. Drive's permissions stay a part of
  Google's sign-in, which closes question 10 of the other design.
- **The Image Viewer** opens links of the sign-in's storage, and of Drive where the site's key opens them. Another
  link says which sign-in it needs.

## 2. The sign-in

### 2.1 The split of `web/shell/account.js`

Its 500 lines hold both what is Google's and what is any sign-in's. `google_settings.js` is out already.

| New home | Holds |
|---|---|
| `web/shell/account.js` | The one signed in, whichever company's: the avatar and menu, the settings that follow a person (`here`, `apply`, `save`, `sync`, `changed`, `noted`), what was learned for them, the waiters and the overlay, the storage event from another tab. |
| `web/shell/identity/google.js` | Google's script and token client, account details, guide, "G", words. |
| `web/shell/identity/dropbox.js` | What `dropbox_connection.js` holds, as a sign-in. |
| `web/shell/identity/microsoft.js` | Microsoft's window, tokens, account details, words, logo. |
| `web/shell/identity/list.js` | The three, in the order the page offers them; the one place an identity is added, as `systems/list.js` is for stores. |
| `web/shell/google_settings.js`, `dropbox_settings.js`, `microsoft_settings.js` | Each identity's settings file, with the same four calls: `find`, `make`, `read`, `replace`. |
| `web/base/sign_in_window.js` | What `dropbox_connection.js` does today for any company: open the window in the click, the one-time code and its proof (PKCE), the answer over the `rauntruth-connected` channel, the code changed for a token. |

```ts
interface Provider {                       // a company whose account may be who you are
  kind: "google" | "dropbox" | "microsoft"; store: string;  // the system its account opens
  logo: Markup; words: ProviderWords; offered: boolean;
  open(scopes: string, hint?: string): Promise<Tokens>;     // in a click: its window
  renew(t: Tokens, scopes: string): Promise<Tokens | null>; // with no click, where it can; null where it cannot
  who(t: Tokens): Promise<Person>;                          // { id, name, email, picture }
  settings: SettingsFile;
}
```

`StoreConnection` and `web/shell/store_connection.js` go, their dialog becoming the sign-in's.

`renew` is what differs. Google's and Dropbox's always answer null: a new token takes a click, as today. Microsoft's may answer
without one for a day.

### 2.2 What the device keeps

- One record of who is signed in. Google's key, `rauntruth-google-sign-in`, is read once and carried over, so nobody
  is signed out by the change. Dropbox's `rauntruth-dropbox-connection` becomes a sign-in where nobody is signed in
  with Google, and is dropped otherwise.
- `whose`, by which `storage.js` forgets what it read as another person, is made of the company and the account's
  id, not the email: one person may have the same email at two companies. `remembered_files.js` takes the same key.

### 2.3 Microsoft's window

- **Flow:** the authorization code flow with PKCE, for an app registered as a single-page application. No secret.
  The code comes back to `/connected`, which Dropbox's window already uses, in the address's query as Dropbox's
  does (asked for by name, `response_mode=query`; that a single-page address may have it is not yet seen). The page must be served with no `Cross-Origin-Opener-Policy`, as it is.
- **Why not Microsoft's library (MSAL):** its current version needs a return page of its own that runs its script,
  and it brings its own store of accounts beside the page's. What it would save is about 100 lines the page already
  has for Dropbox. Cost: the page follows changes in Microsoft's sign-in itself; the documented flow is a standard.
- **Which accounts:** `common`, personal and work or school accounts both.
- **Asked at sign-in:** `openid profile email offline_access Files.ReadWrite`, or `Files.ReadWrite.All` if M1 shows it
  is needed. The first is not on the list of what an organization's default policy keeps from its people. The site's
  own folder should need no permission beside it (taken from what the permission covers, not said).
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
| | a work account may have no OneDrive | sign-in still works and settings stay on the device, which the Settings dialog says |

The last means that a sign-in must not fail because the settings file does. Today a failed sync is already only a
warning; this keeps it so and puts the fact in `kept()`, the line of the Settings dialog.

### 2.5 What the person sees

- **Welcome popup and user menu:** a button for each company, Google's first. The remembered choice is its kind, as
  now.
- **Signing back in:** the overlay, with the company's own logo and words.
- **Every "Google" in the page's own sentences about signing in** comes from the sign-in's words: `account.words`,
  `SETTINGS_WORDS` and tips 24 and 29.

### 2.6 Dropbox as a sign-in, and settings carried by the computer

**The token stays the short one.** It lasts about four hours, and the page then asks for a click whose window closes
by itself, exactly as Google's does each hour. A longer one would only save that click. It is not worth a second kind
of token kept in the browser, nor the call to end it.

**The settings file:** `/Apps/RaunTruth/rauntruth-settings.json` in the person's own Dropbox, with the permission they
already give. `req/shell/account/settings-apart` holds: the module that writes it is given no study.

**One person, several sign-ins** (the owner, 2026-12-31): the computer is the meeting place, and the person says once
which accounts are theirs. Emails are never compared: one person has different ones at Google and at Microsoft.

*What is kept.* A settings file, on the computer and in the cloud alike, names the accounts it belongs to (company,
id, and the email to show), and the time a person last changed it. A computer may hold several files, one for each
person who used it, and one for whoever uses it signed out, which names no account.

*The one rule.* Two files that name the same account are one: the newer replaces the older, whole, and the result
names the accounts of both.

*On signing in:*

| On this computer | In the account's cloud | What happens |
|---|---|---|
| a file that names this account, or an account the cloud file names | any | the rule; nothing is asked |
| no other file with a change in it | none | an empty file is started; nothing is asked |
| no other file with a change in it | a file | it is used; nothing is asked |
| other files | none | asked: use one of these, or start new. The one chosen is written to the cloud |
| other files | a file | asked: join one of these, or keep the account's own. Joined, the newer wins |

- **Asked once.** Either answer leaves a file naming the account, so the question does not return. Since the cloud file
  carries the names too, two accounts joined on one computer are known as joined on the next.
- **Two accounts of one company** are joined the same way.
- **Within one account nothing changes**: each setting this device changed is kept over the cloud's, as today.
- **The signed-out file** is one of those offered, as "Settings on this computer, not signed in". Signing out goes back
  to it, where today the last person's settings stay on the screen; else the next person's changes would go into the
  file of somebody who left.
- **The last link and the images opened lately** belong to one storage and one person. They stay with their own account
  and are never joined.
- **Undoing a wrong answer:** the Settings dialog lists the accounts of the file, each with Remove.
- **Seen by others:** the question shows the emails of others who signed in on this computer, which signing out forgets
  today. The Storage tab lists the files, each to be deleted.

*The question, its words to be approved with a picture when built:*

> **Use settings from this computer?**
> You signed in to Microsoft as dana@lab.edu.
> ( ) Settings of dana@gmail.com (Google), changed yesterday
> ( ) Settings on this computer, not signed in, changed in May
> ( ) None of these: start new
> [Continue]

**Not handled, by the owner's decision.** If this is built, each is a test of that exact case, marked
`unsupported`, and each is put to the owner for approval by itself:

1. Two computers, joined accounts, a different one used on each: a change reaches the other computer only once both
   accounts have been signed in to on one computer since.
2. Different settings changed on two computers under different accounts: the newer set wins whole, and the other's
   change is lost.
3. A computer whose clock is wrong: the wrong set may win.
4. Somebody chooses another person's settings: the two then share them until one is removed.

## 3. Who is who, across companies

| Where a person is told by their email | Problem | The design |
|---|---|---|
| `by` of an action, `tagger`, `saved_by` in a study's files | a Microsoft account may have no email, or one its organization set freely | writes the email, else the sign-in name Microsoft gives, which looks like one. It stays what it is today: a name to show, never what decides access |
| Study Setup's table of people | rows are keyed by email and one with none is dropped; OneDrive's documents promise a name and an id, not an email | rows are keyed by the store's own id for the person, and show the email where there is one |
| "(you)" in the Fix dialog | compares emails, which OneDrive may not give | the store says which one is you: `people[].you` |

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
- **The table of section 1** is a test of its own: each company's sign-in with a study of each storage, that it opens,
  is only read, or says which sign-in it needs; and that no server but the sign-in's own, and the site's key's, is
  asked anything.
- **One story from start to end:** a Microsoft person's OneDrive study, set up, tagged, closed and opened to
  everyone.
- **Settings carried**: each row of 2.6's table; joined on one computer and known on the next; two people on one
  computer, neither changing the other's file; and the four cases of 2.6 that are not handled.
- **Google unchanged:** the first pull request passes every one of Google's sign-in tests as it is, with the same
  requests. Those of Dropbox connected beside Google change with the decision.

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
| 1 | Dropbox as a sign-in: the split of the sign-in (2.1), its settings file, the list by the sign-in's storage; the connection beside Google goes | "Sign in with Dropbox" beside Google's; one window for all of Dropbox | the texts and calls approved |
| 2 | Settings carried by the computer (2.6) | their looks and keys met again under another sign-in | the question's words, and the four cases approved |
| 3 | Microsoft's sign-in and OneDrive | a third button; studies in OneDrive | the app registered; M1 to M6 |

Not in these: the lab reading OneDrive studies (`lab/fetch.py`), and Box.

## 9. What the owner must decide or approve

Each is its own question.

**Steps only the owner can do**

1. **Register the app** in Microsoft's portal, as a single-page application for "any organization and personal
   accounts", with the two addresses Dropbox has: `https://rauntruth.com/connected` and
   `https://www.rauntruth.com/connected`. It takes an Azure account; Microsoft offers a free one. Then the
   repository variable `MICROSOFT_CLIENT_ID`. It is public, as Dropbox's key is, and there is no secret.

**Decisions**

2. **Personal and work accounts from the start.** Decided on 2026-12-31: both, with the message of section 5.
3. **A Microsoft sign-in lasts what Microsoft gives, a day.** Decided on 2026-12-31. Dropbox's stays the
   short one (2.6).
4. **Settings: a file with each sign-in, carried by the computer.** Decided on 2026-12-31, with the question
   that joins two accounts (2.6). Not yet confirmed: signing out goes back to the computer's own settings.
5. **One sign-in at a time, with its own storage.** Decided on 2026-12-31.
6. **Fix on OneDrive although the study's address changes** (4.4). Decided on 2026-12-31: not made smooth now, the
   issue noted for the coming change of `study.json`.
7. **The person's picture from Microsoft**, one more permission and one more call. Recommendation: no.

**Network calls, each new** (all from the person's browser, with their own token)

8. **Microsoft's window and token:** `login.microsoftonline.com`, once per sign-in, and once an hour for a new
   token.
9. **The settings file:** `graph.microsoft.com`, `special/approot`: found and read at each visit and written after a
   setting changes, as with Google.
10. **Dropbox's settings file:** found and read at each visit and written after a setting changes, as with Google:
    `files/download` and `files/upload` of one file in `/Apps/RaunTruth/`, with today's permissions.
11. **OneDrive's files:** `/shares/…/driveItem` once per study per visit; `children` wherever Drive lists; an item's
    details and its download address wherever Drive downloads; `thumbnails` for the cards in view; upload, folder
    and delete wherever Drive writes; `/$batch` for up to 20 of these.
12. **OneDrive's sharing:** `permissions` in Study Setup; `createLink` and the deletion of a link on a Fix.

**The tests' own parts**

13. **The fake of Microsoft's servers**, `web-tests/fakes/microsoft.mjs`.
14. **Its commands:** `device.signedInWithDropboxAs(...)`; `w.microsoft.person(...)`, `.folder(...)`, `.file(...)`, `.study(...)`, `.calls()`,
    `.tokenRunsOut()`, `.needsApproval()`, `.throttles()`, `.down()`; and `device.signedInWithMicrosoftAs(...)`.

**Texts**, each with a screenshot when it is built: the new buttons of the welcome popup and menu;
the line saying which sign-in a study needs; an organization's approval needed; the line for a manager who is not the owner;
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

From Microsoft's support pages: the names it refuses, and 30 days of versions on a personal account.

**Reported, not documented:** that personal links stopped opening without an account in 2025
(`github.com/beppler/onedrivedl`, and questions on Microsoft's forum).

**The pages disagree or are silent:** whether personal accounts may share a link with named people (two pages differ;
taken as no); whether a deleted link can ever come back at its old address (taken as no); the email of a person in a folder's permissions; personal accounts' limits; whether a free Azure
account can always make its first directory.

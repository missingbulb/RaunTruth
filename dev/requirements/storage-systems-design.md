# Storage systems: Google Drive as one of several, then Dropbox

A design for the owner to review and for the engineer who builds it. It changes no code. Status: proposal,
nothing here is approved until section 9's questions are answered.

To review it: section 0, then 5 (the guard), 6.1 and 9 (the questions). Section 2.6 holds the questions a new
system must answer. The rest of 2 to 4 and appendix A are for whoever builds it.

Read against the tree at `60c2446`; `main` has since taken #1875 and #1882, which touch
`web/storage/study_root.js`, `web/storage/image_areas.js` and `web/study-management/data_mode.js`. Line numbers
below are from `60c2446`. Every statement about Dropbox carries its source in section 12; what is inferred or
unverified is marked there and where it is used.

## 0. The decisions, in short

1. **The page already has most of the seam.** `web/storage/drive.js` exports one object, `remote`, and 40
   modules use it without naming Drive. What is wrong is that there is exactly one of it:
   `web/storage/storage.js` wraps the one `remote` with one sign-in and one cache, and nine modules import that
   singleton. The work is to turn "the store" into "the store of this study" or "the store of this image", not
   to invent an interface.
2. **A storage system is one module that meets one written contract** (section 2.1). The registry,
   `web/storage/systems.js`, is the only importer of a system. It answers three questions: which system a link
   belongs to, which system a study uses, and which system a kept thing came from.
3. **A study selects its system by its root link, and by nothing else.** `study.json` gains no key. The five
   studies' `root` lines stay as they are, and Drive is their system because Drive's own `parse` recognises the
   link. A Dropbox study is one whose `root` is a Dropbox link.
4. **No stored data migrates.** Ids inside a study's files belong to the study's system, so those files need no
   system field. A Dropbox id holds for every reader (section 8). On the device, a kept thing's place is derived from the system's `kind`: Drive's kind stays
   `"drive"`, so today's `drive-image/<id>` cache paths, `rauntruth-drive-throttled-until` key, `{kind:
   "drive"}` sources and `drive_id` fields are exactly what the general rule produces. An entry kept before
   kinds were recorded belongs to the registry's first system.
5. **Identity and storage connections are separate things.** `web/shell/account.js` splits into: the account
   (generic: who is signed in, the settings that follow them, the sign-in-again overlay), the Google identity
   provider, and a connection per storage system. Drive's connection rides on the Google identity (one token, as
   today). Dropbox's is its own.
6. **The token rule.** Work names the system it reads or writes; only that system's connection is asked for a
   token, renews, is refused, or makes the page wait. Nothing renews "the sign-in" in general. Section 3 has the
   table.
7. **Attribution is carried by the data, not chosen at the call site.** A source carries its system's kind (it
   does today). A refusal will carry it too, so the status line, the overlay, the throttle notice, the
   status-bar chip and the log each look up logo and words from the thing they report on. A call site cannot
   attribute a Dropbox failure to Drive, because it never names either.
8. **The guard is five pieces, written first and seen failing** (section 5): a vocabulary check driven by data
   per system, an import-boundary check, the existing store-contract test run once per system, a page test with
   a made-up second system beside Drive, and a request trace compared before and after PR 1.
9. **PR 1 is large; PR 2 can be small only if PR 1 also absorbs nine behaviour differences** that Dropbox would
   otherwise spread through the page (section 7.3). PR 2 is then the adapter, one redirect page, tests, a fake,
   tips, the privacy text, and about ten lines elsewhere.
10. **Nothing learned about Drive is assumed of another system.** The contract makes each one answer the same
    questions: access with no connection, every limit and whose allowance it is, names, ids, tokens. "Unknown" is an
    allowed answer and a missing one is not (section 2.6).
11. **Three honest gaps on Dropbox** (section 4.9): nobody reads a Dropbox study without connecting a Dropbox
    account; Dropbox never gives the SHA-256 the page keys images by, so an image has no identity until its
    bytes have been read once; and the page cannot fix link sharing there for the owner, it can only say what to
    change.

## 1. Where the code stands

What is right today, and stays:

- `remote` in `web/storage/drive.js:342-903` is already storage-neutral in shape: `label`, `short`, `logo`,
  `words`, `sharing`, `parse`, `source`, `owns`, `cite`, `locate`, the reads, `writer`.
- Outcomes are neutral: `web/storage/outcomes.js` answers `ok | missing | denied | changed | unknown`, and
  `req/checks/store-matrix` proves every caller handles each.
- Most modules take `remote` as an argument (`studyPlace(remote, ...)`, `truthTagger({remote})`,
  `studyMenu({remote})`), so handing them a different store is a wiring change.
- The requirements already expect it: `req/shell/image/address` says "No id of the store is ever in an address:
  other stores will come".

What leaks, which the existing check `google-drive-in-one-file` cannot see (each verified; the full list is
appendix A):

- **Drive's wire format outside drive.js.** `web/shell/members.js:37` builds `files/<id>?fields=id` and reads
  status 200. `web/shell/study_directory.js:98,103,125` builds `files?q=...` and reads 403 and 404.
  `web/shell/image_dialog.js:369,380` and `web/shell/study_menu.js:89` send those through `remote.batched`.
- **Drive's permission model in Study Setup.** `web/study-management/setup_sharing.js:54-55,83-90,110,122-126`
  holds Drive's role names (`organizer`, `fileOrganizer`, `writer`), its permission types (`anyone`, `user`,
  `group`) and the words of Drive's Share dialog ("Restricted", "Anyone with the link", "Content manager").
- **Drive's behaviour as a constant of the page.** The 15-minute wait: `web/storage/drive_throttle.js:7`,
  `web/shell/status_line.js:31` ("busy for about 15 minutes"), `web/index.html:244` ("15:00"). The per-file
  permission: `outcomes.js:9` (`unpermitted`, `not-picked`), `status_line.js:9,27-28` (the Allow button),
  `truth_tagger.js:34` and `data_mode.js:94` ("tick that box").
- **Drive's field names in neutral modules.** `sha256Checksum` in `web/models/truth_folders.js:18,128`,
  `web/storage/image_areas.js:150`, `web/study-management/data_mode.js:830`. `keepForever` in
  `truth_folders.js:127,150`.
- **Drive's logo geometry in markup.** `viewBox="0 0 24 21"` beside `#remote-logo` in `web/index.html:280`,
  `web/setup.html:247`, `web/study/shell.js:205`, `web/study-management/setup.js:91`,
  `web/study-management/images_list.js:82`.
- **A second link parser.** `dev/tools/build/build.py:107` matches `/folders/([\w-]+)` to write each study's
  root id into `studies.json`.
- **Storage inside the identity file.** `web/shell/account.js` holds Drive's scopes (32-34), Drive's picker
  (75-119), the settings file's Drive calls (36-38, 229-301) and imports four names from `drive.js` (11).
- **One global of everything.** One cache and one `whose` (`storage.js:47-58`), one throttle clock
  (`drive_throttle.js`), one status-bar server `"store"` (`shell.js:205`, `setup.js:91`), one log name
  (`shell.js:181`), one `remote.label` in 63 sentences.

The check's known gaps, confirmed: it exempts `account.js` whole; `drive_throttle.js` and every `from
"./drive.js"` pass only because a `/` follows or precedes the word; it scans no `.d.ts`, `.json` or `.svg`
(`web/study/study_contract.d.ts:134,153` says `"drive" | "local"`, `web/storage/study_layout.json:12` says
`["drive"]`, the three `sharing-*.svg` name Drive); and it matches names, not idioms.

## 2. The target shape

### 2.1 The contract

One file of types, `web/storage/store_contract.d.ts`, holds what `drive.js` owns today for everyone
(`StoreFile`, `ListedFile`, `StoreItem`, `NamedEntry`, `StoreSource`, `StoreError`, `Access`, `Written`,
`ReadOutcome`, `WriteOutcome`, `StoreWatch`) and the contract below. 19 files import from `drive.js` today,
nearly all for those types; they import them from the contract instead.

```ts
interface StoreSystem {
  // what it is called, and drawn as
  kind: string;                    // "drive": a source's kind, and the stem of every key and cache path kept for it
  label: string; short: string;    // "Google Drive", "Drive"
  logo: { id: string; symbol: Markup; box: [number, number] };   // the page sizes every use from box
  words: StoreWords;               // every sentence that names the system or one of its windows (2.2)

  // links
  parse(link: string): { kind: "file" | "folder"; id: string } | null;
  linkOf(kind: "file" | "folder", id: string): string;

  // who reads and writes it
  connection: { via: string; scopes: string[] } | OwnConnection;  // rides on an identity, or its own (3.1)
  anonymous: null | { ready: boolean };   // reading with no connection; null where the system has none

  // reads: each answers a Pending<ReadOutcome<T>>
  file(id, name?, onStart?, onChunk?): StoreFile | StoreFolderLink;
  guessed(id, name): StoreFile;    head(id, n, signal?): ArrayBuffer;
  list(folder, accept): ListedFile[];   all(folder, { pictures? }): StoreItem[];
  named(folder, names): NamedEntry[];   namedIn(asks: { folder; names }[], ids?): { named: (NamedEntry[] | Refusal)[]; readable: (boolean | null)[] };
  name(id): string;   names(ids): (string | null)[];   parent(id): string | null;
  check(id): string | null;        // the system's own checksum of the file, opaque (2.5)
  readable(ids): (boolean | null)[];    // may whoever is connected read each
  writable(ids): (boolean | null)[];    // may they add files to each
  open(id): boolean | null;        // is it read with no connection
  sharing(id): Sharing;            // who it is shared with, in the page's own terms (2.4)
  picture(item): string | (() => Promise<Blob>) | null;   // a small picture: a link, a fetch, or none

  // writes: the same outcomes
  writer(connection): {
    access(id): Access;  accessOf(ids, known?): Access[];
    create(parent, name, blob): Written;  folder(parent, name): string;
    replace(id, blob, { keep? }): Written;   // keep: ask the system to keep the replaced version for good
    ours(id): boolean;  trash(id): void;  together(ids): void;
    openByLink(id): void;  closeLink(id, grant): void;   // absent where can.fixSharing is false
  };

  // what it can and cannot do; the page asks here, never by kind
  can: { fixSharing: boolean; grantPerFile: boolean; keepVersions: boolean; bin: boolean };
  checksum: { of(bytes: ArrayBuffer): Promise<string>; isSha256: boolean };
  facts: StoreFacts;               // its answers to the questions every system must answer (2.6)

  // what it tells the page
  watched(watch: StoreWatch): void;               // each request, for the status bar
  tells(fn: (kind: StoreKind, v) => void): void;  told(): Promise<void>;   // each request, for the log
  received(): number;                             // bytes its answers brought
  classify(e: unknown): Refusal;                  // its own errors as the page's outcomes, kind stamped on

  // what a document records of where an image is
  source(id, more?): StoreSource;  cite(src): Record<string, string>;  locate(src): Record<string, string>;
}
```

What changes against today's `remote`, and why each must change before a second system:

| Today | Contract | Why |
|---|---|---|
| `batched(calls)`, `batch(calls)`, `namedQuery`, `namedEntries` | `namedIn(asks)`, `readable(ids)` | Callers write Drive request paths and read Drive status codes. Dropbox has no general batch endpoint. |
| `permissions(id)` returning Drive's rows | `sharing(id)` returning `Sharing` | Section 2.4. |
| `checksum(id)` meaning SHA-256 | `check(id)` and `checksum.of` | Section 2.5. |
| `preview: string` | `picture(item)` | Dropbox's thumbnail is a request that carries a token; it cannot be an `<img src>`. |
| `share`, `unshare(id, permissionId)` | `openByLink`, `closeLink`, behind `can.fixSharing` | A system may not let the page change sharing. |
| `mark(id, properties)` | dropped | No caller outside `storage.js` (verified by grep). |
| `canWrite`, `publicly` | `writable`, `open` | Renamed for what they answer; `publicly` is Drive's "the site's key reads it". |
| `ready`, `words.unready`, `words.noKey` | `anonymous.ready` and words | "Ready" today means "the site has a Google API key". |
| `study(manifest)`, `owns(src)` | the registry's `ofStudy`, `ofSource` | They choose a system; a system cannot choose itself. |
| `indexed(images)` and the cellSens pairing (`drive.js:557-587`) | moves to the layer | It is the image format's logic over `list` and `file`, not Drive's. |
| `use(signIn)` | `connection` | Section 3. |
| `fetchOnline`, `everyPage`, `multipart`, `touches` exported | `fetchOnline` moves to `web/storage/fetch_online.js`; the rest stay private to Drive | Only `account.js` imports them, for the settings file, which gets a file of its own (3.1). |

`Refusal` gains `system: string` (the kind). `DeniedWhy` keeps `unpermitted` and `not-picked` as outcomes only a
system with `can.grantPerFile` produces; the words for them come from that system.

### 2.2 Words

Every sentence that names the system, one of its windows, or something only it does, comes from `words`. The
page's own sentences take the system's `label` or `short` as today. The groups, with today's home:

| Group | Today |
|---|---|
| link box: `hint(signed)`, `placeholder`, `folderLink`, `notLink` | `drive.js:856-862` |
| no anonymous reading: `unready`, `noKey` | `drive.js:863-864` |
| throttle: `throttling`, `throttled`, `busy` | `drive.js:865,869`; `status_line.js:31` |
| save refused: `signedOut`, `notPicked`, `unpermitted`, `allow` | `drive.js:867-868`; `status_line.js:27`; `truth_tagger.js:34`; `data_mode.js:94` |
| sharing: `check`, `open`, `refused`, `pictures`, `general`, `levels` | `drive.js:872-881`; `setup_sharing.js:122-126` |
| not shared: `notOpen` | `sources.js:86` |
| network: `countedAs` | `status_resources.js:149` |
| connection: `reconnect`, `flickerWhy`, `window`, `guide`, `kept`, `keptLabel` | `account.js:48-74,116-128,131,517` |
| log: `logHelp` | `account.js:62,69,118` |

### 2.3 The registry, and how an id reaches its system

`web/storage/systems.js` exports `systems`. Its list of systems is one line in a file of its own,
`web/storage/systems/list.js` (`export const SYSTEMS = [drive];`), which is the one line PR 2 adds to and the
one file a test replaces.

| Question | Answer | Used by |
|---|---|---|
| `systems.ofLink(text)` | the first system whose `parse` takes it, with the parsed ref | a study's `root`, the viewer's link box, Study Request, Folders & sources |
| `systems.ofStudy(manifest)` | `ofLink(manifest.root)`'s system; null for a rootless study | `studyPlace`, the switcher, offline, the build's list |
| `systems.ofSource(src)` | the system whose kind is `src.kind` | every `remote.owns(...)` today (16 places) |
| `systems.ofKept(entry)` | `entry.kind`'s system; the first system where the entry has no kind | recents, kept images, the last link |
| `systems.all` | every system, in order | logos in the sprite, status-bar servers, Storage tab labels |
| `systems.store(system)` | that system's caching layer, one per kind | everything that reads or writes |

`storage.js` stops exporting a `store`. It exports `layer(system, connection)`, which builds what `store` is
today for one system: its own `kept`, `flying`, `holds`, `whose`. `systems.store` keeps one per kind. A study's
place carries its store (`place.store`), and an image's is `systems.store(systems.ofSource(source))`. No module
holds "the store": the nine singleton imports (`shell.js:36`, `setup.js:13`, `image_dialog.js:8`,
`load_box.js:7`, `status_resources.js:6`, `analysis_box.js:9`, `idle_tip_pictures.js:8`, `members_view.js:6`,
`kept_images.js:6`) go, and the import-boundary check keeps them gone.

Where each kind of id lives, and how its system is known:

| Kept thing | Where | Holds | Its system is known by | Migration |
|---|---|---|---|---|
| A study's root | `study.json` `root` | a link | `ofLink` | none |
| Folders, index entries, marks' `file`, previews and summaries ids | the study's settings and index files | bare ids | the study's root: one study, one system | none |
| The study list | `studies.json`, built | today a Drive id; the link instead | `ofLink` in the page; the build's regex goes | none: built each release |
| An open image | `st.source` | `{kind, id, name, folder}` | `kind` | none: `"drive"` today |
| A model's record of its image | the model file | `source`, `drive_id`, `url` from `locate`, `cite` | the field names are the system's | none; the lab reads `drive_id` (`lab/fetch.py:33`) |
| Kept images, previews, thumbnails | Cache Storage, paths `drive-image/`, `drive-previews/`, `drive-thumb/` + id | bytes | the path stem is `<kind>-` | none |
| Recents | `rauntruth-drive-recent` | `{id, name, path, study, at}` | new entries add `kind`; without, `ofKept` | none; a device on an older page ignores the new field |
| Last pasted link | `rauntruth-drive-link` | a link | `ofLink` | none |
| Throttle clock | `rauntruth-drive-throttled-until` | a time | the key is `rauntruth-<kind>-throttled-until` | none |
| The kept index, the directory | `rauntruth-study-index`, `rauntruth-study-directory` | by root id, by study id | the study | none |
| Remembered file ids, roles, members | `rauntruth-google-sign-in` `learned` | by study | they are learned through a connection, and kept with it (3.1) | none for Drive |
| The cache of the visit | `storage.js` `kept` | by read and id | one map per system | n/a |
| The log | `rauntruth-log` | `store.*` codes and a store name | each entry carries its store's short name | older entries keep the page-wide name they were written with |
| An image's address | `#<sha>` | no store id | n/a | none |

Four key names keep the word "drive" (`rauntruth-drive-link`, `-recent`, `-autosave`, and the derived throttle
key) because users' state lives under them. They are the existing check's one allowed form, a constant alone on
its line, and stay so.

Two systems in one session then need nothing special. The switcher asks each system for the roots that are its
own. A file loaded from one system with a study of another works because the file's source names its system and
the study's place names its own; "an image of this study" becomes "its source's system is the study's and the
study's index holds it", where today it is `remote.owns(source)`.

### 2.4 Sharing, in the page's terms

```ts
type Sharing = {
  link: null | { edits: boolean; grant: string };   // grant: what takes the link off
  people: { email: string | null; name: string | null; edits: boolean; role: string }[];
};
```

Built in the first stage. `setup_sharing.js`'s rules (`corrections`, `holders`) read this, not Drive's rows: they
only ever ask whether someone may edit, so a yes or no replaces a scale of levels, and `role` is what the system
calls it, only shown. The names the page shows for general access ("Restricted") come from the system's
`sharing.general`, and the three pictures of Drive's Share dialog are beside the Drive system.

### 2.5 Checksums: two jobs that Drive happens to do with one number

The page uses a file's SHA-256 for two different things:

- **Identity.** Marks are keyed by the image's SHA-256 (`study_root.js:5`), the address is `#<sha>`, a model
  names its image by `sha256`, the lab keys by it (`lab/fetch.py:206`). This must be the SHA-256 of the bytes,
  on every system.
- **Freshness.** "Is the copy on this device the file the store holds now" (`storage.js:238-239`), "did the
  previews file change" (`study_root.js:845`), "what did my save write" (`Written.sha256Checksum`).

Drive gives SHA-256 in every listing, so one field serves both. The contract separates them: `check` is whatever
the system gives cheaply, compared only with `system.checksum.of(bytes)` or with itself; an image's `sha` is
always SHA-256. Where `checksum.isSha256` is true (Drive) the layer uses `check` as `sha`, as today, with no
extra read. Where it is false the layer computes `sha` from bytes it already has and never asks for a download
to get it. `ListedFile`, `StoreItem`, `NamedEntry` and `Written` carry `check` beside `sha`; `sha256Checksum`
leaves the three neutral modules that read it.

### 2.6 The questions every system must answer

Much of the page rests on what was learned about Drive. None of it may be assumed of another system. So the
contract has a required part, `facts`, that answers each question below, and a system that leaves one out does
not pass the type check. The page reads its behaviour from the answers; nothing outside `facts` holds a Drive
number.

```ts
type Fact<T> = { is: T; from: string; on: string }          // from: a document's address or "measured"; on: the date
             | { unknown: string; assume: T; };             // what is not known, and the cautious value used meanwhile
type Mode = "connected" | "anonymous";
type Doing = "list" | "read" | "write";
type Limit = {
  counts: "site" | "account" | "link-owner" | "folder" | null;  // whose allowance it uses up; null: not limited
  told: "status" | "silent";                                    // does the refusal say it is one
  wait: { fixed: number } | "told" | "growing";                 // how long, or who says
  holds: Doing[];                                               // what stops meanwhile: never more than is refused
};
```

`unknown` is a real answer, and the only honest one for much of this. It must carry the cautious value used in
its place, so an unknown never turns silently into Drive's behaviour, and the contract test prints every unknown
so the list stays in sight.

| Question | Google Drive, as the page has it today | Dropbox |
|---|---|---|
| **Access with no connection** | | |
| Can it list, read, show pictures, write? | list, read and pictures, of what is shared by link; never write | none (4.8); a plain link download is unknown (S6) |
| With whose credential? | the site's API key | none |
| Does a connected person fall back to it? | never (`req/shell/drive/credentials`) | n/a |
| **Limits, per mode and per kind of request** | | |
| Whose allowance do listings use up? | signed in: the site's and the account's, each per minute. Signed out: the site's; whether it is also per visitor is unknown | the connected account's; not shared with other visitors, nor with other apps |
| Whose do downloads use up? | the same, and a silent refusal of a burst of downloads, measured; whose allowance that one is, is unknown, and so is whether signing in lifts it | the account's, **and the link owner's daily traffic**: 20 GB a day on a Basic account (and 100,000 downloads), 1 TB or 4 TB on paid ones. Past it all the owner's links stop for 24 hours. Whether a download by a member, or through the API, counts is unknown |
| Whose do writes use up? | the site's and the account's, per minute; 750 GB a day for an account | the account's, **and the shared folder's**: too many writes at once to one folder are refused, other people's writes included |
| How is a refusal told? | 403 with a reason, or 429; downloads also silently | 429, its reason `too_many_requests` or `too_many_write_operations` |
| How long to wait? | not said; the page waits 15 minutes for a silent one | said in `Retry-After`, which a page cannot read; in the body, `retry_after` in seconds (documented). Zero for `too_many_write_operations`: just try again. Asking again too soon counts against the limit |
| What must stop meanwhile? | the page stops every call of its dialog, and downloads elsewhere | after `too_many_requests`, everything of that account; after `too_many_write_operations`, only the writes; after the link owner's limit, only that study's downloads |
| **Volume** | | |
| How many requests at once? | 6 reads (`AT_ONCE`), 4 pictures; no trouble met | unknown; assume 6 reads, and **one write at a time to a folder** |
| Many asks in one request? | yes, 100 | no general one |
| Largest upload in one request? | well above what the page writes | 150 MiB for the upload-session routes; for `upload` itself not stated in the SDK's types: assume the same |
| **Connection** | | |
| How long does a token last, and is a click needed for a new one? | an hour; yes | four hours in the documents' examples; yes, unless a refresh token is kept (9.9) |
| How many people may connect? | 100 new ones until Google verifies the site | 50, then two weeks to apply for approval; 500 at most before it (4.9) |
| **Names and files** | | |
| Can a folder hold two files of one name? | yes; the page warns of it | no: a write meets a conflict |
| Do names that differ only in case differ? | yes | no: paths are compared in lower case |
| Does an id survive a rename or a move? | yes | yes; not from one shared folder to another (section 8) |
| Is an id the same for every reader? | yes | yes, but for the shared folder itself (section 8) |
| Is a write seen at once by the next listing? | assumed so; never measured | unknown; assume not: use what the write answered |
| Can a write refuse a file changed since it was read? | no | yes, by `rev` |
| Checksum, versions, bin, grants, fixing of sharing | the flags of `can`, and `checksum` | the same |

What follows from the limits' answers:

- **The clock is per allowance, not per system.** Its key is the system, the mode and whose allowance ran out. A
  Dropbox write refused for its folder does not stop reading; one study owner's exhausted traffic does not stop
  another's study; a wait met signed out need not hold a person who then signs in. Drive's `facts` keep one
  clock for both modes in PR 1, as today, since whether signing in lifts the wait is unknown (question 32).
- **A study can run out for everyone through its owner's plan.** A lab with a Basic Dropbox account and 40 MB
  images serves about 500 image downloads a day in all, if API downloads count. Drive has shown nothing like it.
  It must be said to a study's owner when they set one up, and is spike S9.
- **Saving is written one at a time per folder** where a system says so. Today a save may send several files
  together, which is what Dropbox refuses.

**A defect found on the way, in today's Drive code.** Google names a limit in four ways, and the page knows two.
`drive.js:441` looks for `rateLimitExceeded` and `downloadQuotaExceeded`; `userRateLimitExceeded` and
`dailyLimitExceeded` do not match it, and only downloads look at all. A listing or a save that Google refuses
with such a 403 is told as "denied": the person is told they may not, where the truth is "not now", which
`req/shell/drive/outcomes` forbids. Read from the code and Google's error list, not yet reproduced. It is a bug
fix of its own, test first, before PR 1, so that PR 1 still changes no behaviour (question 33). Fixed in #1886.

## 3. Identity and storage connections

### 3.1 The split of account.js

| New home | Takes from `account.js` |
|---|---|
| `web/shell/account.js` (generic) | Who is signed in and its menu (`show`, 304-324). The settings that follow the user: `here`, `apply`, `save`, `sync`, `inTurn`, `changed`, `noted` (183-198, 272-302, 486-505). The waiters and the overlay's wiring (409-456). The contract of an identity provider and of a connection. |
| `web/shell/identity/google.js` | Google's script and token client (31, 326-348), the account's details (35, 337), the sign-in guide's Google steps (52-68), the "G" (45), the window's words (48-51), `kind: "google"`, the sign-in words (510-515), tip 24. |
| `web/shell/google_settings.js` | The settings file in Google's hidden app folder (36-38, 229-271) and its scope, `drive.appdata`. It goes with the Google sign-in and is given no study, folder or system (decided by the owner on 2026-12-30). |
| `web/storage/systems/drive.js` | Drive's scopes (32-34) as `connection.scopes`.  The picker and its guide (75-119, 525-529) behind `can.grantPerFile`. The guide's two Drive steps (69-72). The flicker's three lines (124-128). `writes()` (555). Tip 29. |

An identity provider gives: `kind`, `logo`, `words`, `signIn()`, `signOut()`, `user()`, and `tokenFor(scopes)`,
which makes a `Connection`. A connection is what `StoreSignIn` and `StoreAccount` are today, made whole:

```ts
interface Connection {
  system: string;                       // the kind it connects
  connected(): boolean;                 // someone is; their token may have run out
  who(): string | null;                 // the account's email, in that system
  token(): string | null;               // while it lasts
  forRead(): Promise<string | null>;    // for work the person waits on: renews in their click, or asks through the overlay
  whenBack(what: string): Promise<string | null>;   // for work in the background: waits, asks nothing
  renew(): boolean;                     // in a click that will read this system
  refused(): void;                      // the system refused the token
  grants(scope: string): boolean;
  learned(name: string): unknown;  learn(name: string, value: unknown): void;   // kept until disconnected
  disconnect(): void;
}
```

Drive's connection is `google.tokenFor(drive.connection.scopes)`. The token, the popup and where it is kept
(`rauntruth-google-sign-in`) are unchanged, so nothing changes for a user. The settings file uses the same Drive API, in a
hidden folder and under a scope of its own, but is no part of the Drive system: it has a file of its own beside
the sign-in, so no system a study uses can carry the settings with it. A system with its own connection (Dropbox) implements
`Connection` itself and keeps its token under its own key.

What stays Google-named after PR 1, and why:

- `web/shell/identity/google.js`: it is the Google sign-in.
- `web/storage/systems/drive.js`, its three pictures and the six guide screenshots under `web/guide-shots/`.
- `web/config.js`, `web/globals.d.ts` and `dev/tools/build/build.py`: the deploy's `google: {apiKey, clientId}`.
  Named in the checks' data as the deploy's settings.
- `web/www/privacy.html`, `terms.html`, `index.html`: prose that tells people which companies receive what. It
  must name them.
- Requirement ids `req/shell/drive/*` and `req/shell/data/drive-access`: identifiers that 100 or more comments
  and tests cite. Renaming them is a diff of thousands of lines that changes nothing a user or a reader of the
  code gains. The check allows `req/...drive...` ids by an explicit pattern, where today they pass by an
  accident of a lookaround.
- The four browser keys named in 2.3.
- The tests' world API (`w.driveCalls()`, `w.googleAsked()`, ...) and `web-tests/fakes/google_*.mjs`: they are
  the Drive and Google fakes.

### 3.2 The token rule, and attribution

Today four things break the rule, each verified:

- `account.js:356-357` (`fresh`): a token counts as stale unless it holds the Drive scopes, whatever the click
  is about to read.
- `account.js:468`: opening the page with a run-out token raises the overlay at once, "the page's start needs
  Drive", whatever study is on show.
- `load_box.js:178,183`: the clicks renew `signIn`, not the connection of the store they are about to read.
- `study_menu.js:77` and `storage.js:238,241`: one throttle clock holds back every read.

The rule as built: `forRead`, `renew` and `refused` exist only on a connection, and a connection is reached only
through a system (`systems.store(system).connection`). The account itself has no `renew`.

| Event | Which system | Token asked or renewed | Logo | Words |
|---|---|---|---|---|
| The page opens on a study | the study's | that system's, if a connection is there and its token ran out | its connection's | its `words.reconnect` |
| The page opens on a rootless study | none | none | none | none |
| The switcher lists studies | each listed study's | each system's own, only one already connected; a system not connected is not asked | none | "as <short> last said", per system |
| A click opens Open Image, or a recent image | the study's; a recent's own | that one, renewed early in the click as today | n/a | n/a |
| A read meets a refused token | the read's (`refusal.system`) | that one; the request goes once more | n/a | n/a |
| The overlay | every system whose connection shown work waits on | one button each; a click asks only its own | each button its own | each its own `reconnect` |
| "Why the flicker?" | the system whose window just renewed | n/a | n/a | its `flickerWhy` |
| A guide before an outside window | the system, or the identity, whose window it is | n/a | n/a | its `guide` |
| A download is throttled | the download's | none | its logo on the notice | its `throttling`; the clock is that allowance's, and holds only what it refused (2.6) |
| Offline | none | none are asked: a window could not open | the page's own mark | the page's own; "kept on this device" names no system |
| A request in flight (status bar) | the request's | n/a | its chip: `servers[kind]` | its label, and what is read |
| A save fails (status line) | `refusal.system` | n/a | n/a | that system's `signedOut`, `unpermitted`, `busy`; the page's own for the rest |
| The Allow button | a system with `can.grantPerFile` | its connection asks again with consent | n/a | its `allow` |
| Saving over another's file | the same | none; its picker opens | n/a | its picker guide |
| A setting that follows the user changes | none: the identity's settings file | the identity's, in the click, as today | n/a | n/a |
| The settings sync in the background | the same | waits through `whenBack`; never raises the overlay | n/a | n/a |
| The log | the request's | n/a | n/a | "<short>: listed the folder ...", per entry |
| The network's breakdown | each | n/a | n/a | a row per system: its label and `countedAs` |
| Storage tab and Settings labels | every system | n/a | n/a | "Auto-save images from <names>", names being every system's label |
| Sign out | the identity, and the connections that ride on it | n/a | n/a | an own connection stays until disconnected |

The last-but-one row keeps PR 1 free of text changes: with one system the sentence reads as it does now.

## 4. Dropbox, where it really differs

Sources are in section 12. "SDK" is the unpacked `dropbox` package, version 10.66.0.

### 4.1 Connection: code flow with PKCE, in a popup

- The page opens
  `https://www.dropbox.com/oauth2/authorize?response_type=code&code_challenge=...&code_challenge_method=S256&client_id=...&redirect_uri=...`
  in a popup, in the person's click. Dropbox redirects the popup to a page of the site's own, which sends the
  code over a `BroadcastChannel` and closes. **Not through `window.opener`:** Dropbox's sign-in page answers
  `cross-origin-opener-policy: same-origin-allow-popups`, which cuts it, and the page then reads the window as
  closed while it is open (both seen in Chromium, 2026-12-30, on a stand-in with that header; Firefox and WebKit
  not tried). So the page cannot tell that a person closed the window: its overlay stays until a code comes or
  the person presses again. The code carries a `state` the page made, and one it did not make is ignored. The page then posts the code and its verifier to
  `https://api.dropboxapi.com/oauth2/token`. That endpoint answers a CORS preflight
  from rauntruth.com (measured).
- The redirect URI must be registered exactly (OAuth guide: "register the exact redirect URI(s)"). It is a new
  static file, `web/connected.html`, served under the build's tree.
- A run-out token: "If your token is expired, but the user is signed into Dropbox and their approval is still
  valid, the redirects will not require end-user input" (OAuth guide). So renewing is the same motion as
  Google's today: a window that opens in a click and closes by itself. It needs the flicker notice, in Dropbox's
  words.
- How long a token lasts is "returned by the /oauth2/token endpoint ... generally long enough for a reasonable
  web session". The figure is not in the guide; the adapter reads `expires_in`.
- A refused token is HTTP 401 (error-handling guide), with `expired_access_token`, `invalid_access_token` or
  `missing_scope` (SDK `auth.AuthError`).
- The token is kept under a key of the system's own, `rauntruth-dropbox-connection`, on this device only. It is
  never among the settings that follow the user.

### 4.2 Access type and scopes

- **Full Dropbox**, not App folder. App folder reaches only `/Apps/<app>` (OAuth guide), and a lab's study
  folder is "pre-existing content".
- Scopes, each from the SDK's route table (`lib/routes.js`): `account_info.read` (`users/get_current_account`:
  the account's email), `files.metadata.read` (`list_folder`, `get_metadata`), `files.content.read` (`download`,
  `get_thumbnail_v2`), `files.content.write` (`upload`, `create_folder_v2`, `delete_v2`), `sharing.read`
  (`get_shared_link_metadata`, `get_shared_link_file`, `list_folder_members`). `sharing.write` only if the owner
  wants the Fix button there (question 9.14).
- Dropbox has nothing like Drive's `drive.file`: a token with `files.content.write` may change any file the
  account can. `can.grantPerFile` is false, so there is no picker, no Allow, no `unpermitted` and no
  `not-picked` on Dropbox. The page's own rule (change only what it made) cannot lean on the store there: see
  4.6.

### 4.3 Links, ids and paths

- A study's root is a Dropbox shared link to a folder. The API reads through it: `list_folder` takes
  `shared_link` with `path` relative to the link's root, "Only non-recursive mode is supported for shared link"
  (SDK `files.ListFolderArg`); `sharing/get_shared_link_file` downloads a file in it by `url` and `path` (SDK
  `files.SharedLinkFileInfo`).
- Files and folders have ids (`FileMetadata.id`, `FolderMetadata.id`), and `list_folder`, `download` and
  `upload` type their path as "path or id" (`PathROrId`, `ReadPath`, `WritePathOrId`). The SDK's only example of
  the form is `"id:a4ayc_80_OEAAAAAAAAAYa"`. Whether an upload may address `<folder id>/<name>` is not stated in
  the types: spike S2.
- Through a shared link there are no usable ids for writing: `upload`'s `CommitInfo` has no `shared_link` field.
  A person who writes must be a member of the shared folder and have it in their Dropbox; `path_lower` "will be
  null if the file or folder is not mounted" (SDK `files.Metadata`). What a member who has not added the folder
  can do is spike S3.
- **A reader who has only the link cannot open a file by its id.** `get_shared_link_file` and
  `get_shared_link_metadata` take the link's `url` and a `path` in it ("A relative path should be used"), never an
  id (SDK `sharing.GetSharedLinkMetadataArg`). A study's settings and index files name everything by bare id. So
  for such a reader the adapter must turn an id into a path under the root, which it can learn only by listing
  the folders through the link. That works if an entry has the same id for the owner, for a member and through
  the link, which the SDK does not say: spike S8, the most important one. If the ids differ, a Dropbox study's
  files must hold paths relative to the root, and the contract gains a pair, `stored(root, id)` and
  `fromStored(root, id)`, that Drive answers with the id itself and `study_root.js` calls wherever it writes or
  reads one. That is a change outside the adapter, so it belongs to PR 1.
- So a Dropbox id as the page holds it is opaque text that may contain `:` and `/`. The page must treat every id
  so. Today only `parse` assumes a shape (`[\w-]{10,}`, `drive.js:414-416`), and the build (`build.py:107`).
- `parent(id)`: Dropbox names no parent; the adapter cuts it from the path. Through a link it answers null above
  the link's root, which the viewer already says in words (`browser.js:61`).

### 4.4 Listings, paging, batches

- `list_folder` answers `entries`, `cursor`, `has_more`; more through `list_folder/continue` (SDK
  `files.ListFolderResult`). It is inside the adapter, as `nextPageToken` is inside Drive's.
- It cannot search a folder by name, and there is no general batch endpoint in the SDK's routes. So
  `named(folder, names)` is `get_metadata` per name or one listing filtered, and `namedIn` and `readable` are
  one request per folder or root, a few at a time (`AT_ONCE`). Where Drive sends one request for the switcher,
  Dropbox sends one per Dropbox study. Each is a network call to approve (9.8).
- A file has no creation time (`client_modified`, `server_modified` only). `ListedFile.created` is already `Date
  | null`.
- Who last changed a file is an account id (`FileSharingInfo.modified_by`), a second request to turn into a
  name. `NamedEntry.by` is already nullable; the adapter answers null.

### 4.5 Writing, and a change made elsewhere

- `upload` takes `mode`: `add`, `overwrite`, or `update` with the `rev` the page last saw, which "will cause the
  file ... to be overwritten if the given rev matches the existing file's current rev" (SDK
  `files.WriteModeUpdate`). On a mismatch with `autorename` off it answers a `conflict` (SDK
  `files.WriteError`), HTTP 409 (error-handling guide).
- That is better than Drive, where the page reads afresh and then writes, and "an edit that lands between a
  save's own read and its write is still lost" (#1882's own note). The contract lets a system take it:
  `replace(id, blob, { over: check })` answers the existing `changed` outcome when the file is no longer the one
  read. Drive ignores `over`. This is new behaviour on one system; it is the owner's call whether PR 2 uses it
  (9.15).
- Since #1891 (2026-12-30) the page writes first and checks after, in `chained_saves.js`: it compares the file's
  version number before and after, and reads the file's past versions only where another save came between. That
  leaves Dropbox's pull request two things to settle, each with a test:
  - Dropbox gives a file a `rev` and no version number, and the check takes a missing number to mean that nobody
    else saved. So Dropbox must write with `update` and the `rev`, or read the past versions after every save;
    left as it is, one person's save could undo another's unseen.
  - A save cut short is noted on the device by its file's id alone, and finished as any study next opens. The note
    must name its system too, or a Dropbox study would ask Dropbox for a Drive file, find nothing and drop it.
- `replace`'s `keep` (Drive's `keepRevisionForever`, used for models at `truth_folders.js:127,150`): Dropbox has
  revisions (`list_revisions`, `restore`) but no request to keep one for good. `can.keepVersions` is false; how
  long Dropbox keeps a version is not in the SDK and depends on the account's plan (unverified). The sentence
  "Theirs stays in <short>'s version history" (`analysis_box.js:463`) is then true only for as long as that.
- `delete_v2` is Dropbox's bin: the answer is the item's metadata, and `list_folder` leaves deleted entries out
  unless asked (`include_deleted`). A deleted id answers `not_found`. There is no "trashed but still answering
  by id" state, so Drive's `binned` cases (S5, S8, S9 of the store matrix) do not arise: those cells are "not
  applicable" for Dropbox, by `can.bin`.

### 4.6 "Ours": the page changes only what it made

On Drive the page marks its files with a private property (`appProperties`, `drive.js:81`) and Drive itself
refuses a change to another's file. Dropbox offers custom properties only through templates
(`file_properties/templates/add_for_user`, scope `files.metadata.write`), a heavier thing, one more scope and
several more calls. The owner decided against any constraint of the kind on Dropbox (9.13): the page changes only
the files it means to change.

### 4.7 Checksums

`content_hash` is "A hash of the file content" (SDK `files.FileMetadata`): the SHA-256 of the concatenated
SHA-256s of the file's 4 MiB blocks (SDK `src/content-hasher.js`: `BLOCK_SIZE = 4 * 1024 * 1024`). It is never
the file's SHA-256, not even for a small file. What follows, by section 2.5:

- Freshness works unchanged: `check` is `content_hash`, and `checksum.of` is about 15 lines over `crypto.subtle`.
- **Identity does not come for free.** On Drive, Study Setup builds the index with every image's SHA-256 from
  the listing, downloading nothing. On Dropbox an image has no `sha` until someone's page has had its bytes.
  Until then it has no address, no marks, and no model or lock tag in Open Image. The page already draws an
  image whose `sha` is null (Drive gives none for some files; the tests' `driveWithoutChecksums`), so nothing
  breaks; it is poorer.
- The fix that costs nothing new: whenever a page has an image's bytes and may write the index (a manager's
  Study Setup making previews, which reads each TIFF anyway), it writes the `sha` it computed into the index.
  Photos (PNG, JPEG) are not read by that pass today. A Setup action that reads every image once to hash it is
  possible, and is a network cost the owner must weigh (9.8).

### 4.8 Pictures, throttling, signed-out reading, people

- **Pictures.** `get_thumbnail_v2` draws `jpg, jpeg, png, tiff, tif, gif, webp, ppm and bmp` up to 20 MB, as
  JPEG, PNG or WebP in fixed sizes (SDK route doc and `files.ThumbnailV2Arg`). It is a request with a token, so
  `picture(item)` answers a fetch, and the cards load a blob. Drive draws a multi-channel TIFF grey, which is
  why the page pictures TIFFs itself; whether Dropbox's are any use is to be looked at in the spike (S5). The
  rule "a TIFF's picture comes from the folder's previews file" stays for both.
- **Throttling.** Drive throttles downloads silently and the page infers it, then waits a fixed 15 minutes.
  Dropbox answers 429; "may include a Retry-After header ... If a Retry-After header is not returned, your app
  should pause briefly before retrying, ideally using an exponential backoff" (error-handling guide). The
  header is not among those exposed to a page (measured). The SDK types the error's body as `auth.RateLimitError {
  reason, retry_after? }`. So the adapter reads the body's `retry_after`, and falls back to a short
  growing wait. Whether a page can read a 429's body across origins is spike S4. Either way the wait is seconds,
  not 15 minutes, and belongs to Dropbox alone.
- **Signed-out reading.** Drive: the site's API key reads what is shared by link. Dropbox: four routes accept
  "app" authentication (`list_folder` with a shared link, `get_thumbnail_v2`, `get_shared_link_file`,
  `get_shared_link_metadata`), and app authentication is the app's key and secret (SDK
  `src/dropbox.js:229-232`). A static page cannot hold a secret (OAuth guide: single-page applications "may be
  unable to keep the client_secret secure"). So `anonymous` is null. A visitor to a Public or Review study on
  Dropbox sees the study's page, its title, stage and description from the build's list, and a button to connect
  Dropbox. Once connected, any Dropbox account reads through the link; it need not be a member. Whether
  Dropbox's plain download link can be fetched by a page is spike S6; if it can, a signed-out visitor could read
  files but still not list a folder.
- **People.** Members come from `sharing/list_folder_members` (`users`, `groups`, `invitees`; each user an
  `email`, a `display_name` and an `access_type` of `owner`, `editor`, `viewer`, `viewer_no_comment`, ...) (SDK
  `sharing.SharedFolderMembers`, `UserInfo`, `AccessLevel`). The link's audience and level are
  `LinkPermissions.effective_audience` and `link_access_level`. They map onto `Sharing` directly. Whether a
  member may add files: `FolderSharingInfo.read_only`, or the folder's `access_type`.
- **Who is "you".** The Dropbox account's email need not be the Google account's. Roles and "(you)" in Study
  Setup follow the connection (`connection.who()`), where today they follow `account.email()`
  (`setup_sharing.js:241`). Authorship written into files (`marks.by`, a model's tagger, `set_by`) stays the
  identity's email. Question 9.11.

### 4.9 The honest gaps

| On Drive | On Dropbox | The page then |
|---|---|---|
| A signed-out visitor reads a Public or Review study | Nobody reads without a Dropbox connection | shows the study's card and "Connect Dropbox to open it" |
| Every image has its SHA-256 from the listing | None, until its bytes were read once | lists the image without address, marks or model tag until then |
| The page fixes link sharing on a Fix press | Possible by API (`sharing.write`), not proposed | says what to change and opens Dropbox, as its "ask" corrections do today |
| Drive refuses a change to a file the page did not make | Dropbox does not | goes by the file's name (4.6) |
| A replaced model is kept for good | Kept as long as the account's plan keeps versions | says so in Dropbox's words |
| One request asks about many studies or folders | One request each | sends a few at a time |
| A binned file still answers by id | It does not | meets it as missing |
| The lab fetches link-shared files with no account | Unverified (S6) | the lab cannot fetch a Dropbox study until it has a transport (7.2) |
| Settings that follow the user | Stay with Google, as settled | unchanged |

Development status: a new Dropbox app "can only be connected to your own account"; with additional users enabled
it links "up to 500 total Dropbox users", and "once your app links 50 Dropbox users, you will have two weeks to
apply for and receive production status approval" (developer guide). Applying needs an app icon, the branding
guidelines met, and a description of how the app uses the API.

## 5. The guard: what lands before Dropbox, in order

Each is written, run, and seen failing on the tree as it is, before the change that makes it pass.

### 5.1 (a) The vocabulary check: `storage-vocabulary-in-its-home`

A coded check in `.claudinite/local/packs/nor-finder/checks/`, replacing the declared
`google-drive-in-one-file`. It is generic: it reads one data file per vocabulary from
`.claudinite/local/packs/nor-finder/storage-vocabularies/`, and a second system gets the same check by adding a
file. A vocabulary:

```json
{ "id": "google-drive",
  "home": ["web/storage/systems/drive.js", "web/storage/systems/drive/", "web-tests/fakes/google_drive*.mjs", "lab/store_drive.py"],
  "names": ["drive"],
  "idioms": ["googleapis\\.com/(upload/|batch/)?drive", "drive\\.google\\.com", "supportsAllDrives", "includeItemsFromAllDrives",
    "in parents", "appDataFolder", "appProperties", "thumbnailLink", "sha256Checksum", "nextPageToken", "pageToken",
    "canAddChildren", "fileOrganizer", "keepRevisionForever", "vnd\\.google-apps", "usp=sharing", "rateLimitExceeded",
    "downloadQuotaExceeded", "Anyone with the link", "auth/drive", "drive_id", "\\[\\\\w-\\]\\{10,\\}"] }
```

and one for the Google identity (`google`, `accounts.google.com`, `gsi/client`, `openidconnect`,
`apis.google.com`; home `web/shell/identity/google.js`, the Drive home, `web/config.js`, `web/globals.d.ts`,
`build.py`).

- **Scope.** `web/**` and `studies/*/web/**` of every text kind (`.js`, `.mjs`, `.d.ts`, `.html`, `.css`,
  `.json`, `.svg`, `.webmanifest`), `lab/**/*.py`, `dev/tools/build/**`. Comments are scanned too: a comment
  that explains Drive's behaviour outside its home is the leak.
- **Not scanned, with the reason in the check's own text:** `web/www/` (disclosure prose must name companies),
  `web/version_history*.md` (history), `web/vendor/`, tests other than fakes (they drive the Drive fake by name;
  see below), `dev/requirements/` (requirements say what each system does).
- **Allowed anywhere, by explicit pattern:** a requirement id (`req/[\w/-]+`), a legacy key as a constant alone
  on its line (as today), "Google Chrome".
- **Crossings.** `storage-vocabulary-crossings.txt` beside the pack's other crossing lists: `path: pattern:
  reason`, one a line. It starts holding every finding of today (so the check lands green and each later commit
  of PR 1 deletes lines), and ends holding only what section 3.1 lists as staying.

What it catches: any Drive or Google name, URL, field, query idiom, scope or error code written outside the
home, in any scanned file kind, comments included. What it cannot catch, and what covers it:

| It cannot see | Why | Covered by |
|---|---|---|
| Words Drive shares with English: bin, trash, owner, writer, reader, Editor, Viewer, Restricted, picker, properties, parents, share | `viewer3d.js` bins voxels, CSS has properties, the page has colour pickers; a static match would be mostly false alarms | (d): what the page says while only the other system is used; and the types, since `Sharing` has no Drive role names |
| A behaviour with no word: a 15-minute wait, a batch of 100, "a 403 on a download means throttled" | It is a number or a branch | (c) the contract test and (d) |
| An id's shape assumed | A regex anywhere | (c) and (d): the made-up system's ids hold `:`, `/`, a space and a non-ASCII letter |
| "drive" the verb and the disk | 25 or more comments say "tests drive it from outside"; the status bar has "a drive icon" | none needed: the check's `names` match is `\bDrive\b` capitalised, plus lower-case `drive` only in a quoted string or beside `google` |
| A misattribution (Dropbox's failure said in Drive's words) | Both words are in their homes | (d) |

False alarms to expect, and their answer: `Google Chrome` (pattern), `"drive" | "local"` in the study contract
(it goes: 6.2), a study's own tip text that names a store (none today).

### 5.2 (b) The import boundary: `storage-system-imported-by-registry`

A declared check: no file but `web/storage/systems/list.js` imports from `web/storage/systems/`, by `import`,
`import()` or a JSDoc `@import` or `import("...")` type; no file but the account's wiring imports from
`web/shell/identity/`; and `web/storage/storage.js` exports no `store`. It fails today on the 19 files that
import `drive.js` (`account.js:11` and `storage.js:12` among them) and the nine that import the singleton.

It catches a module reaching past the contract, and any return of a singleton. It does not catch a neutral
module that behaves in a Drive-shaped way; that is (c) and (d).

### 5.3 (c) The contract test, once per system

`web-tests/store_contract_driver.mjs` already plays every operation of the layer against every change of the
store matrix, under Node, on the Drive fake (215 pairs). It becomes a function of `{system, fake, connection}`
and runs for each registered system. Added to what it asserts, for each system:

- every member of `StoreSystem` is there and of its type; every `words` entry is a non-empty string or function;
- `parse(linkOf(kind, id))` gives back `{kind, id}` for ids the fake made, and `parse` answers null for another
  system's links;
- `classify` stamps the system's kind; every limit the system's `facts` declare is played on its fake, in each mode and for
  each kind of request: the page waits as declared, holds what is declared and nothing else, and never tells it as
  a "no";
- every `Fact` is answered, with its source and date; the unknown ones are printed;
- `checksum.of(bytes)` equals the `check` the system lists for a file of those bytes;
- a cell of the matrix a system cannot meet is named by a `can` flag, never skipped by kind.

It catches an adapter that answers the wrong outcome, lacks a member, or needs a capability the page assumes. It
does not show that the page uses the right system; that is (d).

### 5.4 (d) The site with two systems, each study on one

A study lives in one storage system, and no page serves two (the owner, 2026-12-30). What is tested here is
the site: some of its studies on Drive and others on Dropbox, and that a page of either reaches its own system
alone. The second system is Dropbox, on a fake of its servers (9.4), so this comes with Dropbox's pull request.

One saga per page (`writing-saga-tests`), each checked at every step:

- **Study page, Dropbox only.** Open a Dropbox study, connect, open an image, annotate and save, run its token out
  and reconnect, meet a throttle, go offline and back. At every step: the Drive fake recorded no request
  (`w.driveCalls()`), Google was asked for no token beyond the sign-in's own (`w.googleAsked()`), the page drew
  no Drive logo, and no text or `data-help` on the page holds a word of the Drive vocabulary. The same four for
  the status bar's chips, the overlay, the flicker, the status line, the log's lines and the Storage tab.
- **Study Setup, Dropbox only.** Open Setup, Folders and sources, Images with previews made, People and sharing
  with a correction shown, promote a stage. The same four assertions.
- **The reverse.** The same two walks on a Drive study with Dropbox registered: Dropbox's fake recorded nothing, its
  connection was never asked, none of its words or its logo shows.
- **The study list.** The switcher lists a Drive and a Dropbox study with the Dropbox connection run out: the
  Drive studies list all the same. Choosing a study of the other system loads the page anew.

It catches the wrong system's token, request, logo or word anywhere those walks reach, and every place that
still assumes Drive's shape (the allow button, the 15 minutes, the SHA-256, an id's form). It does not catch a
place the walks do not reach: the explorer (`web-tests/explore/`) gets a Dropbox world for that, as the
`exploring-the-ui` hand-off asks.

### 5.5 (e) PR 1 changes nothing: the proof

- **Unchanged and green:** every page test that reaches the page through the browser and the fakes. That is all
  of `web-tests/test_*_page.py` and their drivers, the sagas, `test_every_study_*`, each study's `web-tests/`,
  the explorer's saga, `test_published_site.py`, and `lab/tests/`. None of their files is edited in PR 1. A page
  test that needs an edit to pass is a behaviour change, to be explained or undone; only a test of the overlay on
  a rootless study may need one (6.1).
- **Edited, because they import what moves or feed Drive-shaped data to a pure function:**
  `store_contract_driver.mjs` (imports `store`), `setup_sharing_rules_driver.mjs` (feeds permission rows),
  `members_driver.mjs` and `study_directory_driver.mjs` (call `memberCalls`, `listing`),
  `drive_paging_driver.mjs` and `drive_touches_driver.mjs` (import `everyPage`, `touches`),
  `test_study_contract.py` (`driveThumbs`). Each is listed in the PR with why.
- **The request trace.** The Drive fake logs every call (`drive.calls`) and the sign-in fake every token asked
  (`google.asked`). A script in the scratchpad runs the page tests on `main` and on the branch and compares, per
  driver, the ordered list of `method path` and of token askings. They must be identical, but for the token no
  longer asked as the Image Viewer opens (6.1). It is run for the PR
  and reported in it; it is not a standing check (it pins a point in time).

### 5.6 Which are needed

All of (a) to (d). (a) and (b) are cheap and stop the slow drift back. (c) is the only thing that tells a new
adapter's author what "meets the contract" means. (d) is the only one that tests what the owner asked for in so
many words: the right token, logo and words. (e) is for PR 1 alone.

## 6. PR 1: Drive becomes the system the existing studies select

### 6.1 What does not change for a user

Every screen, sentence, logo, request and stored byte, and every token asking but one. The five studies'
`study.json` files are not edited.

**The one change.** Today a person whose sign-in ran out meets the sign-in-again overlay on opening any page
(`account.js:468`), the Image Viewer included, though it has no root and reads no store. By the token rule it no
longer does there; their settings wait for the next click that renews the sign-in. It follows from the owner's
own rule, but a user sees it, so it is question 9.6 and gets a `Version-history:` line.

### 6.2 How a study selects its system

By its root link, through `systems.ofStudy`. Drive is selected for the existing studies because `drive.parse`
takes `https://drive.google.com/drive/folders/...`. No `storage` key: the repo's rule (`deciding-config-value`)
prefers what can be derived, and a key could disagree with the link.

Two related spellings change, neither in any study's file:

- `files.from: ["drive", "local"]` means "the study's store" and "this computer". The value becomes `"store"`;
  `"drive"` is read as its older spelling in `web/storage/study_layout.js` alone. No `study.json` states `from`
  today (it comes from `study_layout.json`'s defaults), so the edit is that file, `lab/study_layout.py`'s mirror
  and `study_contract.d.ts:134,153`.
- `driveThumbs` (a study's ready-made thumbnails, a path in its own folder; nothing to do with Drive) becomes
  `thumbs`. No study sets it; one test stands one in.

### 6.3 Commits, in order

Each commit leaves the tests green. The crossings list shrinks with each.

| # | Commit | Files, roughly | Seen failing first |
|---|---|---|---|
| 1 | Requirements: `req/shell/storage/systems`, `/connections`, `/attribution`, `/contract`; this design linked | `requirements.md` | n/a |
| 2 | Check (a), with today's findings as crossings | the pack: check, test, two vocabularies, crossings, provenance | with an empty crossings list: about 150 findings |
| 3 | Check (b), with today's findings as crossings | `declared-checks.json`, crossings, provenance | the same way |
| 4 | The contract's types in `store_contract.d.ts`; the type imports repointed | about 20 files, comments only | (b) |
| 5 | `drive.js` moves to `web/storage/systems/drive.js`; `fetchOnline` to its own file; cellSens pairing to the layer; `drive_throttle.js` becomes `throttle.js`, keyed by kind, the wait asked of the system | `storage/*`, 6 importers | (c)'s new assertions |
| 6 | (done; `namedIn` also takes ids to ask about, so the study list still asks both in one request) `namedIn`, `readable` replace `batched`, `batch`, `namedQuery`, `namedEntries`, `memberCalls`, `listing` | `members.js`, `study_directory.js`, `study_menu.js`, `image_dialog.js`, their two unit drivers | (a) |
| 7 | (done) `Sharing`: Setup's rules on the page's terms; Drive's rows, role names, dialog words and three pictures move to Drive | `setup_sharing.js`, `sources.js`, `drive.js`, its unit driver | (a), (c) |
| 8 | `check` beside `sha`; `picture`; `can`; `facts`, and the throttle clock per allowance; `unpermitted` and `allow` words from the system | `truth_folders.js`, `image_areas.js`, `data_mode.js`, `status_line.js`, `truth_tagger.js`, `image_cards.js`, `index.html`, `setup.html` | (a), (c) |
| 9 | The registry and `layer(system, connection)`; the nine singleton imports go; `place.store`; `ofSource` for `owns` | `storage.js`, `systems.js`, `list.js`, `study_root.js`, about 25 callers | (b) |
| 10 | `account.js` splits; connections; the token rule's four fixes | `account.js`, `identity/google.js`, `drive.js`, `sign_in_again.js`, `flicker.js`, `load_box.js`, `study_menu.js`, both pages' wiring | (d), written here against Dropbox |
| 11 | Attribution: `refusal.system`; a status-bar server, a log name and a network row per system; logos sized from `box`; labels from `systems` | `network_calls.js`, `log_codes.js`, `action_log.js`, `log_view.js`, `status_resources.js`, `shell.js`, `setup.js`, 12 others for labels | (d) |
| 12 | The build writes each study's root link; the page parses it; `from: "store"`, `thumbs`; the lab's `GoogleDrive` class in a file of its own | `build.py`, `study_directory.js`, `study_layout.*`, `study_contract.d.ts`, `lab/fetch.py`, `lab/store_drive.py` | (a) on `build.py` and `lab/` |
| 13 | Dropbox: the fake, the world intents, the two sagas, the contract test run for it, an explorer world | `web-tests/` only | n/a: it is the test |
| 14 | The crossings lists cut to what stays; `google-drive-in-one-file` retired with a provenance entry; `REPO_STRUCTURE.md`; the request trace reported | the pack, docs | n/a |

Commits 10 and 13 are written together: the saga is the test the split is built against.

### 6.4 Order against the open pull requests

- **#1882 and #1875 are merged.** PR 1 starts from a `main` that has them.
- **#1878 (open, conflicting with `main`, 37 files)** edits lines PR 1 moves in `image_dialog.js`,
  `data_mode.js`, `setup.js`, `sources.js`, `shell.js`, `load_box.js`, `offline.js`, `analysis_box.js`. It
  should merge first: it is small fixes, and rebasing those over PR 1's moves costs more than rebasing PR 1's
  moves over them. It also "asks for both in one Google picker", which PR 1 must carry into Drive's `together`.
- **#1883 (study code in a sandbox, long-running, one task done)** will define the study API by messages.
  Studies import `StoreSource` and `ListedFile` from `drive.js` (5 files), and the Viewer study calls
  `remote.parse`, `remote.list`, `remote.parent` and reads `remote.words` (`browser.js`). PR 1 should land
  before #1883's T4 (the API as requirements), T8 and T17 (the Viewer), so the message API is written against
  sources that carry a kind and a store reached per link, not against "the remote". PR 1's own edit to study
  files is five import lines.
- **#1876 (a design, no code)** proposes the address `/app/s/<root id>` "the id of its Drive root", a study list
  kept in Drive's app folder, and one batched request over that list. With systems, that address needs the
  root's system in it and the request is per system. It is a comment for that document's review, and no merge
  order follows; PR 1 should not design the address.

## 7. PR 2: Dropbox

### 7.1 The files

New:

| File | What |
|---|---|
| `web/storage/systems/dropbox.js` | The system: reads, writer, connection (PKCE), words, logo, tips |
| `web/storage/systems/dropbox/` | Pictures of Dropbox's sharing dialog, if the owner wants them (9.16) |
| `web/connected.html` | The page Dropbox redirects the popup to; a few lines that hand the code to the opener |
| `.../storage-vocabularies/dropbox.json` | Its vocabulary, so check (a) holds it in |
| `web-tests/fakes/dropbox.mjs` | Dropbox's API, token endpoint and window, faked once |
| `web-tests/dropbox_*_driver.mjs`, `test_dropbox_*.py` | Its page tests: the two sagas of 5.4, and its own cases (a conflict by `rev`, a 429, a link not a member's) |
| `web-tests/explore/worlds/` | A Dropbox world |

Changed, each line with its reason:

| File | Change | Why it cannot be in the adapter |
|---|---|---|
| `web/storage/systems/list.js` | one import, one entry | it is the registration |
| `web/config.js`, `web/globals.d.ts` | `dropbox: { appKey }` | the deploy's settings are one object |
| `dev/tools/build/build.py` | read `DROPBOX_APP_KEY` into it | the build writes that file |
| `web/www/privacy.html` | Dropbox among the services, what is kept, how to disconnect; the date | the contract with users, in the same commit as the code |
| `web/www/terms.html` | Dropbox's terms beside Google's | the same |
| `web/www/index.html` | "a shared Google Drive folder" gains Dropbox, if the owner wants it there (9.17) | the landing page's own words |
| `dev/requirements/requirements.md` | `req/shell/storage/dropbox/*` | the requirements |
| `web-tests/fakes/index.mjs`, `web-tests/world.mjs` | the fake listed; its intents | the tests' one way in |
| `web-tests/store_contract_driver.mjs` | nothing if it reads the list; else one entry | n/a |
| `web/version_history_tips.md` | nothing: the commit's `Version-history:` line names the tips | n/a |

The claim, tested: with `dropbox.json` in place, check (a) fails on the word Dropbox, its hosts or its idioms
anywhere outside that list, and check (b) fails on any import of the adapter. Nothing in `web/shell/`,
`web/study/`, `web/study-management/`, `web/models/`, `web/formats/`, `web/base/`, `web/index.html`,
`web/setup.html` or any study changes. If the build needs one of them to change, that is a gap in the contract:
the change goes into a separate preparing PR that names the missing member, as PR 1 would have.

### 7.2 What PR 2 is not

- **The lab.** `lab/fetch.py` reads a study through link-shared files with no account (`lab/fetch.py:64-95`). A
  Dropbox transport is a second adapter in Python and depends on spike S6. It is a third PR, and until it lands
  a Dropbox study cannot be improved in the lab. If the first Dropbox study needs the lab, this is not optional
  and PR 2 is not "just the adapter".
- **A first Dropbox study.** Adding one (the `adding-a-study` skill) is its own change.
- **Microsoft.** Section 11.

### 7.3 What would have spread, and so is in PR 1

Each of these is a place where Dropbox differs and today's page assumes Drive. Those that only show once
a second system is there move to Dropbox's pull request (2026-12-30), where a test can fail on them: the log's and
the Storage tab's names of several systems, the system on each recent image, each system's own connection and
sign-in, and one system's failure leaving the other's studies listed.

| Difference | Where it would have spread | In PR 1 as |
|---|---|---|
| A picture is a fetch with a token | `image_cards.js`, `image_dialog.js`, `images_list.js`, the log's picture watcher | `picture(item)` |
| The checksum is not SHA-256 | `storage.js`, `kept_images.js`, `study_root.js`, `data_mode.js`, `truth_folders.js`, `image_areas.js` | `check` and `checksum.of` |
| No reading without a connection | `study_menu.js:77`, `shell.js:467`, `study_stage.js:94`, `load_box.js:179`, `offline.js:172` | `anonymous`, and "connect to open" where `remote.ready` is asked |
| No per-file grant | `status_line.js`, `truth_tagger.js`, `data_mode.js`, `setup.js:95`, `shell.js:344` | `can.grantPerFile` and the system's words |
| The throttle wait is its own | `throttle.js`, `status_line.js`, `image_dialog.js`, `index.html:244` | `facts` (2.6), a clock per allowance |
| The page cannot fix sharing | `setup_sharing.js`, `study_root.js:376`, `study_request.js:183` | `can.fixSharing`: "ask" in place of "share" |
| A second connection waiting | `sign_in_again.js`, `account.js` | the overlay takes a list |
| "You" differ by system | `setup_sharing.js:241`, the roles kept under the sign-in | `connection.who()`, `connection.learned` |
| Ids of any shape | anything that builds a selector, a key or a URL from an id | Dropbox's ids |

## 8. Risks, and what a spike must show first

The owner has registered the app and wants no test app and no second account (2026-12-30), so each question is
answered from Dropbox's documents and from requests that need no Dropbox account, or the design is made not to
depend on it. What was learned on 2026-12-30:

| # | Question | Answer | From |
|---|---|---|---|
| - | Is the app set up | both live addresses are accepted, another address and localhost refused | requests to `oauth2/authorize` |
| - | Does the token address answer the page | yes, readable from rauntruth.com; a made-up code is told as "code doesn't exist or has expired", with no secret asked for. That no secret is needed is seen for good only with a real code | a request to `oauth2/token` |
| S1 | Does the code come back from the popup | yes, over a `BroadcastChannel`; never through `window.opener` (4.1) | the header, and a run in Chromium |
| S2 | Are paths under an id accepted for an upload | the general form `id:.../name` is documented, not for `upload` itself. An id "persists if files are moved or renamed" | request formats and file access guides |
| S3 | What of a member who has not added the folder | it is "not included in view or list calls": the page must tell them to add it first | sharing guide |
| S4 | Can the page read a refusal | a 401's body, yes (seen). A 429's holds `reason` and `retry_after` in seconds | a request; endpoint reference |
| S5 | `Range` on a download | documented, and allowed from the page. A TIFF's thumbnail stays unknown: the page's own previews are used | request formats guide; a preflight |
| S6 | A link's plain download with no token | unknown; signed-out reading stays not offered | |
| S7 | How long a token lasts | the examples say 14400 s; read from `expires_in` | authorization guide |
| S8 | Is an id the same for every reader | yes for a file and for a folder inside the shared folder; **no** for the shared folder itself (below) | Dropbox's forum |
| S9 | Does an API download use the owner's traffic | unknown; assumed so | |

**S8, answered by Dropbox's staff on its forum** (`community.dropbox.com/en/discussion/<number>`):

- A file in a shared folder "will ... report the same file ID when requested via any one of the different members"
  (176314, 2016). Ids of folders inside it "should be the same across all members" (824036, 2025).
- The shared folder's own id is another for each member, being its place in their account (241094, 2017), and it
  changes when the folder is unshared (824036).
- A file moved from one shared folder to another gets a new id; the old one still leads to it until it is deleted
  (326316, 2019).
- Someone with only the link downloads by the link and a path, not by id (406135, 2020).

So a Dropbox study's files hold ids, as Drive's do, and the contract gains no `stored` and `fromStored`. The root
is the one folder never named by id: `study.json` holds its link. The adapter finds a member's own place of the root
from an item inside it, and keeps, from each listing through the link, the path of each id for a reader who is no
member. That a listing through the link gives those same ids is expected, and not said in as many words.

**Which sign-in asks, in a Dropbox study** (the owner asked, 2026-12-30). Dropbox's window opens in a click that
needs the study's files once its access ran out, about every four hours. Google's opens only in the click that
changes a setting that follows the user, its token being over an hour old: no other click asks Google, and the page
opening on a Dropbox study shows no Google overlay. What the page notes by itself (images opened lately, tips
closed) already waits for the next save. On a Drive study it stays as today, since there Google's token reads the files.

What only a real account can show, the first real use shows: that the token comes with no secret, and the shape of
a real listing. The fake server is written from the documents, and is corrected if a real answer differs.

Other risks:

- **PR 1 is a refactor of about 70 files with one visible change allowed (6.1).** The request trace and the untouched
  page tests are the defence. If its suite fails in a way not placed, the repo's rule (`split-out-the-sound`)
  applies: commits 1 to 8 are sound alone and can merge as a first part.
- **Two systems double the store matrix.** `req/checks/store-matrix` proves each handled outcome with a test on
  a change behind the page. The outcomes are the page's, so the handlers are covered already; the contract test
  (c) shows each system produces them. The matrix's Table 1 gains "by capability" cells; it must not be copied
  per system.
- **A mixed study** (a Dropbox root listing a Drive folder among its data folders) is refused: a study's folders
  are ids of its own system. Folders and sources must say so when a link of another system is pasted; today it
  says "not a Drive link".
- **A link-only reader of a Dropbox study** reads by path through the link (section 8), as documented but not yet seen.
- **Google's verification.** The site is unverified for Drive's scopes. Splitting Drive's scopes from the
  sign-in's (9.10) changes the consent screen and may bear on the verification the owner is pursuing.
- **A token in the browser.** Either choice in 9.9 keeps a Dropbox credential in `localStorage`, which any
  script on the page could read; a short-lived one bounds the harm to its lifetime.
- **Dropbox's production review** may ask for changes in branding or scopes after the code is built.

## 9. What the owner must decide or approve

A reference "9.N" elsewhere in this document is question N below.

Each is its own question. Ordered by what blocks first.

**Blocks the spike**

1. **Register a Dropbox app.** Done by the owner on 2026-12-30, with the two live addresses alone. No localhost
   address: the app's key is public, so a program on someone's computer could ask for access in the site's name.

**Blocks PR 1**

2. **PR 1 as one pull request of 14 commits, or two** (commits 1 to 8, then 9 to 14). Recommendation: one,
   reviewed commit by commit, with the split held in reserve.
3. **Requirement ids `req/shell/drive/*` stay as they are.** Recommendation: yes.
4. **The second system in the tests is Dropbox itself, not a made-up "Attic".** The owner asked that a fake
   replace only the outside calls and answer as the real servers do. So a fake of Dropbox's servers and window,
   `web-tests/fakes/dropbox.mjs`, comes first and takes its place in 5.4. Approved on 2026-12-30.
5. **New world API for it:** `w.dropbox.folder(...)`, `.file(...)`, `.study(...)`, `.calls()`, `.asked()`,
   `.tokenRunsOut()`, `.throttles()`, `.down()`; and two readers, `drawnLogos(page)` and `saidAnywhere(page,
   words)`. The `w.dropbox` commands approved on 2026-12-30; the two readers not yet asked.
6. **The Image Viewer stops asking for a sign-in as it opens** (6.1). Approved on 2026-12-30, and built.
   No network call is new in PR 1, and the request trace proves it.

**Blocks PR 2: network calls, each new**

7. **Dropbox's window and token.** `www.dropbox.com/oauth2/authorize` in a popup, in a click on Connect or on
   the overlay's button; then one POST to `api.dropboxapi.com/oauth2/token`. Once per connection and once per
   run-out token. Approved on 2026-12-30.
8. **Dropbox's API, by what and when** (all with the person's token, from their browser):
   - `users/get_current_account`: once per connection. For "you" and the Storage tab's label.
   - `sharing/get_shared_link_metadata` on a study's root: once per study per visit, and one per Dropbox study
     when the switcher opens (where Drive sends one batch for all).
   - `files/list_folder` and `/continue`: wherever Drive lists today (the root, a data folder in Open Image,
     Study Setup's walk, offline's listing), one per folder and page.
   - `files/get_metadata`: where Drive asks a file's details (a name, a checksum, "is it still there").
   - `files/download` and `sharing/get_shared_link_file`: wherever Drive downloads today.
   - `files/get_thumbnail_v2`: for the rows in view and the next 10, photos only, as Drive's small pictures are
     fetched today.
   - `files/upload`, `files/create_folder_v2`, `files/delete_v2`: wherever Drive creates, replaces or bins today.
   - `sharing/list_folder_members`: on Study Setup's People and sharing, and its Check again.
   - A read of every image once to hash it, as a Study Setup action: recommendation: not in PR 2; write the hash
     when the bytes are in hand anyway (4.7), and decide later from how a real study feels.
   Approved on 2026-12-30, with a demand: "There needs to be a way to examine that our storage access patterns fit
   all of the storage systems." Built: the same visit is made on a study in each system and its requests are
   counted side by side (`req/shell/drive/traffic`, `web-tests/store_traffic.json`). A step over its count fails,
   and so does a read asked twice with nothing written between and no reason given. The fake turns away any
   request beyond this list. Its first run found Dropbox's folders listed again for each name looked for, up to
   three times as an image opened; one listing now answers what one act asks, and a visit asks Dropbox no more
   than Drive at any step.

**Blocks PR 2: decisions**

   Asked for by the owner on 2026-12-30: the Image Viewer opens images from any Dropbox link too, from its own row
   in the Image box's drop-down (built, `req/shell/load/from`). It needs the two shared-link calls above for a
   link pasted there, and `files/list_folder` where the link is a folder's.

9. **A Dropbox token that runs out: ask again in the person's click, or keep a refresh token.** Decided on
   2026-12-30: ask again.
   - *Ask again* (recommended): nothing long-lived is kept; it is what Dropbox tells pure-JavaScript apps to do;
     the cost is a window that flashes when the token has run out, and work in the background (a batch run, a
     waiting upload) that stops until the person clicks, exactly as on Drive today.
   - *Refresh token* (`token_access_type=offline` with PKCE): no flash and no stop; the cost is a credential
     that does not expire, kept in the browser's storage, readable by any script that ever runs on the page,
     valid until the person revokes the app at Dropbox.
10. **Split Drive's scopes from the Google sign-in's.** Today signing in with Google asks for the whole Drive to
    be readable, even by someone who will only ever open Dropbox studies. PR 1 builds the structure that allows
    asking for Drive only when a Drive study is first opened, and does not use it. Recommendation: leave as is
    in PR 1 and PR 2; decide after, with Google's verification in view.
11. **Must the Dropbox account be the same person as the Google sign-in?** Recommendation: no. Access follows
    the Dropbox account; what a file records as its author is the Google sign-in's email. Study Setup's people
    list then shows Dropbox emails, and a tagger's models carry their Google email; the page shows both where
    they differ.
12. **May someone connect Dropbox without signing in with Google?** Recommendation: yes for reading (a visitor
    to a Public study must, since there is no signed-out reading); saving ground truth needs the sign-in as
    today, for the author's name.
13. **"Ours" on Dropbox** (4.6). Decided by the owner on 2026-12-30: no such constraint. "By default, we only
    change files that we want to change." What is left is a file someone put there by hand under one of the page's
    own names, which a save would replace; Dropbox keeps its past versions.
14. **The Fix button on Dropbox** (needs `sharing.write`): recommendation: no; the page says what to change and
    opens Dropbox.
15. **Saves that refuse to overwrite a newer file, by `rev`** (4.5). Decided by the owner on 2026-12-30: use the
    refusal, "but the storage system API should help consumer code to ignore the difference between the storage
    systems". The storage layer meets the refusal, so the page saves alike on both.
16. **Pictures of Dropbox's sharing dialog**, as Drive has three. Recommendation: one, for "share by link",
    drawn when a real study needs it.
17. **The landing page names Dropbox.** Recommendation: only once a Dropbox study is listed.

**Blocks PR 2: every text a person reads** (each its own approval, wording to be proposed with a screenshot of
where it shows; hover help unless it reports a refusal)

18. The label and short name: "Dropbox", "Dropbox".
19. The overlay's button: "Reconnect Dropbox", and its failure lines (the window closed; pop-ups blocked).
20. Connect, where a study cannot be read without it: the button's words and its hover help.
21. The flicker's lines for Dropbox.
22. The link box: hint, placeholder, "That does not look like a Dropbox link."
23. The throttle notice and the status line's "Dropbox is busy".
24. Save refused: "you are not connected to Dropbox"; view only.
25. Sharing: "Check its sharing in Dropbox", "Open its sharing in Dropbox", the names of the levels and of
    general access as Dropbox's own dialog says them.
26. Where the connection is kept, in Settings and the Storage tab.
27. The labels that join names: "Auto-save images from Google Drive or Dropbox", "Recent images from ...", "Last
    ... link", the log's filter.
28. Two tips, numbered 104 and 105 (the highest in use is 103): "Studies on Dropbox" (connect once to open them)
    and, for owners, "Who is in a Dropbox study" (the counterpart of tip 29). Both shown, not told, where a
    picture can.
29. The privacy page's new paragraphs.

**After PR 2**

30. Apply for Dropbox production status (a manual step) before the app nears 50 linked accounts.
31. The lab's Dropbox transport (7.2).

**Added by the review of limits (2.6)**

32. **Drive's wait after throttling: does signing in lift it?** Today a wait begun signed out still holds the
    person after they sign in. Recommendation: keep it in PR 1; try it the next time it happens, then decide.
33. **Fix the unrecognised Google limits first**, as a small pull request of its own (2.6). Done: #1886.
34. **Tell a study's owner of their Dropbox plan's daily traffic** when they set a study up. Recommendation: yes,
    in hover help beside the root's link, the wording to be approved with the others.

## 10. Where the request does not hold as stated

- **"Everything about Google Drive in a single place" is two places, and a third that is not storage.** Drive
  access is one module and its pictures. The Google sign-in is another, and is not Drive. The privacy page, the
  terms and the deploy's settings name Google because they must. The check holds each vocabulary to its own
  home, and the list of what stays (3.1) is short and has a reason on each line.
- **The settings file uses the Drive API**, the same one as a study's files, though in a hidden folder and under a
  scope of its own. It is still not Drive storage to the page: the owner decided it stays with the sign-in, in a
  file of its own, so a study on another system can never carry it there.
- **PR 2 is "the adapter, tests, tips and minimal changes" only if PR 1 is larger than "a cleanup".** PR 1
  changes the contract in nine places for differences that only show with a second system (7.3). They are in PR
  1, but for those 7.3 names as moved to Dropbox's.
- **PR 2 is not everything Dropbox needs.** The lab, the production review and a first study are outside it.
- **A test "that every aspect is in one place" cannot be only static.** Half of Drive's idioms are ordinary
  English or plain numbers. The static check holds the names and the wire; the two-system saga holds the words,
  the logos, the tokens and the behaviour.
- **Renaming for its own sake is not proposed.** Requirement ids, four browser keys, three cache paths and the
  tests' world API keep "drive". Each is either an identifier people cite or a name users' data lives under.

## 11. How Microsoft and OneDrive fit

Not designed here. The shape allows it without change: a `web/shell/identity/microsoft.js` meeting the identity
contract; a `web/storage/systems/onedrive.js` whose `connection` is `{ via: "microsoft", scopes }` with a
settings file beside the Microsoft identity if settings are to live there for people who sign in with it. What it will force, to be
decided then: one person with two identities (which settings win), the welcome popup offering two sign-ins, and
whether a storage system may ride on either of two identities. The account today holds one identity; the
contract in 3.1 does not assume there is only one provider, only one signed in at a time.

## 12. Verified, inferred, unverified

**Verified in the code at `60c2446`** (read or grepped): every file and line cited; the counts (63
`remote.label`, 22 `remote.short`, 19 importers of `drive.js`, 9 singleton imports, 16 `remote.owns`); that no
`study.json` sets `files.from` or `driveThumbs`; that `mark` has no caller outside the layer.

**Verified from Dropbox's own material:**

| Claim | Source |
|---|---|
| Code flow with PKCE, no refresh token, for a pure-JavaScript app; the authorize URL; `code_challenge`; exact redirect URIs; silent re-approval; 401 on a run-out token; `token_access_type=offline` for a refresh token; App folder against Full Dropbox | the OAuth guide's text in the scratchpad (`dropbox-oauth-guide.txt`) |
| Each route's scope, and which accept app authentication | SDK `lib/routes.js` (the `this.request(...)` line of each route) |
| App authentication is the key and the secret | SDK `src/dropbox.js:229-232` |
| `FileMetadata` (`id`, `rev`, `size`, `content_hash`, `client_modified`, `server_modified`, no creation time), `FolderMetadata`, `Metadata.path_lower` null when not mounted | SDK `types/dropbox_types.d.ts`, namespace `files` |
| `ListFolderArg.shared_link`, non-recursive only; `ListFolderResult` | the same |
| `WriteMode` `update` by `rev`; `WriteError.conflict`; `CommitInfo` without a shared link; `DeleteArg` | the same |
| `content_hash` is over 4 MiB blocks | SDK `src/content-hasher.js` |
| `RateLimitError { reason, retry_after? }`; `AuthError` tags | SDK types, namespace `auth` |
| `get_thumbnail_v2`: formats, 20 MB, by path or shared link | SDK `lib/routes.js:915-917`, `files.ThumbnailV2Arg` |
| `SharedFolderMembers`, `UserInfo.email`, `AccessLevel`, `LinkPermissions`, `LinkAudience`, `SharingInfo.read_only` | SDK types, namespace `sharing` and `files` |
| 401, 403, 409 (with `error`, `error_summary`), 429 and Retry-After "may" be sent | `docs.dropboxapi.com/dropbox-api/docs/error-handling.md`, fetched 2026-12-30 |
| Development status: own account; up to 500; 50 starts a two-week clock; what applying needs | `www.dropbox.com/developers/reference/developer-guide`, fetched 2026-12-30 |
| CORS of `list_folder`, `download` and `oauth2/token` from rauntruth.com; `Retry-After` and `content-length` not exposed | live preflights sent from the design session, 2026-12-30 |
| Dropbox's limits: counted per account that linked the app, apps apart; `too_many_requests` and `too_many_write_operations`; refused requests count too; `Retry-After` always sent, zero for writes; a folder's lock shared with others' writes | `docs.dropboxapi.com/dropbox-api/docs/performance`, fetched 2026-12-30 |
| A Dropbox link owner's daily traffic, by plan, and the 24-hour stop | `help.dropbox.com/share/banned-links`, fetched 2026-12-30 |
| Google's limits: per minute for the project and for each user of it, 750 GB a day uploaded; 1 TiB a day downloaded per project, "not yet enforced"; 403 or 429 | `developers.google.com/workspace/drive/api/guides/limits`, fetched 2026-12-30 |
| Google's reasons `rateLimitExceeded`, `userRateLimitExceeded`, `dailyLimitExceeded` | `developers.google.com/workspace/drive/api/guides/handle-errors`, fetched 2026-12-30 |

**Inferred** (reasoned from the above, not observed): that a signed-out visitor cannot read at all (from app
authentication needing the secret); that an image with no `sha` only loses its address, marks and tags (from
reading the code paths, not from running them); that `named` on Dropbox is one `get_metadata` per name; that
Dropbox's bin has no "still answers by id" state; that five open-PR orderings hold (from their file lists, not
from rebasing).

**Unverified** (section 8 has what was since learned): what Dropbox's thumbnail of a multi-channel TIFF looks
like; a shared link's plain download from a page or from Python; how long Dropbox keeps a file's versions; whether
Google's token client can ask for added scopes later (9.10; not looked up, since PR 1 and PR 2 do not use it). Two pages could not be fetched: Dropbox's content-hash page and the Markdown
developer guide answered 403 ("User is not logged in"); the content-hash algorithm is taken from the SDK's own
code instead.

## Appendix A. The aspect inventory

Every Google- or Drive-specific aspect found outside what will be Drive's home, and the ones inside `drive.js`
and `account.js` that need a decision. Kind: N name, I idiom, L logo, M message, E error code, B behaviour, P
permission model, S id shape, T type, K key. "PR 1" is where it goes; "Dropbox" its counterpart or what the page
does without one.

### A.1 The wire and the ids

| Where | Aspect | Kind | PR 1 | Dropbox |
|---|---|---|---|---|
| `shell/members.js:37` `memberCalls` | `files/<id>?fields=id` | I | `readable(ids)` in Drive | `get_shared_link_metadata` per root |
| `shell/members.js:42` `readable` | status 200 means readable | E | inside `readable` | no status reaches the page |
| `shell/study_directory.js:98` `listing` | `files?q=...` through `namedQuery` | I | `namedIn(asks)` | one listing per root |
| `shell/study_directory.js:103` `fileIn` | status 200; `body.files` | E, I | inside `namedIn` | the same |
| `shell/study_directory.js:125` | 403 and 404 mean "may not see" | E | `namedIn` answers a `Refusal` per ask | `not_found`, and no access through the link |
| `shell/study_menu.js:89` | one `batched` for members and listings | B | two contract calls, which Drive still sends as one batch | separate requests |
| `shell/image_dialog.js:369,380` | `batched` of `files?q=` for models | I | `namedIn` | per folder |
| `storage/drive.js:414-416` `parse` | `/folders/`, `/file/d/`, `?id=`, a bare id of 20 or more | S | stays in Drive | `dropbox.com/scl/fo/...`, `/scl/fi/...` |
| `tools/build/build.py:107` | `/folders/([\w-]+)` | S, I | the build writes the link; the page parses | none needed |
| `shell/study_directory.js:12-14` `ListedStudy.root` | "the store's id of its root" | T | the link, parsed by `ofLink` | the same |
| `storage/drive.js:391-392` | `supportsAllDrives`, `includeItemsFromAllDrives` | I | stays | none |
| `storage/drive.js:154` `everyPage` | `nextPageToken` | I | private to Drive | `cursor`, `has_more` |
| `storage/drive.js:118,642` | a batch of 100 | B | private | none |
| `storage/drive.js:132` `multipart` | `multipart/related` uploads | I | private | `Dropbox-API-Arg` header |
| `storage/storage.js:64-97` `key.split("\0")[1]` | an id inside a cache key | S | per system; ids opaque | holds for any id without NUL |
| `storage/kept_images.js:42-43` | `drive-previews/`, `drive-image/` | K | `<kind>-previews/`, `<kind>-image/` | `dropbox-...` |
| `shell/image_keeping.js:30` | `drive-thumb/` | K | `<kind>-thumb/` | `dropbox-thumb/` |
| `shell/image_keeping.js:24-28`, `study/shell.js:978-980` | retired keys `nor-drive-*`, `rauntruth-drive-thumbs` | K | stay: constants that delete old data | none |
| `base/follows.js:18,20` | `rauntruth-drive-link`, `-recent` | K | stay; entries gain `kind` | the same keys |
| `study/shell.js:190` | `rauntruth-drive-autosave` | K | stays; one setting for every system | the same key |
| `storage/drive_throttle.js:6` | `rauntruth-drive-throttled-until` | K | `rauntruth-<kind>-throttled-until` | `rauntruth-dropbox-...` |
| `shell/account.js:129` | `rauntruth-google-sign-in` | K | moves to the Google identity | `rauntruth-dropbox-connection` |
| `storage/drive.js:77` `KIND` | `"drive"` in sources and documents | K | the system's `kind` | `"dropbox"` |
| `storage/drive.js:899,901` `cite`, `locate` | `drive_id`, `drive.google.com/file/d/` | K, I | stay in Drive | `dropbox_id`, the shared link |
| `lab/fetch.py:33` | `drive_id` left out of a model's image | K | reads the system's cite fields from a list | adds `dropbox_id` |
| `storage/study_layout.json:12`, `lab/study_layout.py:18` | `from: ["drive"]` | K | `"store"`; `"drive"` read as before | `"store"` |
| `study/study_contract.d.ts:134,153` | `"drive" \| "local"` | T | `"store" \| "local"` | the same |
| `storage/drive.js:67,847` | `driveThumbs` | K | `thumbs` | the same |

### A.2 Types

| Where | Aspect | Kind | PR 1 | Dropbox |
|---|---|---|---|---|
| 19 files' `@import ... from ".../drive.js"` | the store's shared types owned by Drive | T | `store_contract.d.ts` | the same types |
| `storage/drive.js:57-59` | `DriveAnswer`, `BatchAnswer`, `Permission` exported | T | private; `Sharing` replaces `Permission` | its own, private |
| `shell/study_directory.js:109`, `study-management/setup_sharing.js:12` | import `BatchAnswer`, `Permission` | T | gone with A.1 and A.4 | n/a |
| `models/truth_folders.js:18`, `storage/image_areas.js:150`, `study-management/data_mode.js:830` | `sha256Checksum` on what a save answers | T, I | `Written.check`, `Written.sha` | `content_hash` as `check` |
| `storage/drive.js:54-56` | `sha` on listed items means Drive's SHA-256 | T | `check` beside `sha` | `sha` null until computed |
| `storage/outcomes.js:9` | `unpermitted`, `not-picked` | T, P | stay; produced only with `can.grantPerFile` | never produced |
| `storage/outcomes.js:20-22` | `binned` | T, B | stays; only with `can.bin` | never produced |
| `storage/drive.js:25,29` | `StoreSignIn`, `StoreAccount` | T | `Connection` | its own connection |
| `study/truth/truth_tagger.js:21` | `Access` with `unpermitted` | T | stays, by capability | never |

### A.3 Identity, tokens, windows

| Where | Aspect | Kind | PR 1 | Dropbox |
|---|---|---|---|---|
| `shell/account.js:31,326-348` | Google's script and token client | B | `identity/google.js` | PKCE, in the adapter |
| `shell/account.js:32-34` | Drive's scopes asked at sign-in | P | Drive's `connection.scopes` | its own scopes |
| `shell/account.js:35,337` | the account's details | I | `identity/google.js` | `users/get_current_account` |
| `shell/account.js:36-38,229-301` | the settings file in `appDataFolder` | I, B | `shell/google_settings.js`; the sync stays with the account | none: settings stay with Google |
| `shell/account.js:40,42` | a token's margins: 1 minute, 10 minutes | B | stay generic; the lifetime is the connection's | the same margins |
| `shell/account.js:45` | Google's "G" | L | `identity/google.js`; the overlay takes a logo per connection | Dropbox's logo |
| `shell/account.js:48-51` | the window's failure words | M | `identity/google.js` | its own |
| `shell/account.js:52-74` | the sign-in guide and its screenshots | M | Google's steps in the identity, Drive's two in Drive | none, unless the spike shows a warning screen |
| `shell/account.js:62,69,118` | "Timeline, Drive only" in help | M | Drive's `words.logHelp` | its own |
| `shell/account.js:75-119,525-529` | Google's picker and its guide | B, P, M | Drive, behind `can.grantPerFile` | none |
| `shell/account.js:124-128` | the flicker's three lines | M | Drive's `words.flickerWhy` | its own |
| `shell/account.js:131` | the Storage tab's label for the sign-in | M | split: identity's and Drive's | its own |
| `shell/account.js:158,209-225` | "settings not saved to Google Drive", "Signed out of Google", "Google refused the token" | M | `shell/google_settings.js` and Drive's connection | n/a |
| `shell/account.js:356-357` `fresh` | stale unless it holds Drive's scopes | B | per connection, by its own scopes | n/a |
| `shell/account.js:468` | overlay at start, whatever the study | B | only for the shown study's system | only on a Dropbox study |
| `shell/account.js:508-517` | `kind: "google"`, sign-in words, "Kept in your Google Drive" | M | identity; `kept` from `shell/google_settings.js` | none |
| `shell/account.js:555` `writes` | holds `drive.file` | P | `connection.grants` in Drive | none |
| `shell/account.js:561` | tip 24 | M | `identity/google.js` | none |
| `shell/account.js:562` | tip 29 | M | Drive | a counterpart tip (question 28) |
| `shell/sign_in_again.js` | one logo, one button | L, B | a list of asks | one more button |
| `index.html:364-368`, `setup.html` | "Sign-in expired", "Sign back in" | M | stay as the heading and Google's button | "Reconnect Dropbox" |
| `shell/flicker.js` | lines given once at start | M | given at each renewal, by its connection | its own lines |
| `study/image/load_box.js:178,183` | `signIn.renew()` | B | the store's connection | the same call |
| `shell/study_menu.js:52-57` | members kept under the sign-in; `signedBackIn` | B | `connection.learned`, `whenBack` | its own |
| `shell/remembered_files.js`, `shell/study_stage.js:98-109`, `shell.js:257-260`, `setup.js:201-208,312` | facts learned from the store kept under the Google sign-in | B, K | `connection.learned`; same place for Drive | under its own key |
| `study-management/setup_sharing.js:241` | "(you)" by the sign-in's email | B | `connection.who()` | the Dropbox account |
| `shell/status_line.js:9,17` | fixes "sign-in", "allow" | B | "connect" for the refusal's system; "allow" by capability | connect only |
| `config.js`, `globals.d.ts:11-14`, `build.py:17-18,133-136,396` | `google: {apiKey, clientId}` from the deploy | K | stay; named in the checks' data | `dropbox: {appKey}` |
| `storage/drive.js:75,343,420,424` | the site's API key; "issue #234" | B, M | `anonymous` in Drive | none |

### A.4 Sharing and roles

| Where | Aspect | Kind | PR 1 | Dropbox |
|---|---|---|---|---|
| `study-management/setup_sharing.js:54` | `owner`, `organizer`, `fileOrganizer`, `writer` | P | Drive maps to `Level` | `owner`, `editor` |
| `setup_sharing.js:55` | `user`, `group` | P | `people[].group` | `users`, `groups`, `invitees` |
| `setup_sharing.js:83,88,90,117,130,137,241,254,320` | `type === "anyone"` | P | `sharing.link` | `effective_audience` public |
| `setup_sharing.js:110-112,255` | `emailAddress` | I | `email` | `user.email` |
| `setup_sharing.js:122-124` | "Anyone with the link", "Restricted" and their sentences | M | Drive's `words.sharing.general` | Dropbox's own |
| `setup_sharing.js:126` | "Owner", "Manager", "Content manager", "Editor", "Commenter", "Viewer" | M | Drive's `words.sharing.levels` | "Owner", "Can edit", "Can view" (to confirm) |
| `setup_sharing.js:63` | "Anyone with the link may edit it" | M | from `general` | its own |
| `setup_sharing.js:308` | `unshare(id, permissionId)` | P | `closeLink(id, grant)` | not offered |
| `storage/drive.js:872-881` | links to Drive's sharing; three pictures and their words | I, M, L | stay in Drive; the SVGs move beside it | its own link; pictures by 9.16 |
| `study-management/sharing-*.svg` | Drive's Share dialog drawn | L | `storage/systems/drive/` | n/a |
| `study-management/panels/sources.js:86` | `not shared as "Anyone with the link"` | M | `words.notOpen` | its own |
| `storage/drive.js:817-822` `share` | `{type: "anyone", role: "reader"}` | P | `openByLink` | not offered: the root is a link already |
| `storage/study_root.js:376`, `shell/study_request.js:183` | the page shares what it made by link | B | only with `can.fixSharing`; else nothing to do | a file under a shared link is read through it |
| `storage/drive.js:621-626` `canWrite` | `capabilities.canAddChildren` | P | `writable` | `read_only`, `access_type` |
| `storage/drive.js:628-636` `publicly` | the site's key reads it | B | `open` | the link's audience |
| `shell/account.js:562`, `web/www/` | "decided by sharing its Google Drive folder" | M | tip to Drive; www stays | counterpart tip |
| `storage/drive.js:81,801-805` | `appProperties: {rauntruth: "made"}` | P, I | stays; `ours` | by name (4.6) |
| `storage/drive.js:744` `ungranted` | "not granted the app" in Google's words | E | stays | none |

### A.5 Behaviour

| Where | Aspect | Kind | PR 1 | Dropbox |
|---|---|---|---|---|
| `storage/drive.js:429-444` | a failed download whose details still answer is a throttle; `rateLimitExceeded`, `downloadQuotaExceeded` | B, E | stays | 429 |
| `storage/drive_throttle.js:7` | 15 minutes | B | Drive's `facts` | `retry_after`, seconds |
| `shell/status_line.js:31` | "busy for about 15 minutes" | M, B | Drive's `words.busy` | its own |
| `index.html:244`, `setup.html` | the clock's "15:00" | B | drawn from the wait | its wait |
| `storage/drive.js:869` | "Try again in 15 minutes." | M | stays | its own |
| `shell/study_menu.js:77`, `storage/storage.js:238,241`, `storage/kept_images.js:7`, `study/offline.js:174,357` | one throttle holds every read | B | the system's own clock | its own |
| `storage/drive.js:94-101` `classify` | 429, 401, 404, 403 as outcomes; messages compared | E | each system classifies its own; `fetchOnline`'s offline stays generic | 401, 409 tags, 429 |
| `storage/drive.js:112-116,467,523` | "in Drive's bin"; `trashed` read on every details read | B, M | stays; `can.bin` | none |
| `base/log_codes.js:79` | "moved {v} to the bin" | M | stays: a neutral word here | "deleted" is the truer word: Dropbox's `trash` tells `store.delete` |
| `base/log_codes.js:78` | "set the properties of {v}" | M | goes with `mark` | n/a |
| `storage/drive.js:197-340` `touches` | the log reads Drive's URLs to say what a request did | B, I | stays in Drive; the neutral part is the kinds | tells its own |
| `storage/drive.js:232-243` | small pictures seen through the browser's own record | B | stays; `picture` a link | a fetch, told like any request |
| `storage/drive.js:531-532` | Drive's picture for all but TIFFs | B | stays | photos only, to confirm (S5) |
| `study/status_resources.js:149` | "not its small pictures of images" | M, B | Drive's `words.countedAs` | its pictures are counted |
| `storage/drive.js:346,400` | bytes counted in the adapter, "Google does not let a page read their size" | B | stays; `received()` per system | `content-length` is not exposed either |
| `storage/drive.js:538` | `orderBy=folder,name` | I | the layer sorts | the adapter's answer, sorted by the layer |
| `storage/drive.js:808-811` | `keepRevisionForever` | B | `replace(..., {keep})`, `can.keepVersions` | not available |
| `models/truth_folders.js:127,150` | `keepForever: true` | B | `keep: true` | ignored; said in words |
| `study/analysis/analysis_box.js:463` | "stays in Drive's version history" | M | by `can.keepVersions`, the system's words | "for as long as Dropbox keeps versions" (to approve) |
| `storage/drive.js:557-587` | cellSens pairs found by listing | B | the layer | free |
| `storage/drive.js:176-187` `fetchOnline` | a request cut when the network goes | B | `fetch_online.js`, generic | used as is |
| `storage/drive.js:120-123` | upload bodies as bytes, for WebKit under test | B | stays | its uploads are bytes already |
| `storage/storage.js:54-58` | one `whose` for every kept answer | B | per system: its connection's `who()` | its own |
| `storage/storage.js:238` | a kept image is fresh if its SHA-256 matches | B | `check` against `checksum.of` | `content_hash` |
| `study/shell.js:467-468`, `shell/study_stage.js:94`, `study/image/load_box.js:179-181`, `study/offline.js:172` | `remote.ready`: the site's key is there | B | `anonymous?.ready` or a live connection | connection only |
| `study-management/setup.js:197`, `study/shell.js:526` | managing needs `remote.ready` | B | drops out: managing needs a connection | n/a |

### A.6 Logos

| Where | Aspect | Kind | PR 1 | Dropbox |
|---|---|---|---|---|
| `storage/drive.js:854` | the triangle, id `remote-logo`, 24 by 21 | L | stays; id `store-logo-drive`, `box: [24, 21]` | `store-logo-dropbox` |
| `index.html:82` | `#load-remote` uses `#remote-logo` | L | drawn by the page from the study's system | the study's logo |
| `index.html:280`, `setup.html:247` | Study Request's root line: logo and `viewBox="0 0 24 21"` | L | drawn from the link typed (`ofLink`); none until it parses | by the link |
| `study/shell.js:205`, `study-management/setup.js:91` | the status bar's server: one, 24 by 21 | L | one per system, from `box` | its chip |
| `study/shell.js:245`, `setup.js:99` | one symbol in the sprite | L | every system's | added by the loop |
| `study-management/images_list.js:82` | `STORE_ICON` | L | the study's system | its logo |
| `study/image/load_box.js:319` | a recent's logo: `remote.logo.id` | L | the recent's own system (`ofKept`) | its logo |
| `study/image/image.css:18,56` | sizes for `.remote-logo`: 18 by 16, 14 by 12 | L | a height; the width from `box` | fits |
| `study/image/idle_tip_pictures.js:224` | a tip's picture writes `remote.label` | L, M | the study's system | its label |
| `shell/account.js:45` | Google's "G" | L | identity | n/a |

### A.7 Messages that take the store's name

All 63 uses of `remote.label` and 22 of `remote.short`. None names Drive in the source; each must name the right
system once there are two.

| Where | Says | PR 1: which system |
|---|---|---|
| `study/shell.js:246` | "Open from <label>" | the study's |
| `study/shell.js:893,1454,1511` | where the open image is from; "not from the study's <label>" | the image's source's; the study's |
| `study/shell.js:1072-1085,1202,1216,1353-1358` | Settings and Storage tab labels | every system's names joined; a kept image's own |
| `study/shell.js:181,1464`, `setup.js:76,254` | the log's store name | each entry's own |
| `study-management/setup.js:205,238-240` | "Checking with <label> whether this account may write ..." | the study's |
| `shell/image_dialog.js:226,269,526` | "no longer in <label>"; a kept image's path; "names no <label> folder" | the image's; the study's |
| `shell/study_menu.js:137,152` | "<short> does not let that account read it"; "as <short> last said" | the study's; per system |
| `shell/study_request.js:145` | "does not look like a <label> folder link" | none parsed: every system's names |
| `study/offline.js:171-233` | nine sentences on "Its <label> folder" | the study's |
| `study/analysis/analysis_box.js:97-463`, `annotate_choice.js:75` | models "on <label>" | the study's |
| `study/truth/truth_tagger.js:40-42` | "Only an image from <label> can be saved" | the study's |
| `study-management/data_mode.js:388-877` | "Delete it in <label>", "Not saved to <label>" | the study's |
| `study-management/panels/sources.js:86,114,189` | the store's heading | the study's |
| `study/image/load_box.js:313,373` | "<short>'s button"; tip 18 | the study's |
| `study/status_resources.js:149` | the network's row | a row per system |
| `storage/study_root.js:897` | "<label> did not say who may write" | the place's |
| `studies/viewer/web/image-browser/browser.js:45-77` | the viewer's link box | by the link typed; every system's names before |
| `shell/status_line.js:27,31,34` | "no permission to add files to <label>", "<label> did not answer" | `refusal.system` |

On Dropbox each reads with Dropbox's name; the joined ones need approval (9.27).

### A.8 Outside the page

| Where | Aspect | Kind | PR 1 | Dropbox |
|---|---|---|---|---|
| `lab/fetch.py:64-95` `GoogleDrive` | Drive's public folder page and `gdown` | B, I | its own file, `lab/store_drive.py`; chosen by the root's link | a transport of its own, later (7.2) |
| `lab/fetch.py:71,94` | `is it shared as "Anyone with the link"?` | M | moves with the class | its own |
| `lab/fetch.py:1-6,274-277`, `lab/README.md:60` | "the study's Drive store", "whose Drive id the variable holds" | N | "the study's store"; the transport says its name | n/a |
| `lab/*.py` `--truth drive` | "drive": the locked models, against the lab's own | K | stays: a flag people type; allowed by pattern, with its reason | the same flag |
| `.claudinite/local/packs/nor-finder/RULES.md` (`read-study-storage-yourself`) | "a study's Drive storage" | N | reworded with the check's provenance | n/a |
| `web/www/privacy.html`, `terms.html`, `index.html` | 60 or more mentions | N, M | stay | new paragraphs, same commit as the code |
| `web/version_history.md` | 39 mentions | N | stays: history | a new line from the commit |
| `web/guide-shots/*.webp` | six screenshots of Google's screens | L | stay; named in Drive's and the identity's home | none |
| `web-tests/fakes/google_*.mjs`, `stand_in_drive.mjs`, `explore/own_drive.mjs` | the Drive and Google fakes | N | stay | `fakes/dropbox.mjs` |
| `web-tests/world.mjs:613-667` | 30 or more intents named `drive...`, `google...` | N | stay | its own intents (9.5) |
| `dev/requirements/requirements.md` | `req/shell/drive/*`, `req/shell/data/drive-access`, `req/shell/report/drive-log` | N | ids stay; new `req/shell/storage/*` say what holds for every system | `req/shell/storage/dropbox/*` |
| `dev/requirements/store-matrix.GENERATED.md` | S5, S8, S9, S11 name Drive's bin and owners | B | regenerated; cells by capability | not applicable cells |
| each study's tips, `study.json` | none names a store (checked) | M | n/a | n/a |

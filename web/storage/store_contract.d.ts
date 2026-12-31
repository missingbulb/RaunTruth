// What every storage system answers the page (req/shell/drive/systems): the page and the storage layer know a system by this
// alone, and a system that leaves a member out, or a question of its facts unanswered, does not pass the type check.
import type { Ok, Missing, Denied, Unknown, Changed, Refusal, Pending } from "./outcomes.js";
import type { StoreKind } from "../base/log_codes.js";
import type { Markup } from "../base/dom.js";
import type { IndexImage } from "./study_root.js";
import type { storeWait } from "./store_wait.js";

/** The sign-in the store reads as (account.js) */
export type StoreSignIn = { signedIn(): boolean; forRead(): Promise<string | null>; refused(token?: string): void };
/** The sign-in a writer writes as (account.js); refused(): told the store refused a token of its, or the one it holds where none is named */
export type StoreAccount = { forRead(): Promise<string | null>; signedIn(): boolean; writes(): boolean; token(): string | null; refused?(token?: string): void; permit?(ids: string[]): Promise<string[]> };
/** What a read of the store can meet (req/shell/drive/outcomes) */
export type ReadOutcome<T> = Ok<T> | Missing | Denied | Unknown;
/** What a question the store answers for anyone can meet: its answer, or none now */
export type AskOutcome<T> = Ok<T> | Unknown;
/** How far a file had come when the store answered of it: version, a number that grows with every change of the file, and head, the id of
 * the revision holding its contents; each null where the store gave none, and version where it has none to give, refusing a write made from an
 * older revision than it holds */
export type Seen = { version?: number | null; head?: string | null };
/** What a write to the store can meet: a write over what the page read checks for a change itself (study_root.js) */
export type WriteOutcome<T> = Ok<T> | Missing | Denied | Unknown;
/** A store's own connection, for one whose files the page's sign-in does not open: a sign-in of its own, asked for and ended apart from
 * who the person is on the page. offered: the site has what the store needs of it; asked for in the person's click, by connect(), which
 * settles once the store answered and fails with the words that say why not */
export type StoreConnection = StoreSignIn & {
  offered: boolean;
  token(): string | null;
  user(): { name: string; email: string } | null;
  connect(): Promise<void>;
  disconnect(): void;
  /** fn runs whenever who is connected may have changed */
  changed(fn: () => void): void;
  /** fn told whether a request waits for the person to connect again, their connection having run out */
  wanted(fn: (wanted: boolean) => void): void;
};
export type CallEnd = ((error?: unknown) => void) & { says?: (what: string) => void };
export type StoreWatch = (sending: boolean, what?: string) => CallEnd;
export type StoreError = Error & { status?: number; noAccess?: boolean; throttled?: boolean; offline?: boolean; binned?: boolean; unpermitted?: boolean };
export type StoreFile = { name: string; bytes: ArrayBuffer; folder?: undefined };
export type StoreFolderLink = { folder: true; id: string; name: string };
export type OnStart = (name: string) => void;
export type OnChunk = (buffer: ArrayBuffer, got: number, total: number | null) => void;
/** preview: what picture() is asked with for the small picture the store has of a file, null where it has none */
export type ListedFile = { id: string; name: string; folder: boolean; size: number | null; created: Date | null; preview: string | null; sha: string | null };
/** check: what a store that gives no SHA-256 says of the contents instead (contents_check.js); sha is then what the page itself has worked
 * out of them on this device, null where it has not read them */
export type StoreItem = { id: string; name: string; folder: boolean; size: number | null; sha: string | null; check?: string | null; modified: string | null; properties: Record<string, string>; preview: string | null } & Seen;
export type NamedEntry = { id: string; name: string; folder: boolean; modified: string | null; sha: string | null; check?: string | null; by: string | null } & Seen;
/** over: the store took the write as one made from the revision it was handed, no other save between */
export type Written = { id: string; sha: string | null; check?: string | null; name?: string; parents?: string[]; over?: boolean } & Seen;
export type Access = "write" | "view" | "unpermitted" | null;
export type StoreSource = { kind: string; id: string; name?: string; folder?: string | null };
export type StoreStudy = { opens: boolean; root: string | null; thumbs: string | null };
export type StoreLink = { kind: "file" | "folder"; id: string };
/** The parts of a study's study.json that name the store */
export type StoreManifest = { root?: string; files?: { from?: string[] }; thumbs?: string };
/** Who an item is shared with: anyone with its link, edits whether the link may change it and grant what takes the link off
 * (null for no link), and those named on it, role what the store calls what they may do */
export type Sharing = { link: { edits: boolean; grant: string } | null; people: { email: string | null; name: string | null; edits: boolean; role: string }[] };
/** A folder and the names looked for in it */
export type NamedAsk = { folder: string; names: readonly string[] };
/** What a look in several folders answers: each folder's entries of those names, or why it was not listed, and whether each
 * item asked about can be read (null where the store does not say) */
export type NamedIn = { named: (NamedEntry[] | Exclude<Refusal, { kind: "changed" }>)[]; readable: (boolean | null)[] };

/** An answer to a question about a system: what is so, where that is told (a document's address, or the requirement it was learned for) and on what
 * day; or what is not known, with the cautious answer the page goes by meanwhile */
export type Fact<T> = { is: T; from: string; on: string } | { unknown: string; assume: T };
/** One of a system's limits: whose allowance it uses up, whether a refusal says it is one, how long to leave the system alone after
 * (in ms, as the refusal says, or longer each time), and what stops meanwhile */
export type StoreLimit = { counts: ("site" | "account" | "link-owner" | "folder")[]; told: "status" | "silent"; wait: number | "told" | "growing"; holds: ("list" | "read" | "write")[] };
/** The questions every system answers of itself: each was learned the hard way of one system, and none may be taken for granted of another */
export type StoreFacts = {
  /** what it does for someone who is not connected to it */
  anonymous: Fact<{ list: boolean; read: boolean; pictures: boolean; write: boolean }>;
  listing: Fact<StoreLimit>;
  downloads: Fact<StoreLimit>;
  writes: Fact<StoreLimit>;
  /** whether a wait met signed out ends by signing in */
  signingInLifts: Fact<boolean>;
  /** how many writes at once one folder takes */
  writesAtOnce: Fact<number>;
  /** whether a folder holds no two items of one name, and whether names that differ only in case differ */
  uniqueNames: Fact<boolean>;
  caseMatters: Fact<boolean>;
  /** whether an id stays through a rename or a move, and is the same for whoever reads the item */
  idsKeepThroughMoves: Fact<boolean>;
  idsSameForAll: Fact<boolean>;
  writeSeenAtOnce: Fact<boolean>;
  /** whether a write can be refused where the file changed since it was read */
  refusesStaleWrites: Fact<boolean>;
};

/** What a store needs of the sign-in: the permissions asked for, the screens of its guide that ask for them and what they are for, why renewing it opens a
 * window, and the store's own window giving the site a permission over single files */
export type StoreAccess = {
  read: string; write: string; why: string[]; kept: string;
  steps: { shot: string; alt: string; clicks: readonly [number, number][] }[]; asks: string;
  pickGuide: { title: string; go: string; wait: string; steps: { text: Markup }[] };
  pick(o: { ids: string[]; token: string; key: string; client: string }): Promise<string[]>;
};
export type StoreWords = {
  hint(signed: boolean): string; placeholder: string; folderLink: string; notLink: string; unready: string; noKey: string;
  throttling: string; throttled: string; signedOut: string; notPicked: string;
};
/** apart: whether an item is shared by a link of its own, and not only by its study's; narrows: whether the page may make a link that
 * edits view-only. Where a person changes an item's sharing in the store themselves, and the words and pictures ([address, what it shows]) of doing it there */
export type StoreSharing = {
  apart(id: string): boolean; narrows: boolean;
  link(kind: "file" | "folder", id: string): string; check: string; open: string; refused: string;
  general: { link: { name: string; view: string; edit: string; viewer: string; editor: string }; named: { name: string; says: string } };
  pictures: Record<"link" | "named" | "editor", string[]>;
};

export interface StoreWriter {
  together(ids: (string | null)[]): void;
  access(id: string): Pending<ReadOutcome<Access>>;
  accessOf(ids: readonly string[], known?: ReadonlyMap<string, boolean>): Pending<ReadOutcome<Access[]>>;
  /** changed: the store holds no two of one name in a folder, and another was put there meanwhile */
  create(parent: string, name: string, blob: Blob): Pending<ReadOutcome<Written> | Changed>;
  folder(parent: string, name: string): Pending<ReadOutcome<string>>;
  ours(id: string): Pending<ReadOutcome<boolean>>;
  /** over: the revision the new contents were made from, which a store able to refuses the write for where the file has moved on (changed) */
  replace(id: string, blob: Blob, options?: { keepForever?: boolean; over?: string }): Pending<ReadOutcome<Written> | Changed>;
  share(id: string): Pending<ReadOutcome<void>>;
  unshare(id: string, grant: string): Pending<ReadOutcome<void>>;
  trash(id: string): Pending<ReadOutcome<void>>;
}

export interface StoreSystem {
  /** a source's kind, and the stem of every key and cache path kept for the system */
  kind: string;
  label: string; short: string;
  logo: { id: string; symbol: Markup };
  words: StoreWords;
  sharing: StoreSharing;
  access: StoreAccess;
  facts: StoreFacts;
  wait: ReturnType<typeof storeWait>;
  /** the system's own errors as the page's outcomes */
  classify(e: unknown): Exclude<Refusal, { kind: "changed" }>;

  /** what its files are reached with; null: the page's own sign-in, handed over by use */
  connection: StoreConnection | null;
  /** what the system keeps in this browser beside its wait, each key in the person's words */
  keeps?: Readonly<Record<string, string>>;
  use(signIn: StoreSignIn | null): void;
  signedIn(): boolean;
  /** whether it answers someone not connected to it */
  ready: boolean;
  watched(watch: StoreWatch): void;
  tells(fn: (kind: StoreKind, v: string | string[]) => void): void;
  told(): Promise<unknown>;
  received(): number;

  parse(link: string): StoreLink | null;
  study(manifest: StoreManifest | null | undefined): StoreStudy;
  indexed(images?: readonly Pick<IndexImage, "id" | "name" | "folder" | "ets">[] | null): void;
  source(id: string, more?: { name?: string; folder?: string | null }): StoreSource;
  owns(src: { kind?: string } | null | undefined): boolean;
  /** what a document records of where an image is: the id, in a field of the system's own, and with locate the system and an address */
  cite(src: { id: string }): Record<string, string>;
  locate(src: { id: string }): { source: string; url?: string } & Record<string, string>;

  file(id: string, name?: string, onStart?: OnStart | null, onChunk?: OnChunk): Pending<ReadOutcome<StoreFile | StoreFolderLink>>;
  guessed(id: string, name: string): Pending<ReadOutcome<StoreFile>>;
  head(id: string, n: number, signal?: AbortSignal): Pending<ReadOutcome<ArrayBuffer>>;
  /** what the store says of the contents (contents_check.js) */
  checksum(id: string): Pending<ReadOutcome<string | null>>;
  /** the ids of the revisions kept of a file, oldest first, and what it held at one (req/shell/drive/save-check) */
  revisions(id: string): Pending<ReadOutcome<string[]>>;
  revision(id: string, revision: string): Pending<ReadOutcome<ArrayBuffer>>;
  /** fresh, on these three and on name: asked of the store itself; without it a system that answers them all by one listing of the folder may
   * answer from the one it has just made */
  list(id: string, accept: string, options?: { fresh?: boolean }): Pending<ReadOutcome<ListedFile[]>>;
  all(id: string, options?: { pictures?: boolean; fresh?: boolean }): Pending<ReadOutcome<StoreItem[]>>;
  named(folder: string, names: readonly string[], options?: { fresh?: boolean }): Pending<ReadOutcome<NamedEntry[]>>;
  namedIn(asks: readonly NamedAsk[], ids?: readonly string[]): Pending<ReadOutcome<NamedIn>>;
  /** the address of the small picture of a file whose listing gave this preview, which the page may show for as long as it is open; null where the store gives none now, which
   * only leaves the image without one */
  picture(preview: string): Promise<string | null>;
  /** whether picture() asks the store, one call a picture, rather than knowing its address from the listing */
  picturesCall: boolean;
  readable(ids: readonly string[]): Pending<ReadOutcome<(boolean | null)[]>>;
  name(id: string, options?: { fresh?: boolean }): Pending<ReadOutcome<string>>;
  names(ids: readonly string[]): Pending<ReadOutcome<(string | null)[]>>;
  parent(id: string): Pending<ReadOutcome<string | null>>;
  /** the id a folder's listing gives the file a pasted link names, null where the store cannot say */
  listedAs(id: string): Promise<string | null>;
  permissions(id: string, options?: { fresh?: boolean }): Pending<ReadOutcome<Sharing>>;
  publicly(id: string, options?: { fresh?: boolean }): Pending<ReadOutcome<boolean | null>>;
  canWrite(ids: readonly string[]): Pending<ReadOutcome<(boolean | null)[]>>;
  writer(account: StoreAccount): StoreWriter;
}

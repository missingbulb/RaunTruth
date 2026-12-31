// What the Analysis box (analysis_box.js) is handed of the shell: its controls' helpers, and the mode it reads and sets in place.

import type { Query } from "../../shell/page.js";
import type { StoreUser } from "../../shell/account.js";
import type { Store } from "../../storage/storage.js";
import type { NetworkCalls } from "../../shell/network_calls.js";
import type { Action, Stage } from "../../shell/stages.js";
import type { ModelDoc } from "../../models/model_file.js";
import type { PageState, ShellState, StudyManifest, StudyTable } from "../study_contract.js";
import type { truthTagger } from "../truth/truth_tagger.js";
import type { truthHistory } from "../truth/truth_history.js";
import type { Held } from "./truth_tasks.js";

// what the store holds of the image open: its model's file, by id and SHA-256, null for none
export interface Found {
  readonly model?: { readonly id: string; readonly sha?: string | null } | null;
}

// what the store has said of the image open, by its SHA-256
export interface Listed {
  readonly sha: string;
  readonly found: Found | null;
  readonly locked: boolean;
}

// the look for the image's Analysis Files: under way, failed, or what it found
export type StoreList =
  | { readonly busy: true }
  | { readonly failed: string }
  | { readonly found: Found }
  | { readonly rows: readonly never[] };

// where the work on show came from
export type Route = "scratch" | "local" | "stored" | "file";

// an Analysis File shown read-only
export interface Viewing {
  readonly label: string;
  readonly doc: ModelDoc;
  readonly held: ModelDoc;
  readonly id: string | null;
  // what the study says of it, once it has
  counts: string;
  readonly from: "stored" | "file";
}

// the study's hooks the box calls
export interface TruthHooks {
  showTruth?(doc: ModelDoc): string | Promise<string>;
  dropTruth?(): void;
  blank?(): ModelDoc | null | undefined | Promise<ModelDoc | null>;
}

export interface AnalysisShell {
  readonly $: Query;
  icon(name: string, cls?: string): SVGSVGElement;
  outline(text: string | string[]): DocumentFragment;
  status(text: string, err?: boolean, more?: import("../../shell/status_line.js").More): void;
  /** a failure said on the status line: what failed, and why, the store's in the page's words (req/shell/status-bar/short) */
  failed(lead: string, e: unknown): void;
  readonly REPO: string;
  readonly signIn: StoreUser;
  readonly remote: Store;
  readonly st: Readonly<ShellState>;
  readonly truth: ReturnType<typeof truthTagger>;
  stageAllows(action: Action): boolean;
  showBoxes(): void;
  readonly log: { add(code: string, value?: string | number): void };
  restudyHeld(): unknown;
  editing(on: boolean): void;
  readonly page: PageState;
  makesTruth(): boolean;
  drawSteps(): void;
  notice(text: string): void;
  readJSON(key: string, fallback?: unknown): unknown;
  writeJSON(key: string, value: unknown): void;
  noteSaved(sha: string): void;
  savedHere(): ReadonlySet<string>;
  maySave(): boolean;
  mayManage(): boolean;
  readStage(options: { fresh?: boolean }): Promise<Stage | null>;
  step(key: string, done: boolean): void;
  working(button: HTMLButtonElement, action: () => unknown): unknown;
  saveFile(name: string, text: string, type: string): unknown;
  drawEdges(): void;
  drawMode(): void;
  analysisNow(): "none" | "view" | "edit";
  readonly calls: NetworkCalls;
  holdView(on: boolean, text?: string): void;
  held(patch: Held): void;
  readonly manifest: StudyManifest | null;
  readonly steps: readonly { readonly key: string; readonly done?: boolean }[];
  readonly view: { tagged?(on: boolean): void } | null;
  readonly memberIds: readonly string[] | null | undefined;
  readonly listedReady: Promise<void>;
  listing: number;
  listedFor: Listed | null;
  storeList: StoreList | null;
  annotating: boolean;
  readonly study: TruthHooks;
  viewing: Viewing | null;
  route: Route | null;
  resume: { readonly then: () => void } | null;
  readonly lifetime: AbortController;
  readonly gtSession: ReturnType<typeof truthHistory>;
  editBase: string | null;
  readonly studyTables: readonly StudyTable[];
}

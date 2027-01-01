// What the Microglia Finder's code in the sandbox is handed (req/shell/study/sandbox/state, req/shell/study/sandbox/panels),
// in the study's own terms: its logic, and the panels of its tasks and its summary.
import type { html, setHTML } from "../../../web/base/dom.js";
import type { put, redraw } from "../../../web/base/redrawn.js";
import type { isCounted } from "../../../web/models/masked.js";
import type { said, svg } from "../../../web/sandbox/inside/drawings.js";
import type { Box, StudySummary, TaskDef, TaskItem, TaskNow, TaskStep, TaskToolHooks, TaskTools, TruthSubmission, WatchOptions } from "../../../web/study/study_contract.js";
import type { GtWhy } from "../../../web/study/study_contract.js";
import type { Looks, Toggles } from "./model/drawn.js";
import type { Action, Model } from "./model/gt_actions.js";
import type { WalkView } from "./model/walk.js";

export type Tool = "brush" | "erase";
export interface MetaArray { readonly $bytes: number[]; readonly dtype: string; readonly shape: number[] }
export interface MetaMask { readonly box: Box; readonly runs: number[] }
export interface CellShape {
  readonly area?: number | null; readonly soma_area?: number | null; readonly primary?: number | null; readonly tips?: number | null; readonly junctions?: number | null;
  readonly length?: number | null; readonly sholl_max?: number | null; readonly shell_max?: number | null; readonly solidity?: number | null;
}
export type FoundShape = CellShape & { readonly of?: MetaMask };
export interface MetaCell { readonly id: string; readonly x: number; readonly y: number; readonly r?: number; readonly strength?: number; readonly nucleus?: [x: number, y: number]; readonly mask?: MetaMask; readonly shape?: CellShape }
export interface FinderMeta { readonly cells?: readonly MetaCell[]; readonly cd68?: MetaArray; readonly iba1?: MetaArray; readonly um?: number }
export interface Found {
  readonly maps: { cd68: Uint8Array | Uint16Array; iba1: Uint8Array | Uint16Array; W: number; H: number; um: number } | null;
  readonly shapes: { readonly [id: string]: FoundShape };
}

// the view state the study adds to the page's
export interface MgView extends WalkView {
  readonly tool: Tool | null;
  readonly found: Found | null;
}

export interface MgImageShown {
  readonly name: string;
  readonly W: number;
  readonly H: number;
  readonly um: number | null;
}

// each part reads the keys its own watches names, and no other
export interface MgSnapshot {
  readonly model: Model | null;
  readonly shown: Model | null;
  readonly result: Model | null;
  readonly blank: boolean;
  readonly why: GtWhy | null;
  readonly action: Action | null;
  readonly ui: { readonly selected: string | null; readonly task: string | null; readonly area: number | null; readonly tagging: boolean; readonly areas: number | null; readonly zoom: number };
  readonly study: MgView;
  readonly page: { readonly image: MgImageShown | null; readonly looks: Looks; readonly toggles: Toggles; readonly mask: import("../../../web/models/masked.js").Counted };
}

export type MgPatch = Partial<MgView> & { selected?: string | null; task?: string | null; area?: number | null };

interface MgState {
  readonly manifest: { readonly groundTruth?: { readonly ring?: string }; readonly phases: readonly { key: string; action?: string }[] };
  readonly watched: {
    get(): MgSnapshot;
    set(patch: MgPatch): void;
    watch<T>(name: string, select: (s: MgSnapshot) => T, draw: (now: T, was: T | undefined, s: MgSnapshot) => void, opts?: WatchOptions<T>): () => void;
    watchEach<T>(name: string, select: (s: MgSnapshot) => readonly T[], key: (x: T) => unknown, does: { enter(x: T, i: number): void; update(x: T, was: T): void; exit(x: T): void }): void;
    memo<A extends unknown[], R>(f: (...a: A) => R): (...a: A) => R;
    shallow(a: unknown, b: unknown): boolean;
  };
  readonly gt: {
    act(action: Action): Promise<boolean>;
    on(fn: (model: Model | null, why: GtWhy, action?: Action) => void): void;
  };
  readonly work: { during<T>(promise: T): Promise<Awaited<T>> };
}

export type MenuLine = { label: string; run(): unknown };

export type Areas = Pick<typeof import("../../../web/models/gt_areas.js"), "areaAt" | "box">;

export interface Now {
  readonly from: { readonly x: number; readonly y: number };
  readonly at: { readonly x: number; readonly y: number };
  readonly path: readonly { readonly x: number; readonly y: number }[];
}
export interface MgLogic extends MgState {
  layer(name: string, kind: "tools" | "model" | "edit"): {
    items(items: readonly { id: string; svg: string }[]): void;
    svg(text: string): void;
    mask(mask: { w: number; h: number; bytes: Uint8Array; palette: readonly { colour: string; alpha: number }[] } | null): void;
  };
  readonly svg: typeof svg;
  readonly said: typeof said;
  readonly areas: Areas;
  readonly stack: { readonly now: { readonly C: number } | null; voxels(c: number): Promise<Uint8Array | null> };
  gesture(name: string, begin: (start: Now) => { move?(now: Now): object | null | void; end?(now: Now): object | null | void | Promise<object | null | void> } | null): {
    takes(takes: { on: "image" | "bare"; shape: "stroke" | "click"; cursor?: { radius: number; colour: string; dashed?: boolean } } | null): void;
  };
  menu(offer: (press: { id: string | null; at: { x: number; y: number } }) => readonly MenuLine[]): void;
  answers(kind: string, answer: (p: never) => unknown): void;
  step(key: string, done: boolean): void;
  status(text: string): void;
  busy(on: boolean, text?: string): void;
}

export interface MgPanel extends MgState {
  $(selector: string): HTMLElement;
  readonly html: typeof html;
  readonly setHTML: typeof setHTML;
  readonly put: typeof put;
  readonly redraw: typeof redraw;
  readonly isCounted: typeof isCounted;
  crop(box: readonly number[], size: { w: number; h: number; smooth?: boolean }): Promise<ImageBitmap | null>;
  readonly view: { frame(box: readonly number[], fill?: number): void; focus(x: number, y: number): void; fit(): void };
  readonly actions: { report(states: Readonly<Record<string, boolean>>): void };
  submitTruth(checks: TruthSubmission): void;
  readonly summary: { set(summary: StudySummary | null): void };
  readonly tasks: {
    tools(tools: TaskTools | null, hooks?: TaskToolHooks): void;
    list(tasks: readonly TaskDef[] | null, hooks?: {
      pick?(key: string): void; submit?(): void; tagging?(on: boolean): void; itemsOf?(element: unknown): readonly TaskItem[]; go?(item: TaskItem): void;
    }): void;
    count(key: string, did: number | null, of: number | null, done?: boolean, shown?: string): void;
    open(now: TaskNow | null): void;
    steps(key: string | null, steps?: readonly TaskStep[] | null, now?: string | null, pick?: (key: string) => void): void;
    ready(on: boolean, state?: "done" | "part" | "todo", title?: string): void;
    readonly areas: Areas & {
      map(map: { n: number; now: number | null; state(a: number): { mark: "done" | "part" | ""; title: string }; pick(a: number): void } | null): void;
      current(box: readonly number[] | null, fill?: number): void;
    };
  };
}

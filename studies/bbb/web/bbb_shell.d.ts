// What the BBB Leakage study's code in the sandbox is handed (req/shell/study/sandbox/state, req/shell/study/sandbox/panels),
// in the study's own terms: its logic, and the panels of its tasks and its summary.
import type { html, setHTML } from "../../../web/base/dom.js";
import type { put } from "../../../web/base/redrawn.js";
import type { svg } from "../../../web/sandbox/inside/drawings.js";
import type { Box, GtWhy, StudySummary, TaskDef, TaskItem, TaskNow, TaskStep, TruthSubmission, WatchOptions } from "../../../web/study/study_contract.js";
import type { Action, Model } from "./model/gt_actions.js";

// the walk's view state (model/walk.js)
export interface BbbView {
  readonly started: boolean;
  readonly back: readonly string[];
  readonly moved: number;
  readonly frame: boolean;
}

export type Looks = Readonly<Record<string, { readonly colour: string | null; readonly width: number | null }>>;
export type Toggles = Readonly<Record<string, boolean>>;

export interface BbbImageShown {
  readonly name: string;
  readonly W: number;
  readonly H: number;
  readonly um: number | null;
}

// each part reads the keys its own watches names, and no other
export interface BbbSnapshot {
  readonly model: Model | null;
  readonly shown: Model | null;
  readonly result: Model | null;
  readonly blank: boolean;
  readonly why: GtWhy | null;
  readonly ui: { readonly selected: string | null; readonly task: string | null; readonly area: number | null; readonly tagging: boolean; readonly areas: number | null; readonly zoom: number };
  readonly study: BbbView;
  readonly page: { readonly image: BbbImageShown | null; readonly looks: Looks; readonly toggles: Toggles };
}

export type BbbPatch = Partial<BbbView> & { selected?: string | null; task?: string | null; area?: number | null };

interface BbbState {
  readonly manifest: {
    readonly phases?: readonly { readonly key: string; readonly action?: string }[];
    readonly spacing?: { readonly um: number } | null;
    readonly groundTruth?: { readonly ring?: string };
  };
  readonly watched: {
    get(): BbbSnapshot;
    set(patch: BbbPatch): void;
    watch<T>(name: string, select: (s: BbbSnapshot) => T, draw: (now: T, was: T | undefined, s: BbbSnapshot) => void, opts?: WatchOptions<T>): () => void;
    shallow(a: unknown, b: unknown): boolean;
  };
  readonly gt: {
    act(action: Action): Promise<boolean>;
    on(fn: (model: Model | null, why: GtWhy) => void): void;
  };
  readonly work: { during<T>(promise: T): Promise<Awaited<T>> };
}

export type MenuLine = { label: string; run(): unknown };

export interface Areas {
  areaAt(fx: number, fy: number, n: number): number;
  box(a: number, n: number, W?: number, H?: number): [number, number, number, number];
}

export interface BbbLogic extends BbbState {
  layer(name: string, kind: "tools" | "model" | "edit"): {
    items(items: readonly { id: string; svg: string }[]): void;
    svg(text: string): void;
    mask(mask: { w: number; h: number; bytes: Uint8Array; palette: readonly { colour: string; alpha: number }[] } | null): void;
  };
  readonly svg: typeof svg;
  readonly areas: Areas;
  gesture(name: string, begin: () => { end(now: { at: { x: number; y: number } }): Action | null }): { takes(takes: { on: "bare"; shape: "click" } | null): void };
  menu(offer: (press: { id: string | null; at: { x: number; y: number } }) => readonly MenuLine[]): void;
  answers(kind: string, answer: (p: never) => unknown): void;
  step(key: string, done: boolean): void;
  status(text: string): void;
  busy(on: boolean, text?: string): void;
}

export interface BbbPanel extends BbbState {
  $(selector: string): HTMLElement;
  readonly html: typeof html;
  readonly setHTML: typeof setHTML;
  readonly put: typeof put;
  crop(box: readonly number[], size: { w: number; h: number; smooth?: boolean }): Promise<ImageBitmap | null>;
  readonly view: { focus(x: number, y: number): void };
  readonly actions: { report(states: Readonly<Record<string, boolean>>): void };
  submitTruth(checks: TruthSubmission): void;
  readonly summary: { set(summary: StudySummary | null): void };
  readonly tasks: {
    list(tasks: readonly TaskDef[] | null, hooks?: {
      pick?(key: string): void; submit?(): void; tagging?(on: boolean): void; itemsOf?(id: string): readonly TaskItem[]; go?(item: TaskItem): void; swipe?(dir: number): void;
    }): void;
    count(key: string, did: number | null, of: number | null, done?: boolean, shown?: string): void;
    open(now: TaskNow | null): void;
    steps(key: string | null, steps?: readonly TaskStep[] | null, now?: string | null, pick?: (key: string) => void): void;
    tools(key: string | null, tools?: readonly { key: string; label: string; help?: string; off?: boolean }[] | null, press?: (key: string) => void): void;
    ready(on: boolean, state?: "done" | "part" | "todo", title?: string): void;
    readonly areas: Areas & {
      map(map: { n: number; now: number | null; state(a: number): { mark: "done" | "part" | ""; title: string }; pick(a: number): void } | null): void;
      current(box: Box | null, fill?: number): void;
    };
  };
}

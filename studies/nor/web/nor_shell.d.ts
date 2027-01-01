// What the NoR Finder's code in the sandbox is handed (req/shell/study/sandbox/state, req/shell/study/sandbox/panels),
// in the study's own terms: its logic, and the panels of its tasks and its summary.
import type { drag } from "../../../web/base/drag.js";
import type { attrs, el, html, nodeOf, setHTML } from "../../../web/base/dom.js";
import type { keptChildren } from "../../../web/base/kept_children.js";
import type { put, redraw, redrawHTML, replaceChanged, replaceChangedHTML } from "../../../web/base/redrawn.js";
import type { svgEl } from "../../../web/base/svg.js";
import type { Counted, isCounted } from "../../../web/models/masked.js";
import type { said, svg } from "../../../web/sandbox/inside/drawings.js";
import type { Box, GtWhy, StudySummary, TaskDef, TaskItem, TaskNow, TaskStep, TaskToolHooks, TaskTools, TruthSubmission, WatchOptions } from "../../../web/study/study_contract.js";
import type { Looks, Toggles } from "./model/drawn.js";
import type { NorAction, NorModel } from "./model/gt_actions.js";
import type { Answer } from "./model/nodes.js";

// the view state the study adds to the page's: the finder's answer this visit, and where the walk has been
export interface NorView {
  readonly answer: Answer | null;
  readonly back: readonly string[];
  readonly dir: number;
  readonly went: number;
}

export interface NorImageShown {
  readonly name: string;
  readonly W: number;
  readonly H: number;
  readonly um: number | null;
}

// each part reads the keys its own watches names, and no other
export interface NorSnapshot {
  readonly model: NorModel | null;
  readonly read: NorModel | null;
  readonly result: NorModel | null;
  readonly why: GtWhy | null;
  readonly action: NorAction | null;
  readonly ui: { readonly selected: string | null; readonly task: string | null; readonly area: number | null; readonly tagging: boolean; readonly areas: number | null };
  readonly study: NorView;
  readonly page: { readonly image: NorImageShown | null; readonly looks: Looks; readonly toggles: Toggles; readonly mask: Counted;
    readonly algorithm: { readonly key: string; readonly title: string } | null; readonly zoomed: { readonly past: number | null; readonly zoom: number } | null };
}

export type NorPatch = Partial<NorView> & { selected?: string | null; task?: string | null; area?: number | null };

interface NorState {
  readonly watched: {
    get(): NorSnapshot;
    set(patch: NorPatch): void;
    watch<T>(name: string, select: (s: NorSnapshot) => T, draw: (now: T, was: T | undefined, s: NorSnapshot) => void, opts?: WatchOptions<T>): () => void;
    shallow(a: unknown, b: unknown): boolean;
  };
  readonly gt: {
    act(action: NorAction): Promise<boolean>;
    on(fn: (model: NorModel | null, why: GtWhy, action?: NorAction) => void): void;
  };
  readonly work: { during<T>(promise: T): Promise<Awaited<T>> };
}

export type MenuLine = { label: string; run(): unknown };

export interface NorLogic extends NorState {
  layer(name: string, kind: "tools" | "model" | "edit"): { items(items: readonly { id: string; svg: string }[]): void; svg(text: string): void };
  readonly svg: typeof svg;
  readonly said: typeof said;
  readonly areas: Areas;
  menu(offer: (press: { id: string | null; at: { x: number; y: number } }) => readonly MenuLine[]): void;
  answers(kind: string, answer: (p: never) => unknown): void;
  step(key: string, done: boolean): void;
  status(text: string): void;
  busy(on: boolean, text?: string): void;
  memory(rows: readonly { name: string; what: string; size: number }[]): void;
}

export interface Areas {
  areaAt(fx: number, fy: number, n: number): number;
  box(a: number, n: number, W: number, H: number): number[];
}

export interface NorPanel extends NorState {
  $(selector: string): HTMLElement;
  readonly el: typeof el;
  readonly html: typeof html;
  readonly attrs: typeof attrs;
  readonly setHTML: typeof setHTML;
  readonly nodeOf: typeof nodeOf;
  readonly svg: typeof svgEl;
  readonly kept: typeof keptChildren;
  readonly put: typeof put;
  readonly redraw: typeof redraw;
  readonly redrawHTML: typeof redrawHTML;
  readonly replaceChanged: typeof replaceChanged;
  readonly replaceChangedHTML: typeof replaceChangedHTML;
  readonly drag: typeof drag;
  readonly isCounted: typeof isCounted;
  template(name: string): DocumentFragment;
  crop(box: readonly number[], size: { w: number; h: number; smooth?: boolean }): Promise<ImageBitmap | null>;
  readonly view: { frame(box: readonly number[], fill?: number): void; focus(x: number, y: number): void; fit(): void };
  readonly settings: { get(): Readonly<Record<string, unknown>>; set(settings: Record<string, unknown>): void };
  readonly actions: { report(states: Readonly<Record<string, boolean>>): void };
  submitTruth(checks: TruthSubmission): void;
  readonly summary: { set(summary: StudySummary | null): void };
  readonly tables: { set(tables: readonly { key: string; label: string; suffix: string; head(): readonly Cell[]; rows(): readonly (readonly Cell[])[] }[] | null): void };
  readonly tasks: {
    list(tasks: readonly TaskDef[] | null, hooks?: {
      pick?(key: string): void; submit?(): void; tagging?(on: boolean): void; itemsOf?(id: string): readonly TaskItem[]; go?(item: TaskItem): void; swipe?(dir: number): void;
    }): void;
    count(key: string, did: number | null, of: number | null, done?: boolean, shown?: string): void;
    open(now: TaskNow | null): void;
    steps(key: string | null, steps?: readonly TaskStep[] | null, now?: string | null, pick?: (key: string) => void): void;
    tools(tools: TaskTools | null, hooks?: TaskToolHooks): void;
    ready(on: boolean, state?: "done" | "part" | "todo", title?: string): void;
    readonly areas: Areas & {
      map(map: { n: number; now: number | null; state(a: number): { mark: "done" | "part" | ""; title: string }; pick(a: number): void } | null): void;
      current(box: Box | null, fill?: number, how?: { still?: boolean }): void;
    };
  };
}

type Cell = string | number | null;

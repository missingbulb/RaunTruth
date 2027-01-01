// What the vascular study's code in the sandbox is handed (req/shell/study/sandbox/state, req/shell/study/sandbox/panels),
// in the study's own terms: its logic, and the panels of its tasks and its summary.
import type { attrs, el, html, nodeOf } from "../../../web/base/dom.js";
import type { keptChildren } from "../../../web/base/kept_children.js";
import type { replaceChanged, replaceChangedHTML } from "../../../web/base/redrawn.js";
import type { NewAction } from "../../../web/models/truth_actions.js";
import type { Counted } from "../../../web/models/masked.js";
import type { said, svg } from "../../../web/sandbox/inside/drawings.js";
import type { Begun, Now, Takes } from "../../../web/sandbox/inside/gestures.js";
import type { glb } from "../../../web/sandbox/inside/glb.js";
import type { Items, Under } from "../../../web/sandbox/inside/image_menu.js";
import type { studyStack } from "../../../web/sandbox/inside/stack3d.js";
import type { tube } from "../../../web/sandbox/inside/tube.js";
import type { Box, GtWhy, StudySummary, TableRow, TaskDef, TaskItem, TaskNow, TaskStep, TruthSubmission, WatchOptions } from "../../../web/study/study_contract.js";
import type { ModelFile, Model, End } from "./model/model.js";
import type { VascularAction } from "./model/gt_actions.js";
import type { Walk } from "./model/walk.js";

// The view state the study adds to the page's. walk: the walk through the tasks (model/walk.js); drawing: a missed vessel
// being drawn, from the last point of it; zUm: how far apart the slices are, in µm; reads: the widths the stack shows
// where the card asks for one, by readKey, null before it is read; depths: how deep the stack is brightest about a
// junction, by its key; said: the verdict last given by a key, on the vessel the pointer was on, each a new one.
export interface VascularView {
  readonly walk: Walk;
  readonly drawing: { readonly from: End | null } | null;
  readonly zUm: number;
  readonly reads: { readonly [point: string]: number | null } | null;
  readonly depths: { readonly [junction: string]: Depths };
  readonly said: { readonly verdict: "accepted" | "rejected" } | null;
}
// one byte a pixel of box, [x, y, wide, high] in the image's pixels: 0 brightest in the first slice, 255 in the last
export interface Depths { readonly box: readonly number[]; readonly share: Uint8Array }

export interface StackShown { readonly name: string; readonly W: number; readonly H: number; readonly um: number | null; readonly Z: number; readonly spacing: number | null }
export type Looks = { readonly [key: string]: { readonly colour: string | null; readonly width: number | null } };

// each part reads the keys its own watches names, and no other
export interface VascularSnapshot {
  readonly model: Model | null;
  readonly shown: Model | null;
  readonly read: Model | null;
  readonly result: Model | null;
  readonly why: GtWhy | null;
  readonly action: VascularAction | null;
  readonly blank: boolean;
  readonly edits: number;
  readonly ui: { readonly selected: string | null; readonly hover: string | null; readonly tagging: boolean; readonly areas: number | null };
  readonly study: VascularView;
  readonly page: {
    readonly image: StackShown | null; readonly imageView: string | null; readonly flat: boolean; readonly framed: boolean; readonly modelShown: boolean; readonly algorithm: { readonly key: string; readonly title?: string } | null; readonly looks: Looks; readonly toggles: { readonly [key: string]: boolean };
    readonly choices: { readonly [key: string]: string | number }; readonly mask: Counted;
    readonly zoomed: { readonly past: number | null; readonly zoom: number } | null;
    readonly zoomed3d: { readonly past: number | null; readonly zoom: number } | null;
  };
}

export type VascularPatch = Partial<VascularView> & { selected?: string | null; task?: string | null; area?: number | null };

export interface VascularState {
  readonly watched: {
    get(): VascularSnapshot;
    set(patch: VascularPatch): void;
    watch<T>(name: string, select: (s: VascularSnapshot) => T, draw: (now: T, was: T | undefined, s: VascularSnapshot) => void, opts?: WatchOptions<T>): () => void;
    shallow(a: unknown, b: unknown): boolean;
  };
  readonly gt: {
    act(action: NewAction): Promise<boolean>;
    on(fn: (model: Model | null, why: GtWhy, action?: VascularAction) => void): void;
  };
  readonly work: { during<T>(promise: T): Promise<Awaited<T>> };
}

// the tiles, n each way
export interface Tiles {
  areaAt(fx: number, fy: number, n: number): number;
  box(a: number, n: number, W: number, H: number): number[];
}

export type LayerKind = "tools" | "model" | "edit";
export interface VascularLogic extends VascularState {
  layer(name: string, kind: LayerKind): { items(items: readonly { id: string; svg: string }[]): void; svg(text: string): void };
  readonly svg: typeof svg;
  readonly said: typeof said;
  readonly glb: typeof glb;
  readonly tube: typeof tube;
  readonly areas: Tiles;
  readonly stack: ReturnType<typeof studyStack>["given"];
  gesture(name: string, begin: (start: Now) => Begun | null | void, and?: { cancelled?: () => void }): { takes(takes: Takes | null): void };
  menu(offer: (under: Under) => Items): void;
  answers(kind: string, answer: (p: never) => unknown): void;
  step(key: string, done: boolean): void;
  status(text: string): void;
  busy(on: boolean, text?: string): void;
}

type HoverMenu = readonly ({ readonly label: string; run(): unknown } | { readonly label: string; readonly why: string } | { readonly note: string })[];
export interface VascularPanel extends VascularState {
  $(selector: string): HTMLElement;
  readonly el: typeof el;
  readonly html: typeof html;
  readonly attrs: typeof attrs;
  readonly nodeOf: typeof nodeOf;
  readonly kept: typeof keptChildren;
  readonly replaceChanged: typeof replaceChanged;
  readonly replaceChangedHTML: typeof replaceChangedHTML;
  template(name: string): DocumentFragment;
  crop(box: readonly number[], size: { w: number; h: number; smooth?: boolean }): Promise<ImageBitmap | null>;
  menu(at: Element, items: HoverMenu): void;
  readonly view: { frame(box: readonly number[], fill?: number): void; focus(x: number, y: number): void; fit(): void; plain(): void };
  readonly actions: {
    report(states: Readonly<Record<string, boolean>>): void;
    handle(fns: { readonly [id: string]: (phase: "press" | "down" | "up" | "click", at: { control: Element | null }) => void }): void;
  };
  readonly algorithm: { readonly key: string | undefined; readonly title: string | undefined };
  submitTruth(checks: TruthSubmission): void;
  readonly summary: { set(summary: StudySummary | null): void };
  readonly tables: { set(tables: readonly { key: string; label: string; suffix: string; linked?: boolean; head(): TableRow; rows(): readonly TableRow[] }[] | null): void; save(key: string): void };
  readonly tasks: {
    list(tasks: readonly TaskDef[] | null, hooks?: {
      pick?(key: string): void; submit?(): void; tagging?(on: boolean): void; itemsOf?(id: string): readonly TaskItem[]; go?(item: TaskItem): void;
    }): void;
    count(key: string, did: number | null, of: number | null, done?: boolean, shown?: string): void;
    open(now: TaskNow | null): void;
    steps(key: string | null, steps?: readonly TaskStep[] | null, now?: string | null, pick?: (key: string) => void): void;
    tools(key: string | null, tools?: readonly { key: string; label: string; help?: string; off?: boolean; icon?: "options"; menu?: readonly { key: string; label: string }[] }[] | null, press?: (key: string) => void): void;
    ready(on: boolean, state?: "done" | "part" | "todo", title?: string): void;
    readonly areas: Tiles & {
      map(map: { n: number; now: number | null; state(a: number): { mark: "done" | "part" | ""; title: string }; pick(a: number): void } | null): void;
      current(box: Box | null, fill?: number, how?: { still?: boolean; plain?: boolean }): void;
    };
  };
}
export type { ModelFile };

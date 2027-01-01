// The contract between the shell (shell.js) and a study's page code: req/shell/study/parts, req/shell/study/watched,
// req/shell/study/layout, req/shell/study/layers.

import type { ListedFile, StoreSource } from "../storage/store_contract.js";
import type { StudyStore } from "../storage/study_store.js";
import type { StudyChannel } from "../formats/channels.js";
import type { openImage } from "../formats/image_open.js";
import type { SummaryRow } from "../models/summary_download.js";
import type { viewer3d } from "./image/viewer3d.js";
import type { el, html, attrs, setHTML, nodeOf, Markup } from "../base/dom.js";
import type { put, redraw, redrawHTML, replaceChanged, replaceChangedHTML } from "../base/redrawn.js";
import type { svgEl } from "../base/svg.js";
import type { drag } from "../base/drag.js";
import type { keptChildren } from "../base/kept_children.js";
import type { popup } from "../base/placement.js";
import type { still, timing } from "../base/motion.js";
import type { settle } from "../base/pacing.js";
import type { work } from "../base/pending.js";
import type { Query } from "../shell/page.js";
import type { PanelPlaces } from "../storage/study_layout.js";

// ---------- shared shapes ----------

export type { Json } from "./json.js";
import type { Json } from "./json.js";
import type { StudyPython } from "./study_python.js";

// a box of the image, in its pixels
export type Box = readonly [x0: number, y0: number, x1: number, y1: number];

// a value frozen through, as deepFrozen leaves the page module's shared (req/shell/study/parts)
export type Frozen<T> = T extends (...a: never[]) => unknown ? T : T extends object ? { readonly [K in keyof T]: Frozen<T[K]> } : T;

// where an image came from
export type ImageSource = StoreSource | { readonly kind: "local"; readonly id?: undefined };

// ---------- study.json (req/shell/study/layout, req/shell/study/settings) ----------

export type StageName = "Setup" | "Develop" | "Analyze" | "Review" | "Public";

export interface StudyPhase {
  readonly key: string;
  readonly name: string;
  readonly action?: string;
}

export interface StudyMeasure {
  readonly key: string;
  readonly title: string;
  readonly count?: string[];
  readonly path?: string;
}

// req/shell/image/open
export interface StudyView {
  readonly render?: "brightest" | "surface";
  readonly stretch?: boolean;
  readonly upper?: number;
  readonly blackPoint?: "quantile" | "triangle" | "background" | "flattened";
  readonly hide?: readonly ("ruler" | "channels")[];
}

// req/shell/image/keys
export interface ActionSpec {
  readonly id: string;
  // the words of its row in the keys' legend, which only an action the legend lists has
  readonly label?: string;
  readonly title?: string;
  readonly keys: readonly string[];
  readonly kind: "press" | "toggle" | "hold";
  readonly legend: boolean;
  readonly control?: string;
  readonly when?: readonly string[];
  readonly hint?: string;
  readonly inField?: string;
  readonly ownControl?: boolean;
  readonly icons?: { readonly on: Markup; readonly off: Markup };
}

// req/shell/image/cursor: the image's cursor while every state of its `when` holds, a CSS keyword or an icon on the
// page, a selector of its <svg>, drawn as the pointer at its hotspot, in the icon's own units
export type StudyCursor =
  | { readonly when: readonly string[]; readonly cursor: string }
  | { readonly when: readonly string[]; readonly icon: string; readonly hotspot: readonly [x: number, y: number] };

export type ActionPhase = "press" | "down" | "up" | "click";
export type ActionHandler = (phase: ActionPhase, at: { event?: KeyboardEvent; control: Element | null }) => void;

// a viewer's own action, beside a study's declared ones (req/shell/image/keys)
export interface ViewerActionSpec extends ActionSpec {
  readonly active?: () => boolean;
  readonly on?: string | (() => boolean);
  readonly handler?: ActionHandler;
  readonly wired?: boolean;
  // its keycap's place in the legend: the row, and where in it
  readonly cap?: { readonly row: "cancel" | "channels" | "views"; readonly at: number };
}

// the toolbar's Model menu (req/shell/image/toolbar)
export type MenuShows = "viewing" | "annotating";
export type MenuControl =
  | { readonly kind: "group"; readonly items: readonly MenuControl[]; readonly id?: string; readonly layout?: "column"; readonly title?: string; readonly hidden?: boolean; readonly shows?: MenuShows;
      // shown only while each choice of the menu it names, by key, is one of these
      readonly when?: { readonly [key: string]: readonly string[] } }
  | { readonly kind: "choice"; readonly key: string; readonly label?: string; readonly value?: string; readonly title?: string; readonly disabled?: boolean; readonly shows?: MenuShows;
      readonly options: readonly { readonly value: string; readonly label: string; readonly title?: string }[] }
  | { readonly kind: "toggle"; readonly key: string; readonly label: string; readonly on?: boolean; readonly title?: string; readonly disabled?: boolean; readonly shows?: MenuShows }
  | { readonly kind: "colour"; readonly key: string; readonly label?: string; readonly value?: string; readonly title?: string; readonly disabled?: boolean; readonly shows?: MenuShows }
  | { readonly kind: "range"; readonly key: string; readonly label?: string; readonly min?: number; readonly max?: number; readonly step?: number; readonly value?: number;
      // unit: what the readout says after the number
      readonly readout?: boolean; readonly unit?: string; readonly title?: string; readonly disabled?: boolean; readonly shows?: MenuShows };

// a colour and width the study draws over the image (req/setup/settings/looks)
export interface StudyLook {
  readonly key: string;
  // the part whose picture draws it as its own: the build publishes it, from the study's pictures
  readonly part: "view" | "view2d" | "edit" | "cards";
  readonly label: string;
  readonly colour?: string | { readonly dark: string; readonly light: string };
  readonly width?: number;
}

// a study's action as its study.json declares it, its kind and whether the legend lists it left to the shell's defaults
export type DeclaredAction = Omit<ActionSpec, "kind" | "legend"> & Partial<Pick<ActionSpec, "kind" | "legend">>;

// a study's study.json as written: where it differs from the shell's defaults (req/shell/study/defaults)
export interface StudyJson {
  readonly title: string;
  readonly description?: string;
  readonly stage?: StageName | null;
  readonly article?: string;
  readonly summary?: { readonly mask?: boolean };
  readonly results?: { readonly measures: StudyMeasure[] };
  readonly phases?: StudyPhase[];
  readonly python?: { readonly entry: string; readonly packages: string[]; readonly wheels?: string[] };
  readonly offline?: string[];
  readonly root?: string;
  readonly files: { readonly from?: ("store" | "local")[]; readonly accept: string };
  readonly channels?: StudyChannel[];
  readonly progress?: { readonly [action: string]: string };
  readonly groundTruth?: { readonly areas?: number; readonly ring?: string };
  readonly view?: StudyView;
  readonly actions?: readonly DeclaredAction[];
  readonly cursors?: readonly StudyCursor[];
  readonly modelMenu?: readonly MenuControl[];
  // what the browser keeps of the study's: its panels' settings under this key, in these words in Settings; the words there
  // for its Model menu's toggles, which Settings lists where it has them; and its keys of before, deleted as it opens, one
  // ending in ":" with every key that begins so (req/shell/ground-truth/old-stores)
  readonly keeps?: { readonly settings?: { readonly key: string; readonly label: string }; readonly toggles?: string; readonly old?: readonly string[] };
  // req/shell/image/tips: the study's own tips for the empty viewer, numbered from 101
  readonly tips?: readonly import("../base/tips.js").Tip[];
  // req/setup/settings/looks: each colour and width the study draws over the image, with its default
  readonly looks?: readonly StudyLook[];
  // req/shell/report/action-log: the codes the study's code may write to the page's log, each with the words a report shows, {v} its value
  readonly logCodes?: { readonly [code: string]: string };
  // req/shell/study/sandbox/state: whether the study has a logic module, which runs in the sandbox, its page module and
  // parts still drawing on the page; left out, all its page code runs in the one place or the other
  readonly logic?: true;
  // false where it has no page module: all its page code runs in the sandbox
  readonly page?: false;
  // req/shell/study/sandbox/panels: the panels of the left bar the study has in frames of their own, and its image browser
  // in the Open Image dialog, style where one has a style sheet
  readonly panels?: { readonly tasks?: { readonly style?: true }; readonly summary?: { readonly style?: true }; readonly browser?: { readonly style?: true } };
}

// the study.json with what its folder fixes (req/shell/study/layout), and what its settings file sets on it (req/shell/study/settings)
export interface StudyManifest extends Omit<StudyJson, "python" | "groundTruth" | "page" | "logic" | "panels" | "stage" | "title" | "channels" | "phases" | "files" | "summary" | "actions"> {
  readonly phases: StudyPhase[];
  readonly files: { readonly from: ("store" | "local")[]; readonly accept: string };
  readonly summary: { readonly mask: boolean };
  readonly actions?: readonly ActionSpec[];
  readonly id: string;
  readonly icon: string;
  readonly poster: string;
  readonly page?: string;
  readonly logic?: string;
  readonly panels?: PanelPlaces;
  readonly python?: { readonly entry: string; readonly packages: string[]; readonly wheels: string[]; readonly paths: string[] };
  readonly algorithms?: { readonly list: string; readonly metrics: string; readonly history: string };
  title: string;
  channels: StudyChannel[];
  groundTruth?: { readonly areas?: number; readonly ring?: string; readonly actions?: string };
  stage: StageName | null;
  // req/setup/z-step
  spacing?: { readonly um: number; readonly by: string | null } | null;
  // who marks an image's areas (req/shell/data/annotations)
  areasBy?: "owner" | "taggers" | null;
  // what the settings file changed of the looks (req/setup/settings/looks)
  looksSet?: { readonly [key: string]: { readonly colour?: string; readonly width?: number } };
  // whether the header shows the article before the study is Public (req/shell/study/article)
  showArticle?: boolean;
}

// ---------- the image and the page's state ----------

export type OpenedImage = Awaited<ReturnType<typeof openImage>>;

// what the opened hook hears (req/shell/image/open)
export interface OpenedMeta {
  readonly W: number;
  readonly H: number;
  readonly Z: number;
  readonly um: OpenedImage["um"];
  readonly um_y: OpenedImage["umY"];
  readonly spacing: OpenedImage["spacing"];
  readonly info: OpenedImage["info"];
  readonly more: OpenedImage["more"];
  readonly channels: OpenedImage["channels"];
}

// the image open, as the page's state holds it
export interface PageImage {
  readonly name: string;
  readonly source: ImageSource | null;
  readonly W: number;
  readonly H: number;
  readonly um: number | null;
  readonly umY: number | null;
  readonly info: OpenedImage["info"];
  readonly more: OpenedImage["more"];
  readonly planes: Uint8Array;
  readonly channels: OpenedImage["channels"] | null;
  readonly Z: number;
  readonly spacing: number | null;
}

// what the shell's controls are drawn from (page_state.js)
export interface PageValues {
  image: PageImage | null;
  opening: { readonly name: string } | null;
  modelShown: boolean;
  imageView: "alone" | null;
  flat: boolean;
  framed: boolean;
  analysis?: "none" | "view" | "edit";
  tags?: { readonly of: string; readonly tags: readonly string[] };
}

export interface PageState {
  get<K extends keyof PageValues>(key: K): PageValues[K];
  set(patch: Partial<PageValues>): void;
  values(): Readonly<PageValues>;
  watch<K extends keyof PageValues>(key: K, fn: (value: PageValues[K]) => void, opts?: { signal?: AbortSignal }): void;
  // several fields: fn() now and once per set changing any of them
  watch(keys: (keyof PageValues)[], fn: () => void, opts?: { signal?: AbortSignal }): void;
}

// a part's page state: read and watched alone (req/shell/study/parts)
export type PartPageState = Pick<PageState, "get" | "watch">;

// the shell's own fields, shell.state, read alone (req/shell/study/watched)
export interface ShellState {
  worker: StudyPython | null;
  H: number;
  W: number;
  um: number | null;
  umY: number | null;
  img: { planes: Uint8Array; n: number; file: PageImage["channels"] } | null;
  plain: HTMLCanvasElement | null;
  zoom: number;
  fileName: string;
  sha: string;
  source: ImageSource | null;
  heap: number | null;
  files: number;
  ready: boolean;
  readyInfo: Json | null;
  held: KeptFile | null;
  kept: KeptFile | null;
  busySince: number;
  pictured: string | null;
  notHere: boolean;
  unkept: boolean;
  failed: boolean;
}

export interface KeptFile {
  readonly name: string;
  readonly source: ImageSource;
  readonly bytes: ArrayBuffer;
}

// ---------- Python's answers (req/shell/python/file-bytes) ----------

export interface ResultMessage {
  readonly type: "result";
  readonly action: string;
  readonly meta: Json;
  readonly bytes: Uint8Array | null;
  readonly echo?: unknown;
}

export interface OpenedMessage {
  readonly type: "opened";
  readonly meta: OpenedMeta;
}

export type WorkerAnswer = ResultMessage | OpenedMessage;

// ---------- the GT log (req/shell/ground-truth/history) ----------

export type GtAction = {
  readonly type: string;
  readonly at?: string;
};

export type GtWhy = "open" | "run" | "act" | "undo" | "redo" | "goto" | "load" | "clear";

export interface GtRun {
  readonly algorithm: { readonly key: string | undefined; readonly params?: { readonly [name: string]: unknown } };
  readonly output: unknown;
  readonly version?: { readonly site: string | null; readonly code: string | null } | null;
}

export interface GtBaseFrom {
  readonly note?: string;
  readonly blank?: boolean;
}

// shell.gt as the page module has it. Where the study's logic runs in the sandbox (req/shell/study/sandbox/ground-truth),
// act, ran, document, base, goto and clear answer with a promise of the same
export interface GtLog<Model, Action extends GtAction, Doc extends object> {
  act(action: Action): Model | null;
  ran(run: GtRun): void;
  model(): Model | null;
  // req/shell/processing/runner
  blank(): boolean;
  document(): Doc | null;
  count(): number;
  on(fn: (model: Model | null, why: GtWhy, action: Action | undefined) => void, signal?: AbortSignal): void;
  base(doc: Doc, from?: GtBaseFrom): void;
  goto(n: number): void;
  clear(): void;
}

// shell.gt as a part has it (req/shell/study/parts)
export type PartGtLog<Model, Action extends GtAction, Doc extends object> = Pick<GtLog<Model, Action, Doc>, "act" | "model" | "document" | "count" | "blank">;

// the study's model/gt_actions.js (req/shell/study/layout, req/shell/study/model-schema)
export interface GtActionsModule<Model, Action extends GtAction, Doc extends object, Output = unknown> {
  start(output: Output, carried?: readonly Action[]): Model;
  run(model: Model, action: Action): Model | { readonly skip: string };
  document(model: Model): Doc;
  load(doc: Doc): Model;
  recorded?(model: Model, action: Action): Action;
  work?(model: Model): Json;
  // req/shell/ground-truth/final
  final?(model: Model): boolean;
  // the tasks of the study's done on a model out of all its tasks, 0 to 1 (req/setup/images-models/model-column)
  progress?(model: Model): number;
  // what a thumbnail draws of a model (req/shell/extractions/summary): {size: [w, h], dots}, or null
  summary?(model: Model): unknown;
  describe?(action: Action, count?: number, model?: Model | null): string;
  where?(action: Action, model: Model): Box | null;
  readonly COLUMNS?: { readonly [type: string]: readonly string[] };
  readonly VERSION?: number;
  // the ids a run output's hints may name, of the run's model (req/shell/study/model-schema)
  ids?(model: unknown): Iterable<string>;
  // a viewer of the study reads a file's image and model alone, handed no work (req/shell/study/model-schema); a study
  // without it is still handed the work its history says, until it takes that change
  readonly MODEL_ONLY_VIEW?: true;
}

// ---------- the watched state (req/shell/study/watched) ----------

// the shell's own view-state keys a study names the values of
export interface ShellKeys {
  selected: unknown;
  hover: unknown;
  task: unknown;
  area: unknown;
}

export type ShellView<Model, Keys extends ShellKeys = ShellKeys> = {
  readonly [K in keyof ShellKeys]: Keys[K] | null;
} & {
  readonly preview: Model | null;
  readonly tagging: boolean;
  readonly areas: number | null;
  readonly mask: number;
  readonly zoom: number;
};

// what a study writes: its own keys and the shell's it may (tagging, areas, mask and zoom are the shell's alone)
export type ViewPatch<View extends object, Model, Keys extends ShellKeys = ShellKeys> =
  Partial<View> & Partial<{ [K in keyof ShellKeys]: Keys[K] | null }> & { preview?: Model | null };

export interface Snapshot<View extends object, Model, Action extends GtAction = GtAction, Keys extends ShellKeys = ShellKeys> {
  readonly model: Model | null;
  readonly shown: Model | null;
  // the model of the document shown read-only
  readonly read: Model | null;
  // what a summary counts: the model shown read-only, else the log's once something is counted or marked in it
  readonly result: Model | null;
  readonly why: GtWhy | null;
  readonly action: Action | null;
  readonly ui: ShellView<Model, Keys>;
  readonly study: Readonly<View>;
  readonly page: Readonly<PageValues>;
}

export interface WatchOptions<T> {
  same?: (now: T, was: T) => boolean;
  signal?: AbortSignal;
}

export interface EachDraw<Item, S> {
  enter(item: Item, i: number, s: S): void;
  update(item: Item, old: Item, i: number, s: S): void;
  exit(old: Item, s: S): void;
  done?(items: readonly Item[], s: S): void;
}

export interface WatchStatsRead {
  flushes: number;
  selects: number;
  sets: number;
  loops: number;
  draws: Record<string, number>;
  items: Record<string, { enter: number; update: number; exit: number }>;
}

export interface WatchStats extends WatchStatsRead {
  reset(): void;
  read(): WatchStatsRead;
}

export interface Watched<View extends object, Model, Action extends GtAction = GtAction, Keys extends ShellKeys = ShellKeys> {
  get(): Snapshot<View, Model, Action, Keys>;
  set(patch: ViewPatch<View, Model, Keys>): void;
  watch<T>(name: string, select: (s: Snapshot<View, Model, Action, Keys>) => T,
    draw: (now: T, was: T | undefined, s: Snapshot<View, Model, Action, Keys>) => void, opts?: WatchOptions<T>): () => void;
  watchEach<Item>(name: string, list: (s: Snapshot<View, Model, Action, Keys>) => readonly Item[], idOf: (item: Item) => unknown,
    draw: EachDraw<Item, Snapshot<View, Model, Action, Keys>>, opts?: WatchOptions<readonly Item[]>): () => void;
  flush(): void;
  memo<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R;
  shallow(a: unknown, b: unknown): boolean;
  readonly stats: WatchStats;
}

// ---------- the shell's other members ----------

// req/shell/ground-truth/tasks, req/shell/ground-truth/selection
export interface TaskDef {
  readonly key: string;
  readonly name: string;
  readonly title?: string;
}

export interface TaskItem {
  readonly task: string;
  readonly step?: string | null;
  readonly item: unknown;
  readonly done?: boolean;
}

export interface TaskNow {
  readonly task: string;
  readonly step?: string | null;
  readonly item: unknown;
}

export interface TaskHooks<Thing> {
  pick?(key: string): void;
  submit?(): void;
  tagging?(on: boolean): void;
  untick?(key: string): void;
  itemsOf?(thing: Thing): readonly TaskItem[] | null | undefined;
  go?(item: TaskItem): void;
  current?(): TaskNow | null;
}

export interface TaskStep {
  readonly key: string;
  readonly name: string;
  readonly said?: string;
  readonly done?: boolean;
}

// what the open task's row offers for the step at hand, drawn by the page (req/shell/ground-truth/task-tools): Back and
// Skip, true where it can be pressed, false where not; its options' cogwheel, whether they are open and its hover help. One
// left out is not there. Options that are a menu are opened by the page.
export interface TaskTools {
  readonly back?: boolean;
  readonly skip?: boolean;
  readonly options?: { readonly title: string; readonly open?: boolean; readonly menu?: readonly { readonly key: string; readonly label: string }[] };
}

// options(open): asked to open or to shut, which the study does and says again; option(key): the one chosen in their menu
export interface TaskToolHooks {
  back?(): void;
  skip?(): void;
  options?(open: boolean): void;
  option?(key: string): void;
}

// req/shell/ground-truth/areas
export interface TaskAreas {
  count(): number | null;
  on(fn: (count: number) => void): void;
  place(a: number): [row: number, column: number];
  areaAt(fx: number, fy: number): number;
  box(a: number, W?: number, H?: number): [x0: number, y0: number, x1: number, y1: number];
}

export interface StudyTasks<Thing = unknown> {
  list(tasks: readonly TaskDef[] | null, hooks?: TaskHooks<Thing>): void;
  count(key: string, did: number | null, of: number | null, done?: boolean, shown?: string): void;
  open(key: string | null): HTMLLIElement | null;
  steps(key: string | null, steps?: readonly TaskStep[] | null, now?: string | null, pick?: (key: string) => void): void;
  tools(tools: TaskTools | null, hooks?: TaskToolHooks): void;
  tagging(now?: boolean): boolean;
  picked(thing: Thing | null | undefined): boolean;
  current(): TaskNow | null;
  row(key: string): HTMLLIElement | null;
  readonly areas: TaskAreas;
  ready(on: boolean, state?: "done" | "part" | "todo", title?: string): void;
}

// req/shell/processing/algorithms
export interface StudyAlgorithm {
  readonly key: string;
  readonly title: string;
  readonly about: string;
  readonly icon?: string;
  readonly default?: boolean;
  readonly precision?: number;
  readonly recall?: number;
  readonly note?: string;
  readonly stamp?: { readonly version?: string; readonly dataset_sha256: string; readonly frozen: string; readonly commit?: string } | null;
}

export interface AlgorithmChoice {
  readonly ready: Promise<readonly StudyAlgorithm[]>;
  readonly key: string | undefined;
  readonly title: string | undefined;
  readonly list: readonly StudyAlgorithm[];
  readonly default: string | undefined;
  choose(key: string): void;
  on(fn: (key: string) => void): void;
}

// req/shell/summary/download
export interface StudySummary {
  readonly over?: string;
  readonly rows: readonly SummaryRow[];
}

// req/shell/extractions/save
export type TableRow = readonly (string | number | null | undefined)[];
// one whose study keeps its panels in frames is read whole, its head first
export type StudyTable = { readonly key: string; readonly label: string; readonly suffix: string; readonly linked?: boolean }
  & ({ head(): TableRow; rows(): readonly TableRow[]; read?: undefined } | { read(): Promise<readonly TableRow[] | null> });

// req/shell/summary/mask, req/shell/data/damaged

export interface SummaryMask {
  polygons(): [x: number, y: number][][];
  inside(x: number, y: number): boolean;
  damaged(): [x: number, y: number][][];
  on(fn: () => void, signal?: AbortSignal): void;
}

// req/shell/image/keys
export interface StudyActions {
  handle(fns: { readonly [id: string]: ActionHandler }): void;
  report(states: { readonly [state: string]: boolean }): void;
  add(spec: ViewerActionSpec, signal?: AbortSignal): void;
  refresh(): void;
}

// req/shell/ground-truth/tasks: what Upload shows
// a check passed needs no level; one failed says how badly
export type TruthCheck =
  | { readonly ok: true; readonly level?: "error" | "warn"; readonly text: string; readonly grade?: boolean }
  | { readonly ok: false; readonly level: "error" | "warn"; readonly text: string; readonly grade?: boolean };

export interface TruthSubmission {
  readonly count: number;
  readonly items: readonly TruthCheck[];
  readonly empty: string;
  readonly doc?: object;
  // from a study's panel: the shell adds that only images from the store can be uploaded, and whether this one is
  readonly fromStore?: boolean;
}

// what a study's own image browser is told, and asks of the shell (req/shell/study/sandbox/image-browser): a folder by
// the ref the shell named it by
export interface BrowserOpened {
  readonly words: { readonly placeholder: string; readonly label: string; readonly hint: string };
  readonly held: boolean;
  /** a folder of the dialog's rows opened, to go down into */
  readonly folder?: { readonly ref: string; readonly name: string };
  /** offline, the images kept here are listed */
  readonly kept?: true;
  /** the link last pasted, where it is of the store, and the folder it names */
  readonly link?: string;
  readonly linked?: string;
}
export interface BrowserShell {
  link(text: string): Promise<{ readonly folder?: { readonly ref: string; readonly name: string }; readonly kept?: true }>;
  show(trail: readonly string[]): Promise<object>;
  up(ref: string): Promise<{ readonly folder?: { readonly ref: string; readonly name: string } }>;
}

export type StudyViewer = ReturnType<typeof viewer3d>;
export type RemoteStore = StudyStore;

// ---------- the shell a study receives (req/shell/study/parts) ----------

export interface ShellCommon<View extends object, Model, Action extends GtAction, Keys extends ShellKeys, Thing> {
  readonly $: Query;
  readonly state: Readonly<ShellState>;
  readonly watched: Watched<View, Model, Action, Keys>;
  readonly drag: typeof drag;
  readonly still: typeof still;
  status(text: string, err?: boolean, more?: import("../shell/status_line.js").More): void;
  /** a failure said on the status line: what failed, and why, the store's in the page's words (req/shell/status-bar/short) */
  failed(lead: string, e: unknown): void;
  // req/shell/report/action-log: the page's log, for a code the study's study.json declares in logCodes
  readonly log: { log(code: string, value?: string | number): void; count(code: string): void };
  busy(on: boolean, text?: string): void;
  statusBar(): void;
  // req/shell/steps
  step(key: string, done: boolean): void;
  notice(text: string, opts?: { signOut?: boolean }): void;
  slow(button: HTMLElement): void;
  until(kind: "opened"): Promise<OpenedMessage>;
  until(kind: `result:${string}`): Promise<ResultMessage>;
  call(action: string, args?: object, echo?: unknown): void;
  readJSON<T = Json>(key: string, fallback?: T): Json | T;
  // req/setup/settings/looks: a look the study declares, as drawn now
  look(key: string): { readonly colour: string | null; readonly width: number | null };
  // req/setup/settings/tagging: the Ring colour, the item being judged's, as drawn now
  ring(): string;
  writeJSON(key: string, value: unknown): void;
  saveFile(name: string, text: BlobPart, type?: string): Promise<void>;
  submitTruth(gt: TruthSubmission): void;
  icon(name: "done" | "part" | "todo", cls?: string): SVGSVGElement;
  readonly remote: RemoteStore;
  showImage(): void;
  outline(text: string | string[]): DocumentFragment;
  readonly svg: typeof svgEl;
  readonly el: typeof el;
  // req/shell/rendering/outside-text: markup with every value escaped for its place, and what takes it
  readonly html: typeof html;
  readonly attrs: typeof attrs;
  readonly setHTML: typeof setHTML;
  readonly nodeOf: typeof nodeOf;
  readonly timing: typeof timing;
  // req/shell/kept-lists
  readonly kept: typeof keptChildren;
  // req/shell/rendering/no-rebuild
  readonly redraw: typeof redraw;
  readonly redrawHTML: typeof redrawHTML;
  readonly replaceChanged: typeof replaceChanged;
  readonly replaceChangedHTML: typeof replaceChangedHTML;
  readonly put: typeof put;
  template(name: string): DocumentFragment;
  // req/shell/image/screen-layers
  hint(text: string | null, giveUp?: (() => void) | null): void;
  // req/shell/popups/placement
  readonly popup: typeof popup;
  readonly work: Pick<typeof work, "during" | "counting">;
  readonly settle: typeof settle;
  readonly tasks: StudyTasks<Thing>;
  readonly algorithm: AlgorithmChoice;
  // req/shell/image/views-2d
  readonly views: {
    get(): { content: "alone" | null; flat: boolean };
    set(v: { content?: "alone" | null; flat?: boolean }): void;
  };
  // req/shell/analysis/area-key
  readonly area: {
    current(frame: ((on: boolean) => void) | null): void;
    readonly framed: boolean;
  };
  readonly summary: { set(summary: StudySummary | null): void };
  readonly tables: { set(list: readonly StudyTable[] | null): void };
  readonly mask: SummaryMask;
  readonly actions: StudyActions;
  readonly viewer: StudyViewer;
  readonly study: StudyManifest;
  readonly signal: AbortSignal;
  readonly makesTruth: boolean;
}

// the shell as the page module's mount receives it
export interface StudyShell<View extends object = {}, Model = unknown, Action extends GtAction = GtAction, Doc extends object = object,
  Keys extends ShellKeys = ShellKeys, Thing = unknown> extends ShellCommon<View, Model, Action, Keys, Thing> {
  readonly page: PageState;
  readonly gt: GtLog<Model, Action, Doc>;
}

// the shell narrowed for a part (req/shell/study/parts)
export interface PartShell<View extends object = {}, Model = unknown, Action extends GtAction = GtAction, Doc extends object = object,
  Keys extends ShellKeys = ShellKeys, Thing = unknown> extends ShellCommon<View, Model, Action, Keys, Thing> {
  readonly page: PartPageState;
  readonly gt: PartGtLog<Model, Action, Doc>;
}

// ---------- what a study's modules export and return (req/shell/study/parts) ----------

export interface StoredSetting {
  readonly group: "settings";
  readonly what: string;
}

export interface StoredImage {
  readonly group: "images";
  readonly image: string;
  readonly what: string;
}

export interface MemoryHolding {
  readonly name: string;
  readonly what: string;
  readonly size: number;
}

// the page module's hooks, returned from its mount
export interface StudyHooks<Shared extends object = {}> {
  readonly shared?: Shared;
  ready?(info: Json): void;
  opening?(name: string, source: ImageSource): void;
  opened?(meta: OpenedMeta): void;
  result?(action: string, meta: Json, bytes: Uint8Array | null, echo: unknown): void;
  error?(): void;
  // req/shell/processing/runner
  starting?(action: string, algorithm: { readonly key: string; readonly title?: string }): object | void | Promise<object | void>;
  settled?(): Promise<void> | void;
  holds?(message: WorkerAnswer): boolean;
  idle?(): void;
  // req/shell/resources-dialog
  stored?(key: string): StoredSetting | StoredImage | null;
  memory?(): readonly MemoryHolding[];
}

// req/shell/image/menu
export type MenuItem =
  | { readonly label: string; run(): void }
  | { readonly label: string; readonly why: string }
  | { readonly note: string };

// each part's hooks, taken from that part alone
export interface PartHooks<Thing = unknown, Doc extends object = object> {
  "model-view-layer": {
    pickAt?(event: MouseEvent): Thing | null | undefined;
    pick?(thing: Thing | null): void;
    open?(thing: Thing): void;
    zoomed?(): void;
    // req/shell/analysis/modes
    showTruth?(doc: Doc): string | Promise<string>;
    dropTruth?(): void;
  };
  "model-edit-layer": { capturesPointer?(): boolean };
  "ground-truth-tasks": { blank?(): Doc | null | undefined | Promise<Doc | null>; step?(dir: number): void };
  "context-menu": { menuAt?(event: MouseEvent): readonly MenuItem[] | Promise<readonly MenuItem[]> | null | undefined };
  "summary-box": {};
}

export type PartName = keyof PartHooks;

// a part's module, in the folder named by its part
export interface StudyPartModule<Hooks extends object, Shell, Shared extends object = {}> {
  readonly panels?: string;
  readonly style?: string;
  // req/shell/study/viewer-choice: the model layers' alone
  readonly on3d?: boolean;
  mount(shell: Shell, shared: Frozen<Shared>): Hooks | void | Promise<Hooks | void>;
}

export type StudyParts<Shell = PartShell, Shared extends object = {}, Thing = unknown, Doc extends object = object> = {
  readonly [P in PartName]?: StudyPartModule<PartHooks<Thing, Doc>[P], Shell, Shared>;
};

// a study's page module, web/<id>.js
export interface StudyPageModule<View extends object = {}, Model = unknown, Action extends GtAction = GtAction, Doc extends object = object,
  Keys extends ShellKeys = ShellKeys, Thing = unknown, Shared extends object = {}> {
  readonly viewState: View;
  readonly parts?: StudyParts<PartShell<View, Model, Action, Doc, Keys, Thing>, Shared, Thing, Doc>;
  readonly panels?: string;
  readonly style?: string;
  mount?(shell: StudyShell<View, Model, Action, Doc, Keys, Thing>): StudyHooks<Shared> | void | Promise<StudyHooks<Shared> | void>;
}

// What Study Setup's parts share: the study on show, what the page lends them, and what each answers.

import type { StudyManifest, StudyMeasure } from "../study/study_contract.js";
import type { StudyChannel } from "../formats/channels.js";
import type { Query } from "../shell/page.js";
import type { StoreUser } from "../shell/account.js";
import type { NetworkCalls } from "../shell/network_calls.js";
import type { StudyPlace } from "../shell/study_stage.js";
import type { Action } from "../shell/stages.js";
import type { Store } from "../storage/storage.js";
import type { sizeText } from "../base/text.js";
import type { still } from "../base/motion.js";

// the study on show: its study.json completed, which the page changes in place as its settings are read and written
export type SetupStudy = { -readonly [K in keyof Omit<StudyManifest, "channels" | "results">]: StudyManifest[K] } & {
  channels: StudyChannel[];
  results?: { measures: StudyMeasure[] };
};

// what the page lends its parts
export interface Lent {
  $: Query;
  sizeText: typeof sizeText;
  still: typeof still;
  status: (text: string, err?: boolean, more?: import("../shell/status_line.js").More) => void;
  /** a failure said on the status line: what failed, and why (req/shell/status-bar/short) */
  failed: (lead: string, e: unknown) => void;
  remote: Store;
  systems: ReturnType<typeof import("../storage/systems.js").registry>;
  account: StoreUser;
  place: StudyPlace;
  calls: NetworkCalls;
  working: (btn: HTMLButtonElement, action: () => Promise<unknown>) => Promise<void> | undefined;
  sha256: (bytes: BufferSource) => Promise<string>;
  savedImage: Store["kept"];
  stageAllows: (action: Action) => boolean;
  throttle: () => void;
  folderPreviews: Store["previews"];
  /** the study file's settings changed elsewhere: read afresh, and every panel shows them */
  settingsMoved: () => Promise<void>;
  foldersChanged: (names: ReadonlyMap<string, string>) => Promise<void> | undefined;
  /** the study's images, as Images & Models lists them */
  images: StudyImages;
  imageAddress: (image: { sha?: string | null }, options?: { model?: boolean }) => string | null;
}

export interface StudyImages {
  /** the TIFFs, once the study's folders are listed */
  tiffs(): Promise<{ id: string; name: string }[]>;
  /** whether the previews know of a stack */
  stacks(): boolean;
  /** how many images are in the study by that listed folder alone; null where not known */
  onlyBy(folder: string): number | null;
  /** the images selected, in Images & Models */
  pick(ids: string[]): void;
}

// what the page tells each part, each only where the part listens for it
export interface Part {
  signedIn?(): void;
  open?(on: boolean): void;
  mount?(m: SetupStudy): void;
  stageChanged?(): void;
  show?(on: boolean): void;
}

// a panel of the settings' sub-tabs or of Images & Models
export interface Panel extends Part {
  el: HTMLElement;
  mount(m: SetupStudy): void;
  open(on?: boolean): void;
  stageChanged(): void;
  show(on: boolean): void;
}

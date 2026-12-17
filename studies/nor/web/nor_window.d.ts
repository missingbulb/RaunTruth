// What the NoR Finder's page leaves on the window: the hooks its page tests drive it by from outside (nor.js, cards.js),
// and the painter of the lab's TIFFs as they download (peek.js).
import type { Painter } from "../../../web/study/study_contract.js";

export interface NorPeek {
  painter: Painter;
  blobArea(v: ArrayLike<number>, W: number, H: number): number;
}

declare global {
  interface Window {
    nor?: { [hook: string]: unknown };
  }
  var NorPeek: NorPeek;
}

export {};

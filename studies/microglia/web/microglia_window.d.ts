// What the Microglia Finder's page module leaves on the window for the study's page tests, which drive it from outside.
import type { Model, Doc } from "./model/gt_actions.js";
import type { Step } from "./model/walk.js";

declare global {
  interface Window {
    microglia: {
      model(): Model | null;
      document(): Doc | null;
      walk(): Pick<Step, "key" | "a" | "t" | "done">[];
      current(): { cur: string | null | undefined; area: number | null; sel: string | null };
    };
  }
}

export {};

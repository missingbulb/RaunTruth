// The NoR Finder's GT actions module is what the shell's GtActionsModule asks of a study's (req/shell/ground-truth/history).
import type { NorGtActions } from "./model/gt_actions.js";

type Conforms<T extends NorGtActions> = T;
export type NorGtActionsModule = Conforms<typeof import("./model/gt_actions.js")>;

// The Microglia Finder's GT actions module is what the shell's GtActionsModule asks of a study's (req/shell/ground-truth/history).
import type { GtActionsModule } from "../../../web/study/study_contract.js";
import type { Model, Action, Doc, Output } from "./model/gt_actions.js";

type Holds<Contract, Module extends Contract> = Module;
export type GtActionsHeld = Holds<GtActionsModule<Model, Action, Doc, Output>, typeof import("./model/gt_actions.js")>;

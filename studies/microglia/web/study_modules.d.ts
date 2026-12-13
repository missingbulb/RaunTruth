// The Microglia Finder's modules the shell loads by name, held to the study contract.
import type { GtActionsModule, StudyPageModule } from "../../../web/study/study_contract.js";
import type { Model, Action, Doc, Output } from "./model/gt_actions.js";
import type { MgView, MgKeys, MgShared } from "./microglia.js";

type Holds<Contract, Module extends Contract> = Module;

export type GtActionsHeld = Holds<GtActionsModule<Model, Action, Doc, Output>, typeof import("./model/gt_actions.js")>;
export type PageHeld = Holds<StudyPageModule<MgView, Model, Action, Doc, MgKeys, string, MgShared>, typeof import("./microglia.js")>;

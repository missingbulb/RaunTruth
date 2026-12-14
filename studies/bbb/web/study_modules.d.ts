// The BBB Leakage study's modules the shell loads by name, held to the study contract.
import type { GtActionsModule, StudyPageModule } from "../../../web/study/study_contract.js";
import type { Model, Action, Doc, Output } from "./model/gt_actions.js";
import type { BbbView, BbbKeys, BbbShared } from "./bbb.js";

type Holds<Contract, Module extends Contract> = Module;

export type GtActionsHeld = Holds<GtActionsModule<Model, Action, Doc, Output>, typeof import("./model/gt_actions.js")>;
export type PageHeld = Holds<StudyPageModule<BbbView, Model, Action, Doc, BbbKeys, string, BbbShared>, typeof import("./bbb.js")>;

// Study Setup's Article section (req/setup/settings): the link of the study's article, kept in the settings file, last on the page.
"use strict";
import { fieldsPanel, ARTICLE } from "./study.js";
/** @import { Lent, Panel } from "../setup_parts.js" */

/**
 * @param {Lent} lent
 * @returns {Panel}
 */
export const panel = (lent) => fieldsPanel(lent, "article", ARTICLE);

// The counts of areas each way a study's ground truth may be walked through (req/shell/ground-truth/areas), 1 the whole field: what the
// study page's Areas menu offers and Study Setup's Models sets.
"use strict";

export const COUNTS = [1, 2, 3, 4, 5, 6, 8, 10];

/** @param {number} k */
export const countLabel = (k) => (k === 1 ? "The whole field" : `${k} × ${k}`);

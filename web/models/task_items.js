// Which of the task items a thing on the image is, a pick on it opens (req/shell/ground-truth/selection).
/** @typedef {{ task: string, step?: string | null, item: unknown, done?: boolean }} TaskItem */

// of [{task, step, item, done}], the first not done, else the first
/** @template {TaskItem} T @param {readonly T[]} items @returns {T | null} */
export const firstOpen = (items) => items.find((e) => !e.done) ?? items[0] ?? null;

// A study's Analysis Tasks said from its panel (req/shell/ground-truth/tasks, req/shell/study/sandbox/panels): what they
// are, how far each has got and which is open, as the page draws them; what the user does to them comes back to the
// study's own hooks. The walk's tiles on the minimap, and the upload's checklist, go the same way.
import { firstOpen } from "../../models/task_items.js";
import * as Areas from "../../models/gt_areas.js";
/** @import { TaskItem } from "../../models/task_items.js" */
/** @import { TaskTools, TaskToolHooks } from "../../study/study_contract.js" */

/** @typedef {{ task: string, step?: string | null, item: unknown }} Now the open task's item */
/**
 * @typedef {object} Hooks
 * @property {(key: string) => void} [pick]
 * @property {() => void} [submit]
 * @property {(on: boolean) => void} [tagging]
 * @property {(key: string) => void} [untick]
 * @property {(thing: unknown) => readonly TaskItem[] | null | undefined} [itemsOf]
 * @property {(item: TaskItem) => void} [go]
 * @property {(dir: number) => void} [swipe]  the image swiped sideways, on (1) or back (-1)
 */
/** @typedef {{ mark: "done" | "part" | "", title: string }} AreaSaid */

/** @param {{ tell: (kind: string, p?: unknown) => void }} deps */
export function panelTasks({ tell }) {
  /** @type {Hooks} */
  let hooks = {};
  let toolHooks = /** @type {TaskToolHooks} */ ({});
  let offered = "null"; // the tools as last told
  let stepped = /** @type {((key: string) => void) | undefined} */ (undefined), pickArea = /** @type {((a: number) => void) | undefined} */ (undefined);
  const given = (/** @type {object} */ o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  /** @type {{ [what: string]: (p: { key: string, on: boolean, thing: unknown, dir: number }) => void }} */
  const DID = {
    pick: ({ key }) => hooks.pick?.(key), submit: () => hooks.submit?.(), tagging: ({ on }) => hooks.tagging?.(on), untick: ({ key }) => hooks.untick?.(key), step: ({ key }) => stepped?.(key),
    swipe: ({ dir }) => hooks.swipe?.(dir),
    back: () => toolHooks.back?.(), skip: () => toolHooks.skip?.(), options: ({ on }) => toolHooks.options?.(on), option: ({ key }) => toolHooks.option?.(key),
    // a thing picked on the image opens its task at it (req/shell/ground-truth/selection)
    thing: ({ thing }) => { const e = firstOpen(hooks.itemsOf?.(thing) ?? []); if (e) hooks.go?.(e); },
  };
  return {
    handlers: {
      /** @param {{ what: string, key: string, on: boolean, thing: unknown, dir: number }} p */
      "tasks.did": (p) => { DID[p.what](p); },
      /** @param {{ a: number }} p */
      "area.pick": ({ a }) => { pickArea?.(a); },
    },
    // what is still to do, for the page's Upload dialog, once its button was pressed
    submit: (/** @type {object} */ checks) => tell("submit", checks),
    api: Object.freeze({
      /** @param {readonly { key: string, name: string, title?: string }[] | null} tasks @param {Hooks} [h] */
      list(tasks, h = {}) { hooks = { ...hooks, ...h }; tell("tasks.list", { tasks: tasks && tasks.map(({ key, name, title }) => given({ key, name, title })), unticks: !!hooks.untick, items: !!(hooks.itemsOf && hooks.go) }); },
      /** @type {(key: string, did: number | null, of: number | null, done?: boolean, shown?: string) => void} */
      count: (key, did, of, done, shown) => tell("tasks.count", given({ key, did, of, done, shown })),
      // the task open, the panel under its row, and its item; null for none
      /** @param {Now | null} now */
      open(now) { tell("tasks.open", { key: now?.task ?? null }); tell("tasks.now", { now: now && given({ task: now.task, step: now.step, item: now.item ?? null }) }); },
      /** @type {(key: string | null, steps?: readonly { key: string, name: string, said?: string, done?: boolean }[] | null, now?: string | null, pick?: (key: string) => void) => void} */
      steps(key, steps, now, pick) { stepped = pick; tell("tasks.steps", { key, steps: (steps ?? []).map(({ key: k, name, said, done }) => given({ key: k, name, said, done })), now: now ?? null }); },
      // Back, Skip and the options' cogwheel, drawn by the page on the open task's row; null for none
      /** @type {(tools: TaskTools | null, hooks?: TaskToolHooks) => void} */
      tools(tools, h) {
        if (h) toolHooks = h;
        const now = tools && given({ back: tools.back, skip: tools.skip, options: tools.options && given({ open: tools.options.open, title: tools.options.title, menu: tools.options.menu?.map(({ key, label }) => ({ key, label })) }) }), says = JSON.stringify(now);
        if (says === offered) return;
        offered = says;
        tell("tasks.tools", { tools: now });
      },
      /** @type {(on: boolean, state?: "done" | "part" | "todo", title?: string) => void} */
      ready: (on, state, title) => tell("tasks.ready", given({ on, state, title })),
      // the tiles the walk takes, n each way: where each is, and on the minimap how far each has got
      areas: Object.freeze({
        place: Areas.place, areaAt: Areas.areaAt, box: Areas.box,
        /** @param {{ n: number, now: number | null, state(a: number): AreaSaid, pick(a: number): void } | null} map */
        map(map) { pickArea = map?.pick; tell("area.map", { map: map && { n: map.n, now: map.now, areas: Array.from({ length: map.n * map.n }, (_, a) => { const { mark, title } = map.state(a); return { mark, title }; }) } }); },
        // the tile being worked in, framed, which key T leaves for the whole image; still: the view left as it is, the
        // tile only what T frames; null for none
        /** @param {readonly number[] | null} box @param {number} [fill] @param {{ still?: boolean, plain?: boolean }} [how] */
        current: (box, fill, { still, plain } = {}) => tell("area.current", given({ box: box && [...box], fill, still, plain })),
      }),
    }),
  };
}

// The round's gate: since the last round, did a person's work add something a round can build on?
// `substantive-change` cannot ask it, since most of what lands here is the page and its tests.
// A round that ran on the calendar alone found only upkeep to do.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MATERIAL = [
  /^studies\/[^/]+\/(algorithm|lab|docs\/literature)\//,
  /^studies\/[^/]+\/scorer\.py$/,
  /^lab\/trick_pool\//,
  /^lab\/recipe_book\/recipes\//,
];
// A list is judged by its dated items below: closing or re-wording one adds nothing.
const NOT_MATERIAL = /(^|\/)(test_[^/]*|conftest\.py|README\.md|frontier\.yaml)$/;
const LIVE_LIST = /^(lab\/improvement|studies\/[^/]+\/lab)\/frontier\.yaml$/;
// The owner's merge of a task's pull request repeats its files and carries no task mark.
const TASK_MERGE = /^Merge pull request #\d+ from [^/\s]+\/claudinite\//;
const DAY_MS = 24 * 60 * 60 * 1000;

function filesPeopleChanged(commits) {
  const theirs = commits.filter((c) => !c.task && !TASK_MERGE.test(c.message ?? ''));
  return [...new Set(theirs.flatMap((c) => c.files ?? []))].sort();
}

function newItems(root, list, since) {
  if (!existsSync(join(root, list))) return [];
  const items = readFileSync(join(root, list), 'utf8').split(/^- id: /m).slice(1);
  return items.filter((i) => (/^ {2}added: '?(\d{4}-\d\d-\d\d)/m.exec(i)?.[1] ?? '') >= since)
    .map((i) => `${list}: ${i.split('\n')[0]}`);
}

export const terms = {
  'improvement-material-added': {
    signals: ['commits'],
    holds(signals, { now, windowDays }) {
      const list = signals?.commits?.list;
      if (!Array.isArray(list)) return { error: 'the commits since the last round could not be read' };
      const since = new Date(new Date(now).getTime() - windowDays * DAY_MS).toISOString().slice(0, 10);
      const root = process.env.CLAUDINITE_REPO_ROOT || process.cwd();
      const changed = filesPeopleChanged(list);
      const files = changed.filter((f) => MATERIAL.some((m) => m.test(f)) && !NOT_MATERIAL.test(f));
      const items = changed.filter((f) => LIVE_LIST.test(f)).flatMap((f) => newItems(root, f, since));
      if (!files.length && !items.length) {
        return { holds: false, reason: 'nothing a round can build on was added since the last one' };
      }
      return {
        holds: true,
        reason: `${files.length} files and ${items.length} live-list items a round can build on`,
        context: [`Changed since the last round: ${files.join(', ') || 'no file'}`,
          `New on the live lists: ${items.join('; ') || 'no item'}`],
      };
    },
  },
};

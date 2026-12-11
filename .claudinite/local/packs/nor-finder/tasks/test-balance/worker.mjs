import { spawnSync } from 'node:child_process';
import { fail, requestAgent } from '@claudinite/sdk';

const UNEVEN = 1;

export async function worker({ root, repo, log }) {
  const tool = (name, ...args) => spawnSync('python3', [`dev/tools/test-image/${name}.py`, ...args], { cwd: root, encoding: 'utf8' });
  for (const name of ['shard', 'reads']) {
    const measured = tool(name, 'measure', repo);
    if (measured.status !== 0) fail('failure', (measured.stderr || measured.stdout).trim());
    log(measured.stdout.trim());
  }
  const checked = tool('shard', 'check');
  if (checked.status !== 0 && checked.status !== UNEVEN) fail('failure', checked.stderr.trim());
  // even or not, the fresh times and map are the quick loop's and are delivered; the regrouping is the uneven week's alone
  return requestAgent({ reason: checked.stdout.trim() });
}

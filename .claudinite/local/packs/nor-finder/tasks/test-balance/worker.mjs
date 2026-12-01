import { spawnSync } from 'node:child_process';
import { git, fail, requestAgent } from '@claudinite/sdk';

const UNEVEN = 1;

export async function worker({ root, repo, log }) {
  const shard = (...args) => spawnSync('python3', ['dev/tools/test-image/shard.py', ...args], { cwd: root, encoding: 'utf8' });
  const measured = shard('measure', repo);
  if (measured.status !== 0) fail('failure', (measured.stderr || measured.stdout).trim());
  log(measured.stdout.trim());
  const checked = shard('check');
  if (checked.status === UNEVEN) return requestAgent({ reason: checked.stdout.trim() });
  if (checked.status !== 0) fail('failure', checked.stderr.trim());
  log(checked.stdout.trim());
  // even: the fresh times are read and left, the checkout as the run found it
  await git('checkout', '--', 'dev/tools/test-image/long_test_durations.json');
}

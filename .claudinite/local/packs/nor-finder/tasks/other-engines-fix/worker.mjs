import { spawnSync } from 'node:child_process';
import { fail, requestAgent } from '@claudinite/sdk';

const FAILED = 1;

export async function worker({ root, repo, log }) {
  const read = spawnSync('python3', ['dev/tools/build/other_engines.py', 'last', repo], { cwd: root, encoding: 'utf8' });
  if (read.status !== 0 && read.status !== FAILED) fail('failure', (read.stderr || read.stdout).trim());
  log(read.stdout.trim());
  if (read.status === FAILED) return requestAgent({ reason: read.stdout.trim() });
}

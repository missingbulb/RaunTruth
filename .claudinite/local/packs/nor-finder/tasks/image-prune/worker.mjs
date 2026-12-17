import { spawnSync } from 'node:child_process';
import { fail } from '@claudinite/sdk';

const DAYS = '14';

export async function worker({ root, repo, log }) {
  const run = (cmd, args) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8' });
  const must = (what, done) => {
    if (done.status !== 0) fail('failure', `${what}: ${(done.stderr || done.stdout).trim()}`);
    return done.stdout.trim();
  };
  // main's image, its tag without the engine, as the test image workflow names it
  const image = `ghcr.io/${repo.toLowerCase()}/tests:${must('image tag', run('python3', ['dev/tools/test-image/inputs.py', '--tag']))}`;
  must('registry login', run('sh', ['-c', 'echo "$GITHUB_TOKEN" | docker login ghcr.io -u "${GITHUB_ACTOR:-claudinite}" --password-stdin']));
  log(must('prune', run('python3', ['dev/tools/test-image/prune.py', image, DAYS])));
}

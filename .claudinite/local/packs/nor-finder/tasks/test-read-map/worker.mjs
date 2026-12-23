import { spawnSync } from 'node:child_process';
import { fail, git } from '@claudinite/sdk';

const READS = '.pytest_cache/test-reads';
// what the executor's workflow keeps as an artifact once the run ends
const MAP = '.claudinite/temp/test-read-map/map.json';

export async function worker({ root, repo, log }) {
  const must = (what, cmd, args) => {
    const done = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (done.status !== 0) fail('failure', `${what}: ${`${done.stdout || ''}\n${done.stderr || done.error || ''}`.trim().slice(-3000)}`);
    return done.stdout.trim();
  };

  const fetched = await git('fetch', '--quiet', 'origin', 'main');
  if (fetched.code !== 0) fail('failure', `git fetch: ${fetched.stderr.trim()}`);
  must('checkout main', 'git', ['checkout', '--quiet', '-B', 'main', 'FETCH_HEAD']);

  const tag = must('image tag', 'python3', ['dev/tools/test-image/inputs.py', '--tag']);
  const image = `ghcr.io/${repo.toLowerCase()}/tests:${tag}-chromium`;
  must('registry login', 'sh', ['-c', 'echo "$GITHUB_TOKEN" | docker login ghcr.io -u "${GITHUB_ACTOR:-claudinite}" --password-stdin']);
  must(`pull ${image}`, 'docker', ['pull', '--quiet', image]);
  must('the quick loop\'s tests on main', 'sh', ['-c', `TEST_READS=${READS} sh dev/tools/test-image/run.sh "$0"`, image]);
  log(must('fold', 'python3', ['dev/tools/test-image/reads.py', 'fold', READS, MAP]));
}

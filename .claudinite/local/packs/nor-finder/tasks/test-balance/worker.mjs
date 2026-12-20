import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commitMessage, fail, git, requestAgent } from '@claudinite/sdk';

const UNEVEN = 1, WAITING = 1;
// written by the run, then committed: each test's time and what each test read, each study's part in its own folder
const DATA = ['dev/tools/test-image/long_test_durations.json', 'dev/tools/test-image/test_reads.GENERATED.json',
  'studies/*/test-records/long_test_durations.json', 'studies/*/test-records/test_reads.GENERATED.json'];
const READS = '.pytest_cache/test-reads';

async function remote(...args) {
  const r = await git(...args);
  if (r.code !== 0) fail('failure', `git ${args[0]}: ${r.stderr.trim()}`);
  return r.stdout;
}

export async function worker({ root, repo, target, log }) {
  const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
  const tool = (name, ...args) => run('python3', [`dev/tools/test-image/${name}.py`, ...args]);
  const must = (what, done) => {
    if (done.status !== 0) fail('failure', `${what}: ${(done.stderr || done.stdout || '').trim().slice(-2000)}`);
    return done.stdout.trim();
  };

  await remote('fetch', '--quiet', 'origin', 'main');
  must('checkout main', run('git', ['checkout', '--quiet', '-B', 'main', 'FETCH_HEAD']));

  // every test, on main's Chromium image, as a pull request's runners run them together
  const image = `ghcr.io/${repo.toLowerCase()}/tests:${must('image tag', tool('inputs', '--tag'))}-chromium`;
  must('registry login', run('sh', ['-c', 'echo "$GITHUB_TOKEN" | docker login ghcr.io -u "${GITHUB_ACTOR:-claudinite}" --password-stdin']));
  must(`pull ${image}`, run('docker', ['pull', '--quiet', image]));
  const out = join(mkdtempSync(join(tmpdir(), 'test-balance-')), 'run.log');
  const fd = openSync(out, 'w');
  const tested = run('sh', ['-c', `DURATIONS=0 TEST_READS=${READS} sh dev/tools/test-image/run.sh "$0"`, image], { stdio: ['ignore', fd, fd] });
  closeSync(fd);
  if (tested.status !== 0) fail('failure', `the tests failed on main:\n${readFileSync(out, 'utf8').slice(-3000)}`);

  log(must('durations', tool('durations', out)));
  log(must('reads fold', tool('reads', 'fold', READS)));
  const checked = tool('shard', 'check');
  if (checked.status !== 0 && checked.status !== UNEVEN) fail('failure', checked.stderr.trim());
  const report = must('waits report', tool('waits', 'report', out));
  const waited = tool('waits', 'check', out);
  if (waited.status !== 0 && waited.status !== WAITING) fail('failure', (waited.stderr || waited.stdout).trim());

  // the map is the quick loop's and is delivered every week; the times, judged fresh above, only on the uneven week
  // that regroups by them; the waits' fixing is the week's that names a test waiting
  if (checked.status === 0) must('keep the times', run('git', ['checkout', '--', ...DATA.filter((d) => d.endsWith('long_test_durations.json'))]));
  must(`branch ${target.branch}`, run('git', ['checkout', '--quiet', '-B', target.branch]));
  must('add', run('git', ['add', '--', ...DATA]));
  if (run('git', ['diff', '--cached', '--quiet']).status !== 0) {
    must('commit', run('git', ['-c', 'user.name=claudinite[bot]', '-c', 'user.email=claudinite@users.noreply.github.com', 'commit', '--quiet', '-m', commitMessage('Test times and read map from a full run on main')]));
  }
  await remote('push', '--quiet', 'origin', `HEAD:refs/heads/${target.branch}`);
  must('checkout main', run('git', ['checkout', '--quiet', 'main']));
  return requestAgent({ reason: [checked.stdout.trim(), waited.stdout.trim(), report].join('\n\n') });
}

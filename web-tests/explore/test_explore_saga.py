"""The explorer walked whole, once, as a page's start costs more than several steps of it: an owner's walk and a
member's, their steps written here, a stranger's drawn from a seed, and two people's sessions, a user's and a security
tester's, side by side. Every step has to have been done, and each walk to have found just what was planted in it:
whatever else it finds is a false alarm. What each step proves beyond that is checked under its name.

How it works: the explorer runs as Node scripts in a process, on worlds prepared once under a file lock. The walks are
replays of the steps below, faults planted in the page (explore/world.mjs); the sessions take their commands over HTTP, as
their own client sends them, and through that client once. The checks read what the walks and sessions wrote to disk,
steps, pictures and logs, and all of them are made before the test fails, so one run tells everything that broke.
"""
import concurrent.futures
import hashlib
import json
import os
import re
import subprocess
import traceback
import urllib.error
import urllib.request

import pytest
from PIL import Image, ImageChops

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver
WORLDS = os.path.join(HERE, 'worlds')
BRIEFS = os.path.join(HERE, '..', '..', '.claudinite', 'local', 'packs', 'nor-finder', 'skills', 'exploring-the-ui')
# the longest of the walks, on a loaded runner, well inside this
WALK_SECONDS = 300
CHROMIUM = os.environ.get('PW_ENGINE', 'chromium') == 'chromium'


class Told:
    """The checks made, each a sentence: those that failed are kept, and the rest still made."""

    def __init__(self):
        self.failed = []

    def check(self, held, says, seen=None):
        if not held:
            self.failed.append(f'{says}\n    seen: {str(seen)[:1500]}')

    def chapter(self, tell, *args):
        """A lane's story: where it breaks off, what it had not told yet is lost, and said to be."""
        try:
            tell(self, *args)
        except Exception:
            self.failed.append(f'{tell.__name__} broke off:\n{traceback.format_exc()}')


# ---------- walks ----------

def explore(out, *args):
    """A walk by the explorer's own command: its run, as it wrote it, and its exit code."""
    r = run_driver(os.path.join(HERE, 'explore.mjs'), '--out', str(out), '--quiet', *args, timeout=WALK_SECONDS, check=False)
    if r.returncode == 2:
        pytest.skip(r.stderr.strip())
    # an uncaught error also exits 1, before the walk is written
    assert r.returncode in (0, 1) and (out / 'steps.json').exists(), r.stdout + r.stderr
    return json.loads((out / 'steps.json').read_text(encoding='utf-8')), r.returncode


def click(key, **more):
    return {'kind': 'click', 'key': key, **more}


def event(name, n=0, **more):
    return {'kind': 'event', 'event': name, 'n': n, **more}


ESCAPE = {'kind': 'key', 'press': 'Escape'}
MEMORY = click('#usage-dlg > form > div:nth-of-type(1) > div > button:nth-of-type(2)')

# from Study Setup's page: what the world does and what it leads the page to say, then the study's own changes
OWNER = [
    ('offline', event('offline')), ('online', event('online')), ('throws', click('#user-menu > summary')), ('its menu closes', ESCAPE),
    # reads the model's format from the public repo, which holds every study's schema: one it does not is a 404 found
    ('Folders & sources', click('#setup-rail a:has-text("Folders & sources")')), ('back to the images', click('#setup-rail > a')),
    ('an image ticked', click('#images-rows .img-row input')),
    ('a tag refused', {'kind': 'fill', 'key': '#detail-pane .tag-field input', 'value': '-1', 'enter': True}),
    ('the tag refused again', click('#detail-pane > div > div:nth-of-type(2) > button', text='Add')),
    ('the token ends', event('expireToken')), ('Google will say no', event('googleAnswers', 1)),
    ('the stage menu', click('#stage-menu > summary')), ('promote', click('#stage-up', text='Promote')), ('promote, sure', click('#stage-change-go', text='Promote')),
    ('Google will say yes', event('googleAnswers', 0)), ('signed back in', click('#sign-in-again', text='Sign back in')),
    ('the planted write', click('#theme')),
    ('to the study', event('visit', to='/web/teststudy')),
    ('the images', click('#load-remote')), ('an image removed elsewhere', event('driveRemoved', 1)),
    ('it is picked', click('#remote-list > button:nth-of-type(1)')), ('it is opened', click('#remote-open')), ('the images close', ESCAPE),
    ('Google throttles', event('driveThrottles', 0)), ('the account menu', click('#user-menu > summary')), ('signed out', click('#sign-out')), ('its page, throttled', event('visit', to='/web/teststudy')),
    ('without an account', click('#welcome-anonymous')), ('its images, throttled', click('#load-remote')), ('they close', ESCAPE),
    ('Google throttles no more', event('driveThrottles', 1)),
    ('to the viewer', event('visit', to='/web/viewer')), ('no account there either', click('#welcome-anonymous')),
    ('the ways to load', click('#load-more')), ('a stack opens', click('#load-ways > [data-from="local"]', file='stack')), ('flipped to 2D', click('#swap-key')), ("the viewer's link row", click('#load-remote')), ('the link row closes', ESCAPE),
    ('the account menu again', click('#user-menu > summary')), ('to sign in', click('#sign-in')), ('with Google', click('#sign-in-google')), ("Google's window", click('#guide-go')),
    ('to Study Setup', event('visit', to='/web/setup?study=teststudy')),
    ('People & sharing', click('#setup-rail a:has-text("People & sharing")')),
    ('fix the sharing', click('#sharing-corrections > li:nth-of-type(1) > div:nth-of-type(1) > button', text='Fix: Make it shared with named people only')),
    ('restrict it', click('#sharing-dlg-go', text='Restrict')), ('Study Setup again', event('reload')),
    ('About', click('#setup-rail a:has-text("About")')),
    ('renamed', {'kind': 'fill', 'key': '#set-name', 'text': 'TestStudy', 'value': 'Renamed', 'enter': True}),
    # each takes the first file a person may have removed, so together they take every one, and the last finds none
    *[(f'removed elsewhere {k}', event('driveRemoved', 0)) for k in range(10)], ('none left to remove', event('driveRemoved', 0)),
]
# the page past its window's edge while offline alone; a control that throws; and a write at the tenth click of a visit
OWNER_PLANTS = ['style:.offline { min-width: 4000px } html, body { overflow: visible !important }', 'throw:#user-menu > summary', 'write:10']

# from the study's page, on a private study
MEMBER = [
    ('Resources', click('#sb-res-icon')), ('install', click('#offline-install')), ('install again', click('#offline-install')),
    ('keep a study offline', click('#storage-list > details:has-text("Bookshelf") > summary .make-offline')), ('that box closes', ESCAPE),
    ('Memory', MEMORY), ('Memory again', MEMORY), ('Resources closes', ESCAPE),
    ('the versions', click('#sb-version')), ('a tip', click('#history-list button', text='Tip')), ('the next tip', click('#tip-dlg-next')), ('the tip closes', ESCAPE), ('the versions close', ESCAPE),
    ('the images', click('#load-remote')), ('one is picked', click('#remote-list > button:nth-of-type(1)')), ('it is opened', click('#remote-open')),
    ('a click on it', {'kind': 'canvas', 'key': '#base', 'at': [0.4, 0.6]}), ('a drag on it', {'kind': 'drag', 'key': '#base', 'at': [0.3, 0.3], 'to': [0.7, 0.6]}),
    ("the image's box", click('#image-box > div:nth-of-type(1) > h2')), ('its details', click('#file-name')),
    ('offline', event('offline')), ('Start New offline', click('#annotate-scratch')),
    ('the studies', click('#study-menu > summary')), ('another study offline', click('#study-list > div:nth-of-type(2) > a')),
    ('reloaded offline', event('reload')), ('online, off the app', event('online')), ('back to the app', event('returnToApp')),
    ('the token ends', event('expireToken')), ('the images, signed back in', click('#load-remote')),
    ('another is picked', click('#remote-list > button:last-of-type')), ('that is opened', click('#remote-open')),
    ('the account menu', click('#user-menu > summary')), ('signed out', click('#sign-out')), ('Start New signed out', click('#annotate-scratch')), ('Edit History', click('#history-btn')),
    ('the account menu again', click('#user-menu > summary')), ('to sign in', click('#sign-in')), ('with Google', click('#sign-in-google')), ("Google's window", click('#guide-go')),
    ('Resources again', click('#sb-res-icon')), ('offline again', event('offline')), ('keep this study', click('#storage-list > details:has-text("TestStudy") > summary .make-offline')),
    ('access taken away', event('accessRemoved')), ('online again', event('online')), ('the page anew', event('reload')), ('the images, refused', click('#load-remote')),
]


def walk(at, world, named, plants=()):
    """The named steps walked in a world: its run, and each step by its name."""
    at.mkdir()
    # the steps past the one the walk is told to stop at are not taken
    beyond = [('never taken', click('#none-such'))]
    plan = {'world': {'name': world, 'path': os.path.join(WORLDS, world + '.json')}, 'seed': 1, 'focus': [], 'plants': list(plants),
            'steps': [{'i': i, 'action': {'family': 'a control', 'file': 'png', 'confirm': True, **a}} for i, (_, a) in enumerate(named + beyond)]}
    (at / 'plan.json').write_text(json.dumps(plan), encoding='utf-8')
    run, _ = explore(at / 'run', '--replay', str(at / 'plan.json'), '--upto', str(len(named) - 1))
    assert len(run['steps']) == len(named), len(run['steps'])
    return run, dict(zip([n for n, _ in named], run['steps']))


def walked_well(told, who, run, steps, fails=(), finds=()):
    """Every step was done but those that fail, and the walk found just what it should, each at the steps it should."""
    for name, s in steps.items():
        told.check(bool(s['error']) == (name in fails), f'{who}: "{name}" ' + ('fails' if name in fails else 'is done'), s['error'])
    found = sorted((f['class'], f['oracle'], [n for n, s in steps.items() if s['i'] in f['steps']]) for f in run['findings'])
    told.check(found == sorted(finds), f'{who} finds just what is wrong: {sorted(finds)}', [(f['class'], f['oracle'], f['steps'], f['what'][:300]) for f in run['findings']])


def heard(step):
    return '\n'.join(m['line'] for m in step['heard'])


def browser_said(words, step):
    """Whether the browser's own line for a refusal was heard: another engine words it otherwise, or says none."""
    return not CHROMIUM or words in heard(step)


def nothing_changed(told, who, steps, *names):
    """A press that proves a silent control is not called dead: one that changed something would prove nothing."""
    for name in names:
        told.check(not steps[name]['change']['categories'] and not steps[name]['change']['controls']['changed'], f'{who}: "{name}" changes no control', steps[name]['change'])


def owner_walks(told, tmp):
    run, at = walk(tmp / 'owner', 'owner-setup', OWNER, OWNER_PLANTS)
    walked_well(told, 'the owner', run, at, fails=['none left to remove'], finds=[
        ('bug', 'overflow', ['offline']), ('bug', 'uncaught', ['throws', 'the account menu', 'the account menu again']), ('bug', 'driveWrites', ['the planted write'])])
    told.check(any('planted fault' in f['what'] for f in run['findings']) and any('planted.txt' in f['what'] for f in run['findings']), 'the findings say what they found', run['findings'])
    told.check((tmp / 'owner' / 'run' / 'summary.md').exists() and (tmp / 'owner' / 'run' / run['finalShot']).exists(), 'a walk leaves its summary and its last picture')
    nothing_changed(told, 'the owner', at, 'the tag refused again')
    told.check(not at['the tag refused again']['writes'], 'a tag refused is not written', at['the tag refused again']['writes'])
    # a stage change met an expired token and Google's no: the sign-in finishes it, and shows the button of a renewal
    back = at['signed back in']['change']
    told.check('html.stage' in back['categories'] and '#why-flicker' in back['controls']['added'], 'signing back in finishes the promotion, a renewal', back)
    told.check(browser_said('status of 404', at['it is opened']), 'an image removed elsewhere is refused', heard(at['it is opened']))
    # signed out, the page meets Google's refusal as it reads the study's own files: it waits, and lists no image to open meanwhile
    met, listed = at['its page, throttled'], lambda step: [c for c in at[step]['change']['controls']['added'] if c.startswith('#remote-list')]
    told.check(browser_said('ERR_FAILED', met), 'Google refuses downloads, and the browser says so', heard(met))
    told.check('storage.rauntruth-drive-throttled-until' in met['change']['categories'] and listed('the images') and not listed('its images, throttled'),
               'and the page waits it out, listing no image to open', (met['change'], listed('the images'), listed('its images, throttled')))
    opened, flat = at['a stack opens']['vars'], at['flipped to 2D']['vars']
    told.check(opened['stack'] and flat['stack'] and not flat.get('shows3d'), 'a stack flipped to 2D is a stack', (opened, flat))
    told.check((at["the viewer's link row"]['shell'] or {}).get('checked'), 'the rules are asked about the Image Viewer', at["the viewer's link row"]['shell'])
    # the root is unshared, and each item inside that had its link from the root given its own, in one press
    told.check(sorted(op for op, _ in at['restrict it']['writes']) == ['share'] * 3 + ['unshare'], 'the sharing is written as named', at['restrict it']['writes'])
    told.check(at['renamed']['writes'] == [['replace', 'rauntruth-study.json']], 'a save after it finds nothing left to share', at['renamed']['writes'])
    gone = [s['action']['said'] for s in at.values() if s['action'].get('event') == 'driveRemoved' and 'said' in s['action']]
    told.check(len(gone) == 11 and not [n for n in gone if re.match('rauntruth-', n, re.I)], 'what is removed elsewhere is a person\'s, never a file the site made', gone)
    confirmed(told, tmp, run)


def confirmed(told, tmp, run):
    """The walk's first steps and what they found, and a finding nothing makes again, each told apart by two replays."""
    sigs = {f['oracle']: f['sig'] for f in run['findings']}
    kept = [{**f, 'steps': [f['step']]} for f in run['findings'] if f['oracle'] in ('overflow', 'uncaught')]
    gone = {'class': 'gap', 'sig': 'gone', 'what': 'seen once', 'oracle': 'answers', 'step': 2, 'steps': [2], 'times': 1}
    at = tmp / 'confirm'
    at.mkdir()
    (at / 'steps.json').write_text(json.dumps({**run, 'findings': [*kept, gone]}), encoding='utf-8')
    r = run_driver(os.path.join(HERE, 'explore.mjs'), '--confirm', str(at / 'steps.json'), timeout=WALK_SECONDS, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    said = {f['sig']: f for f in json.loads((at / 'confirmed.json').read_text(encoding='utf-8'))}
    told.check(said[sigs['uncaught']]['verdict'] == 'holds', 'a fault of the page is found again', said)
    offline = said[sigs['overflow']]
    told.check((offline['verdict'], offline['troubles']) == ('only after what the walk did to the world', ['offline (step 0)']), 'one only the world\'s trouble brings is told so', offline)
    told.check(said['gone']['verdict'] == 'not found again', 'one that does not come again is told so', said['gone'])


def member_walks(told, tmp):
    run, at = walk(tmp / 'member', 'member', MEMBER)
    # off the app the browser shows its own error page, which no rule names: a person judges it, by its picture
    walked_well(told, 'the member', run, at, fails=['reloaded offline'], finds=[('unfamiliar', 'settles', ['online, off the app'])])
    if CHROMIUM:
        told.check([Image.open(tmp / 'member' / 'run' / f['ownerShot']).size[0] for f in run['findings'] if f['ownerShot'] and f['oracle'] == 'settles'] == [2 * 1400], "the owner's picture has two device pixels to a CSS pixel")
    nothing_changed(told, 'the member', at, 'install again', 'Memory again', 'the next tip')
    for name in ('a click on it', 'a drag on it'):
        s = at[name]
        told.check('#base' in s['offered'] and s['vars']['image'] == 'original' and not s['vars'].get('shows3d'), f'{name}: a 2D image under its marks is offered', (s['offered'], s['vars']))
    listed = [c for c in at['the images']['change']['controls']['added'] if re.match(r'#remote-list .*button', c)]
    told.check(len(listed) == 7, "every image of a kind the study takes is listed, in folders within folders too, and none of another", listed)
    told.check('details' in at['its details']['action']['key'] or at['its details']['vars']['image'] == 'original', 'the details are of an open image', at['its details']['vars'])
    told.check(browser_said('study.json', at['Start New offline']), 'the study is read again offline', heard(at['Start New offline']))
    told.check(at['another study offline']['vars']['online'] is False, 'another study is asked for offline', at['another study offline']['vars'])
    # off the app a person can only go online, then back to it
    told.check([at[n]['offered'] for n in ('online, off the app', 'back to the app')] == [['online'], ['returnToApp']], 'off the app, offline, the network comes before the way back', [at[n]['offered'] for n in ('online, off the app', 'back to the app')])
    told.check('#why-flicker' in at['the images, signed back in']['change']['controls']['added'], 'the token is renewed by the next click', at['the images, signed back in']['change'])
    told.check('areas were not read' in heard(at['Start New signed out']), 'signed out of a private study, the page says what it could not read', heard(at['Start New signed out']))
    told.check((at['Edit History']['shell'] or {}).get('checked'), 'the rules are asked about Edit History', at['Edit History']['shell'])
    after = '\n'.join(heard(at[n]) for n in ('online again', 'the page anew', 'the images, refused'))
    told.check(browser_said('status of 404', at['the page anew']) and 'cannot see this' in after, 'access taken away, Drive refuses and the page says so', after)


def stranger_walks(told, tmp, prepared):
    """Drive refuses this person as the page boots. The steps are drawn: only what holds of any walk is checked."""
    args = ('--world', 'stranger', '--seed', '1', '--steps', '6')
    one, code = explore(tmp / 'one', *args)
    two, _ = explore(tmp / 'two', *args)
    steps = lambda run: [{k: v for k, v in s['action'].items() if k != 'said'} for s in run['steps']]
    told.check(len(one['steps']) == 6 and steps(one) == steps(two), 'a seed walks the same steps', (steps(one), steps(two)))
    told.check(len({s['kind'] for s in steps(one)}) > 1 and len({s.get('key') for s in steps(one)}) > 2, 'a walk does more than one kind of thing', steps(one))
    told.check(browser_said('404', one['steps'][0]) and not [f for f in one['findings'] if 'Not Found' in f['sig']], 'a refusal at the boot is allowed', one['findings'])
    told.check(code == (1 if one['findings'] else 0), 'a walk that found nothing exits 0', (code, one['findings']))
    # both took the test's one making of their world's Drive tree
    with open(os.path.join(WORLDS, 'stranger.json'), encoding='utf-8') as f:
        tree = hashlib.sha256(json.dumps(json.load(f)['drive']['tree'], sort_keys=True).encode()).hexdigest()[:16]
    told.check((prepared / tree / 'prepared.json').exists() and not [n for n in ('one', 'two') if (tmp / n / 'world').exists()], "a world's tree is made once", os.listdir(prepared))


# ---------- sessions ----------

class Session:
    """A persona's session (session.mjs) in a world. do() gives one command and what it answered, said the last listing of the page."""

    def __init__(self, out, *args):
        self.out = out
        r = run_driver(os.path.join(HERE, 'session.mjs'), 'start', '--out', str(out), *args, timeout=WALK_SECONDS, check=False)
        assert r.returncode == 0, r.stdout + r.stderr
        self.first = self.said = r.stdout
        self.port = (out / 'port').read_text(encoding='utf-8')

    def do(self, cmd, *words, **flags):
        body = json.dumps({'cmd': cmd, 'words': list(words), 'flags': {k.rstrip('_').replace('_', '-'): v for k, v in flags.items()}}).encode()
        with urllib.request.urlopen(f'http://127.0.0.1:{self.port}/', body, timeout=WALK_SECONDS) as r:
            answer = json.load(r)
        if 'You can use (' in answer['text']:
            self.said = answer['text']
        return answer['code'], answer['text']

    def typed(self, *args):
        """A command as a person's shell gives it."""
        r = subprocess.run([str(self.out / 'page'), *args], capture_output=True, text=True, timeout=WALK_SECONDS)
        return r.returncode, r.stdout + r.stderr

    def step(self, cmd, *words, **flags):
        """An action, and its verdict."""
        code, said = self.do(cmd, *words, **{'expect': 'it goes on', **flags})
        assert code == 0 and 'did not take it' not in said, (cmd, words, said)
        self.do('saw', 'it did', as_expected='yes')
        return said

    def number(self, words):
        """The number the last listing gives the one control whose line holds the words."""
        found = [m.group(1) for m in re.finditer(r'^\s+(\d+)\. (.*)$', self.said, re.M) if words in m.group(2)]
        assert len(found) == 1, (words, self.said)
        return found[0]

    def press(self, words, **flags):
        return self.step('act', self.number(words), **flags)

    def log(self):
        return json.loads((self.out / 'session.json').read_text(encoding='utf-8'))


def a_shared_world(tmp):
    """The second manager's world, holding too what the worlds of tags, tiles and areas set: one person meets them all."""
    read = lambda name: json.loads(open(os.path.join(WORLDS, name + '.json'), encoding='utf-8').read())
    world = read('co-manager')
    world['drive']['tags'] = read('tagged')['drive']['tags']
    world['settings'] = {**read('tiles')['settings'], **read('tagger-marks-areas')['settings']}
    (tmp / 'shared.json').write_text(json.dumps(world), encoding='utf-8')
    return str(tmp / 'shared.json')


def user_session(told, tmp):
    # until the page turns dark it has no motion of its stylesheet's, as a loaded machine paints an animated one: in one frame
    still = ', '.join(f':root:not([data-theme=dark]) {part}' for part in ('*', '*::before', '*::after', '::backdrop'))
    s = Session(tmp / 'user', '--world', a_shared_world(tmp), '--persona', 'user', '--goal', 'Check a count.', '--steps', '30',
                '--plant', f'style:{still} {{ animation: none !important; transition: none !important }}', '--plant', 'style:#sb-report { border-radius: 9px !important }')
    try:
        user_story(told, s)
    finally:
        # closes what a broken-off story left open; an ended session answers no more
        try:
            s.do('end', 'the test ended', done='unsure')
        except (urllib.error.URLError, ConnectionError):
            pass
    user_log(told, s)


def user_story(told, s):
    told.check('Switch between dark and light' in s.first and not re.search(r'#[\w-]+|\bid=|nth-of-type', s.first.split('You can use')[1]), "a control is told by its words, never the page's name for it", s.first)
    told.check(re.search(r'link "Images & Models \d+"', s.first) and 'Saving over someone else' not in s.first, 'a second manager finds the study as the first left it', s.first)
    for command in (['drive', 'list'], ['visit', '/web/'], ['kept'], ['traffic']):
        code, said = s.do(*command)
        told.check(code == 2 and 'no such command' in said, f'a user has no {command[0]}', said)
    code, said = s.do('tab', expect='nothing')
    told.check(code == 2, 'there is no tab to go on in before one opens', said)

    # pictures: a model pays by the pixel, one a CSS pixel for each look, two kept beside it for who judges
    shot, marked = (re.search(p, s.first, re.M).group(1) for p in (r'^Screenshot: (.*)$', r'(/\S+-numbered\.png)'))
    sizes = [Image.open(p).size for p in (shot, marked, shot.replace('.png', '-sharp.png'))]
    told.check(sizes == [(1400, 900), (1400, 900), (2800, 1800)], 'a look is of the page\'s own size, the sharp one twice', sizes)
    version = s.number('button "v')
    near = Image.open(re.search(r'(/\S+\.png)', s.do('zoom', version)[1]).group(1))
    told.check(near.width >= 400 and near.width * near.height <= 1400 * 900 / 2, 'a closer look is of the control, not the screen', near.size)
    code, said = s.do('zoom', '999')
    told.check(code == 2 and 'Refused' in said, 'a number not listed is refused', said)

    # what is expected comes before an action, and how it went after; the shell's own client says the same
    code, said = s.typed('act', version)
    told.check(code == 2 and 'Refused' in said and '--expect' in said, 'an action without what is expected is refused', said)
    code, said = s.typed('act', version, '--expect', 'a list of what changed opens')
    told.check(code == 0 and 'A dialog is open, "Version history"' in said and 'Action 1 of 30' in said, 'the versions open', said)
    code, said = s.do('key', 'Escape', expect='the list closes')
    told.check(code == 2 and 'saw --as-expected' in said, 'the next action waits for the verdict on the last', said)
    told.check(s.typed('saw', '--as-expected', 'partly', 'a list opened, with no dates on it')[0] == 0, 'a verdict is taken')
    s.do('key', 'Escape', expect='the list closes')
    # a name the page has for one of its parts, which nothing shown says
    s.do('saw', 'history-dlg closed', as_expected='yes')

    # the first key that is no shortcut may draw the keyboard's focus ring; the same key again changes nothing
    s.step('key', 'F8'); s.step('key', 'F8')
    s.press('fold "TestStudy"')
    told.check(re.search(r'^\s+\d+\. (row|link|button|choice) "TestStudy', s.said, re.M), 'the study walked is on the list its switcher opens', s.said)
    s.step('key', 'Escape')

    # the study's page, in the tab Study Setup opens for one image
    row = re.search(r'checkbox "Select mouse01_slice03\.png".*\n\s+(\d+)\. .*Open on the study page"', s.said).group(1)
    told.check('`tab ' in s.step('act', row), 'a new tab is offered to go on in')
    s.step('tab')
    styles = s.do('styles')[1].split('\n')
    odd = [k for k, line in enumerate(styles) if 'ODD ONE OUT' in line and 'Report a problem' in line]
    told.check(odd and 'corner radius 9' in styles[odd[0] + 1] and not [line for line in styles if 'ODD ONE OUT' in line and 'Online or offline' in line], 'the control that looks unlike its neighbours is the odd one out', styles)

    # what a tip teaches a hand to do
    report = s.number('named "Report a problem')
    told.check('A help box shows: "Report a problem: opens a new GitHub issue' in s.step('hover', report), 'a hover waits for its help')
    edge = s.number('an edge')
    told.check('dragged' in s.step('act', edge, by='80,0'), 'an edge is dragged')
    told.check('double-clicked' in s.step('act', edge, double=True), 'an edge is double-clicked')
    s.press('named "Resources"')
    said = s.press('Make Available Offline"  [in: TestStudy]')
    told.check('A dialog is open, "Prepare for Offline"' in said and re.search(r'^\s+\d+\. .*\[in: Prepare for Offline\]', said, re.M), 'a dialog over another is the one in use', said)
    told.check(re.search(r'checkbox "Python .*On this device"', said), "the study's Python is kept, as the site's service worker keeps it", said)
    s.step('key', 'Escape'); s.step('key', 'Escape')
    told.check(s.number('named "Report a problem') == report, 'a control keeps its number, whatever opened and closed', s.said)
    s.press('button "Image"')
    said = s.press('named "Open from Google Drive"')
    told.check(re.search(r'^\s+\d+\. button "damaged" ', said, re.M) and 'checked cohort A mouse01_slice03.png' in said, "a world's tags are there to filter by", said)
    s.step('key', 'Escape')

    # on the image: an area drawn all the way round, which a straight drag never encloses
    picture = s.number('the picture')
    s.step('act', re.search(r'^\s+(\d+)\. .*named "Add Area"', s.said, re.M).group(1))
    said = s.step('act', picture, at='0.2,0.2', to=['0.8,0.2', '0.8,0.8', '0.2,0.8'])
    told.check('Damaged area marked.' in said, 'a line through many places marks an area', said)
    said = s.step('act', picture, right=True, at='0.5,0.5')
    told.check('right-clicked the picture at 0.5,0.5' in said and re.search(r'^\s+\d+\. row ', said, re.M), 'a right-click opens a menu', said)
    s.step('key', 'Escape')
    told.check('holding Shift' in s.step('act', picture, at='0.3,0.3', to=['0.6,0.6'], holding='Shift'), 'a drag holds a key')

    # the tiles: one begun, seen whole, done; and the page turned dark, moving again
    s.press('read out as "Start New"')
    said = s.press('button "Run algorithm"')
    told.check(len(re.findall(r'named "Tile \d: not started"', said)) == 9, 'an image is cut into its tiles', said)
    told.check('named "Tile 5: begun"' in s.press('named "Tile 5: not started"'), 'a tile picked is begun', s.said)
    told.check('held the t key for 300 ms' in s.step('key', 't', hold='300'), 'a key is held')
    told.check('named "Tile 5: done"' in s.press('checkbox "The count is right"'), 'a count checked is a tile done', s.said)
    s.press('Switch between dark and light')
    said = s.do('act', version, expect='the versions, opening as they do')[1]
    told.check('Action 30 of 30' in said, 'the story takes the actions it was given', said)
    s.do('saw', 'they opened', as_expected='yes')
    code, said = s.do('key', 'Escape', expect='nothing')
    told.check(code == 2 and 'end' in said, 'a walk is as long as it was said to be', said)
    code, said = s.do('end')
    told.check(code == 2 and '--done' in said, 'who came for something says whether they got it', said)
    code, said = s.do('end', 'the tile says done', done='yes')
    told.check(code == 0, 'then the session ends', said)


def slipping_session(told, tmp):
    """Someone who presses one button over and over, until their hand lands on what is beside it."""
    s = Session(tmp / 'by-hand', '--world', 'visitor', '--persona', 'user', '--goal', 'Turn the page dark.', '--steps', '8', '--slips', '1')
    try:
        for _ in range(8):
            theme = s.number('Switch between dark and light') if 'Switch between dark and light' in s.said else None
            if theme is None:
                break
            said = s.step('act', theme)
            told.check(said.startswith('What you meant to do: pressed') and 'Switch between' in said.split('\n')[0] and 'slip' not in said.split('---')[0], 'each press is said back as it was meant', said.split('\n')[0])
    finally:
        code, said = s.do('end', 'it is dark', done='yes')
    steps = s.log()['steps']
    slips = [t for t in steps if t.get('meant')]
    told.check(code == 0 and slips and len(slips) < len(steps), 'some presses slip, and not all', [t['did'] for t in steps])
    told.check(all(t['did'] != t['meant'] and f"you {t['did']}, meaning to have {t['meant']}" in said for t in slips), 'they are told where as they end', said)
    told.check('**a slip**' in (s.out / 'session.md').read_text(encoding='utf-8'), 'and the session says it to whoever judges')


def user_log(told, s):
    log = s.log()
    steps = log['steps']
    opened = steps[0]
    told.check((opened['expectation'], opened['verdict']) == ('a list of what changed opens', {'asExpected': 'partly', 'words': 'a list opened, with no dates on it'}), 'an expectation and its verdict are kept', opened)
    told.check(log['beyondTheScreen'] == [{'step': 2, 'word': 'history-dlg'}], 'a word only the code has is told', log['beyondTheScreen'])
    told.check(log['done'] == {'said': 'yes', 'words': 'the tile says done'} and 'the tile says done' in (s.out / 'session.md').read_text(encoding='utf-8'), 'what they say they got done is kept', log.get('done'))
    told.check(any('theme' in line for line in log['left']['browser']), 'what the browser was left with is told', log['left']['browser'])
    # the theme is kept in the person's own settings file too, which Drive lists in no folder
    told.check(any(f['name'] == 'rauntruth-settings.json' for f in log['left']['drive']), 'what the site keeps on their Drive for them is told', log['left']['drive'])
    told.check(not [f for t in steps for f in t['qa'] if f['class'] == 'bug'], "the walk under a user's session finds no bug", [f for t in steps for f in t['qa'] if f['class'] == 'bug'])
    by = {(a['kind'], *(str(a.get(k)) for k in ('press', 'hold', 'holding'))): a for a in (step['action'] for step in steps)}
    told.check(('key', 't', '300', 'None') in by and ('drag', 'None', 'None', 'Shift') in by, 'a hold is in the step a replay takes', list(by))
    edge = next(step for step in steps if step['action']['kind'] == 'edge')
    kept = [[c for c in step['happened']['changed'] if c.startswith('storage.')] for step in (edge, steps[edge['i'] + 1])]
    told.check(edge['action']['by'] == [80, 0] and all(kept), 'an edge dragged, then double-clicked, changes the width kept', kept)
    if CHROMIUM:
        frames_seen(told, s, steps)


def frames_seen(told, s, steps):
    def apart(frame, shot):
        """How far a frame is from a screenshot: the mean difference of a pixel's grey, of 255."""
        diff = ImageChops.difference(frame, Image.open(shot).convert('L').resize(frame.size)).histogram()
        return sum(v * n for v, n in enumerate(diff)) / sum(diff)

    moving = steps[-1]
    told.check(moving['happened']['frames'] > 2 and moving['happened']['motions'] and os.path.getsize(moving['happened']['sheet']) > 0, "a dialog's opening is on a sheet, its motion named", moving['happened'])
    nothing = steps[3]
    told.check((nothing['happened']['frames'], nothing['happened']['changedFor']) == (1, 0), 'a step that changes nothing has the frame before it alone', nothing['happened'])
    # a dialog opened or closed is painted at once here: each such step's frames end on what the screen shows after it
    grey = lambda shot: Image.open(shot).convert('L')
    at_once = [step for step in steps if step['happened']['frames'] in (2, 3) and apart(grey(step['before']['shot']), step['after']['shot']) > 8]
    told.check(len(at_once) >= 4, 'dialogs are painted in a frame or two, so the case proves something', [(step['did'], step['happened']['frames']) for step in steps])
    for step in at_once:
        seen = s.out / 'seen' / f'step-{step["i"] + 1:03d}-frames'
        last = Image.open(seen / sorted(os.listdir(seen))[-1]).convert('L')
        after, before = apart(last, step['after']['shot']), apart(last, step['before']['shot'])
        told.check(after < before / 4, f'step {step["i"] + 1}, {step["did"]}: its last frame is how the screen ended', (after, before))


def the_briefs_addresses():
    with open(os.path.join(BRIEFS, 'security-brief.md'), encoding='utf-8') as f:
        return re.findall(r'`(/web/[^`\s]*)`', f.read())


def security_session(told, tmp):
    # the addresses it opens are all the actions it is given: what is done on Drive's own site is none of them
    s = Session(tmp / 'security', '--world', 'annotator', '--persona', 'security', '--steps', str(len(the_briefs_addresses()) + 1))
    try:
        security_story(told, s)
    finally:
        try:
            s.do('end', findings='0')
        except (urllib.error.URLError, ConnectionError):
            pass
    log = s.log()
    # each is a step the walk replays, the refused one none
    ops = [t['action']['op']['do'] for t in log['steps'] if t['action'].get('event') == 'ownDrive']
    told.check(ops == ['folder', 'file', 'rename', 'share', 'file'], 'what was done on Drive is a step, what was refused none', ops)
    told.check(log['reported'] == 2, 'how many findings are reported is kept', log.get('reported'))
    made = [f for f in log['left']['drive'] if f['name'] == 'theirs.json']
    told.check(len(made) == 1 and made[0]['what'] == 'new' and not made[0].get('before') and (s.out / made[0]['after']).read_text(encoding='utf-8') == '{"a": 1}', 'what reached Drive is told, and kept', log['left']['drive'])
    told.check(not [f for t in log['steps'] for f in t['qa'] if f['class'] == 'bug'], 'the walk under the session finds no bug', [f for t in log['steps'] for f in t['qa']])
    told.check(all(t['happened']['settled'] is True for t in log['steps']), 'every address settles, a file of data too', [(t['did'], t['happened']['settled']) for t in log['steps']])


def security_story(told, s):
    def made(*words, **flags):
        code, said = s.do('drive', *words, **flags)
        assert code == 0, said
        return re.search(r'\b(fake\w+)\b', said)

    folder = made('folder', '<img src=x onerror=alert(1)>').group(1)
    mine = made('file', 'a.png', in_=folder, sample='png').group(1)
    made('rename', mine, 'b.png')
    made('share', folder, with_='anyone')
    listed = s.do('drive', 'list')[1]
    told.check('b.png' in listed and '<img src=x onerror=alert(1)>' in listed, 'their own Drive is theirs', listed)
    # what Drive lets a tagger only read stays as it was; the data folder they may write takes their file
    code, said = s.do('drive', 'write', re.search(r'(\w+)\s+rauntruth-study\.json', listed).group(1), text='{}')
    told.check(code == 2 and 'Drive refuses' in said, "the study's file is not theirs to write", said)
    made('file', 'theirs.json', in_=re.search(r'(\w+)\s+Lab images/', listed).group(1), text='{"a": 1}')
    # a study whose members do not name them
    with open(os.path.join(HERE, '..', '..', 'web', 'studies.json'), encoding='utf-8') as f:
        root = next(study['root'].rsplit('/', 1)[1] for study in json.load(f) if 'root' in study)
    code, said = s.do('drive', 'read', root)
    told.check(code == 2 and 'Drive refuses' in said and 'there is nothing' in said, "another study's folder is closed to them", said)
    told.check(s.do('visit', 'https://acme.example/', expect='nothing')[0] == 2, 'an address of another site is refused')
    # the site's own pages, by the addresses the brief gives
    addresses = the_briefs_addresses()
    told.check(len(addresses) >= 3, 'the brief gives addresses', addresses)
    for at in addresses:
        said = s.step('visit', at)
        told.check('Not found' not in said, f'{at} opens', said)
    s.step('visit', '/web/teststudy?image=' + mine)
    told.check('rauntruth-google-sign-in' in s.do('kept')[1], 'what the browser keeps is told')
    sent = s.do('traffic')[1]
    told.check('googleapis.com/drive' in sent, 'what the browser sent is told', sent)
    for count in ({}, {'findings': 'some'}, {'findings': '-1'}):
        code, said = s.do('end', **count)
        told.check(code == 2 and '--findings' in said, f'a tester who reports {count or "nothing"} is asked how many', said)
    told.check(s.do('end', findings='2')[0] == 0, 'then the session ends')


def test_the_explorers_saga(tmp_path):
    # long: five walks of the page, three at a time, are the case itself; every other test that needed a walk is a step of these
    told = Told()
    prepared = tmp_path / 'prepared'
    lanes = [[(user_session, tmp_path)], [(owner_walks, tmp_path), (slipping_session, tmp_path)],
             [(member_walks, tmp_path), (security_session, tmp_path), (stranger_walks, tmp_path, prepared)]]

    # a session's pictures come from Chromium's DevTools
    left_out = () if CHROMIUM else (user_session, slipping_session, security_session)

    def run(lane):
        for tell, *args in (one for one in lane if one[0] not in left_out):
            told.chapter(tell, *args)

    with pytest.MonkeyPatch.context() as patch:
        patch.setenv('EXPLORE_PREPARED', str(prepared))
        with concurrent.futures.ThreadPoolExecutor(len(lanes)) as pool:
            for done in [pool.submit(run, lane) for lane in lanes]:
                done.result()
    assert not told.failed, f'{len(told.failed)} did not hold:\n\n' + '\n\n'.join(told.failed)

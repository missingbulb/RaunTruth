"""The explorer (explore.mjs) on the tests' fakes: a short seeded walk completes and writes its report; the same seed
walks the same steps, and a replay of a run takes them again; and a fault planted in the page is found, a control
that throws and a Drive write nobody asked for, each with the step a replay starts from.

How it works: the explorer runs as Node scripts in a process (an inline script run through run_driver(None,
node_args=...)) on worlds prepared once a run under a file lock; a case replays a run's recorded steps, plants a fault
in a copy of the page, or builds a scratch git repo, and reads the report and the frames the walk wrote to disk.
"""
import hashlib
import json
import os
import re
import subprocess

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver
# a walk of a few steps: booting its world and settling after each step, well inside this
WALK_SECONDS = 300


@pytest.fixture(scope='session', autouse=True)
def worlds_prepared_once(tmp_path_factory):
    """Every walk of this run takes what prepare.py made for its world's Drive tree from one folder of the run's own
    temporary directory, the workers of a run sharing it: made anew each run, so nothing a change touched outlives it."""
    base = tmp_path_factory.getbasetemp()
    folder = (base.parent if os.environ.get('PYTEST_XDIST_WORKER') else base) / 'explore-prepared'
    before = os.environ.get('EXPLORE_PREPARED')
    os.environ['EXPLORE_PREPARED'] = str(folder)
    yield folder
    if before is None:
        del os.environ['EXPLORE_PREPARED']
    else:
        os.environ['EXPLORE_PREPARED'] = before


def explore(out, *args):
    r = run_driver(os.path.join(HERE, 'explore.mjs'), '--out', str(out), '--quiet', *args, timeout=WALK_SECONDS, check=False)
    if r.returncode == 2:
        pytest.skip(r.stderr.strip())
    assert r.returncode in (0, 1), r.stdout + r.stderr
    # an uncaught error also exits 1, before the walk is written
    assert os.path.exists(os.path.join(out, 'steps.json')), r.stdout + r.stderr
    with open(os.path.join(out, 'steps.json'), encoding='utf-8') as f:
        return json.load(f)


def walked(run):
    return [{k: v for k, v in s['action'].items() if k != 'said'} for s in run['steps']]


def test_a_seed_walks_the_same_steps_and_a_replay_takes_them_again(tmp_path, worlds_prepared_once):
    first = explore(tmp_path / 'one', '--world', 'visitor', '--seed', '1', '--steps', '6')
    assert len(first['steps']) == 6
    assert os.path.exists(tmp_path / 'one' / 'summary.md') and os.path.exists(tmp_path / 'one' / first['finalShot'])
    # a walk explores: more than one kind of thing done, and more than one control
    assert len({s['action']['kind'] for s in first['steps']}) > 1 and len({s['action'].get('key') for s in first['steps']}) > 2
    again = explore(tmp_path / 'two', '--world', 'visitor', '--seed', '1', '--steps', '6')
    assert walked(again) == walked(first)
    other = explore(tmp_path / 'three', '--world', 'visitor', '--seed', '8', '--steps', '4')
    assert walked(other) != walked(first)[:4]
    replayed = explore(tmp_path / 'four', '--replay', str(tmp_path / 'one' / 'steps.json'))
    assert walked(replayed) == walked(first)
    # the four walks took the run's one making of their world's Drive tree, and none made a world of its own
    import sys
    sys.path.insert(0, HERE)
    import prepare
    tree = hashlib.sha256(json.dumps(prepare.drive_tree(os.path.join(HERE, 'worlds', 'visitor.json')), sort_keys=True).encode()).hexdigest()[:16]
    assert os.path.exists(worlds_prepared_once / tree / 'prepared.json')
    assert not [n for n in ('one', 'two', 'three', 'four') if os.path.exists(tmp_path / n / 'world')]


def test_a_control_that_throws_is_found(tmp_path):
    run = explore(tmp_path, '--world', 'visitor', '--seed', '3', '--steps', '10', '--focus', '#theme', '--plant', 'throw:#theme')
    found = [f for f in run['findings'] if f['oracle'] == 'uncaught' and 'planted fault' in f['what']]
    assert found and found[0]['class'] == 'bug', run['findings']
    assert run['steps'][found[0]['step']]['action']['key'] == '#theme'
    # and the step it was found at, replayed, finds it again
    replayed = explore(tmp_path / 'replay', '--replay', str(tmp_path / 'steps.json'), '--upto', str(found[0]['step']))
    assert any(f['sig'] == found[0]['sig'] for f in replayed['findings'])


def test_a_drive_write_nobody_asked_for_is_found(tmp_path):
    run = explore(tmp_path, '--world', 'owner', '--seed', '5', '--steps', '8', '--plant', 'write:3')
    found = [f for f in run['findings'] if f['oracle'] == 'driveWrites' and 'planted.txt' in f['what']]
    assert found and found[0]['class'] == 'bug', run['findings']
    # found at the step whose click set it off, which a person did
    assert run['steps'][found[0]['step']]['action']['kind'] in ('click', 'canvas', 'drag', 'key')


def test_the_files_a_study_keeps_offline_are_on_the_cdn_fake_as_they_are_on_the_cdn(tmp_path):
    click = {'kind': 'click', 'family': 'preferences', 'file': 'stack', 'confirm': True}
    plan = {'world': {'name': 'annotator', 'path': os.path.join(HERE, 'worlds', 'annotator.json')}, 'seed': 1, 'focus': [], 'plants': [],
            'steps': [{'i': 0, 'action': {**click, 'key': '#sb-res-icon', 'text': 'Resources'}},
                      {'i': 1, 'action': {**click, 'key': '#storage-list > details:nth-of-type(1) > summary > button', 'text': 'Make Available Offline'}}]}
    (tmp_path / 'plan.json').write_text(json.dumps(plan), encoding='utf-8')
    run = explore(tmp_path / 'run', '--replay', str(tmp_path / 'plan.json'))
    assert not [f for f in run['findings'] if f['class'] == 'bug'], run['findings']


def test_the_browsers_404_for_a_file_removed_behind_the_page_is_no_finding_of_its_own(tmp_path):
    """req/checks/store-matrix: a change the walk makes behind the page (Table 1's missing) causes the browser's own line
    for the refused load; the walk allows it, and holds the page to the rest."""
    load = {'kind': 'click', 'family': 'load', 'confirm': False}
    plan = {'world': {'name': 'owner', 'path': os.path.join(HERE, 'worlds', 'owner.json')}, 'seed': 11, 'focus': [], 'plants': [],
            'steps': [{'i': 0, 'action': {'kind': 'event', 'event': 'driveAdded', 'family': 'Drive elsewhere', 'n': 734, 'confirm': False}},
                      {'i': 1, 'action': {'kind': 'event', 'event': 'driveRemoved', 'family': 'Drive elsewhere', 'n': 372, 'confirm': False}},
                      {'i': 2, 'action': {**load, 'key': '#load-remote', 'text': 'Open from Google Drive'}},
                      {'i': 3, 'action': {**load, 'key': '#remote-list > button:nth-of-type(5)', 'confirm': True}},
                      {'i': 4, 'action': {**load, 'key': '#remote-open', 'text': 'Open'}}]}
    (tmp_path / 'plan.json').write_text(json.dumps(plan), encoding='utf-8')
    run = explore(tmp_path / 'run', '--replay', str(tmp_path / 'plan.json'))
    # the file removed is the one the dialog still lists, picked and opened
    assert run['steps'][1]['action'].get('said') == 'Überblick ölfärbung.png', [s['action'] for s in run['steps']]
    assert any('Überblick ölfärbung.png' in s['action'].get('text', '') or 'status of 404' in json.dumps(s.get('heard', [])) for s in run['steps'][3:]), run['steps'][3:]
    assert not [f for f in run['findings'] if f['oracle'] == 'console'], run['findings']


@pytest.mark.chromium_only
def test_a_screenshot_for_the_owner_has_two_device_pixels_to_a_css_pixel(tmp_path):
    from PIL import Image
    # an address the site does not have never settles, which no rule names: a person judges it, by its picture
    plan = {'world': {'name': 'visitor', 'path': os.path.join(HERE, 'worlds', 'visitor.json')}, 'seed': 1, 'focus': [], 'plants': [],
            'steps': [{'i': 0, 'action': {'kind': 'event', 'event': 'visit', 'to': '/web/none', 'family': 'an address'}}]}
    (tmp_path / 'plan.json').write_text(json.dumps(plan))
    run = explore(tmp_path, '--replay', str(tmp_path / 'plan.json'))
    shots = [f['ownerShot'] for f in run['findings'] if f['class'] == 'unfamiliar']
    assert shots, run['findings']
    assert Image.open(tmp_path / shots[0]).size[0] == 2 * 1400


def test_a_press_repeated_that_answers_as_before_is_not_a_dead_control(tmp_path):
    click = {'kind': 'click', 'family': 'a control', 'file': 'large', 'confirm': True}
    memory = '#usage-dlg > form > div:nth-of-type(1) > div > button:nth-of-type(2)'
    plan = {'world': {'name': 'visitor', 'path': os.path.join(HERE, 'worlds', 'visitor.json')}, 'seed': 1, 'focus': [], 'plants': [],
            'steps': [{'i': 0, 'action': {**click, 'key': '#sb-res-icon', 'text': 'Resources'}},
                      {'i': 1, 'action': {**click, 'key': '#offline-install', 'text': 'Install as an app'}},
                      {'i': 2, 'action': {**click, 'key': '#offline-install', 'text': 'Install as an app'}},
                      {'i': 3, 'action': {**click, 'key': memory, 'text': 'Memory'}},
                      {'i': 4, 'action': {**click, 'key': memory, 'text': 'Memory'}}]}
    (tmp_path / 'plan.json').write_text(json.dumps(plan), encoding='utf-8')
    run = explore(tmp_path / 'run', '--replay', str(tmp_path / 'plan.json'))
    assert not [f for f in run['findings'] if f['sig'].startswith('dead ')], run['findings']


TIP_PAGED = [{'kind': 'click', 'key': '#sb-version', 'text': ''},
             {'kind': 'click', 'key': '#history-list button', 'text': 'Tip'},
             {'kind': 'click', 'key': '#tip-dlg-next', 'text': 'Next tip'}]


def test_a_dialog_whose_words_alone_change_is_not_a_dead_control(tmp_path):
    # long: a walk boots its world and its page, as every case of this file does, which no smaller world shortens
    # Next tip draws another tip in the same dialog, no control of it changed (missingbulb/RaunTruth#1815)
    run = replayed(tmp_path, 'visitor', TIP_PAGED)
    assert [s['error'] for s in run['steps']] == [None] * 3, run['steps']
    assert not [f for f in run['findings'] if f['sig'].startswith('dead ')], run['findings']


def test_a_row_picked_in_a_list_is_a_change():
    # a click on an image listed selects it, which its row alone shows, as a look at the dialog's words does not
    script = """
    import { change } from './oracles.mjs';
    const st = (selected) => ({ url: '', html: {}, classes: [], storage: {}, dialogs: [], open: [], controls: [{ key: '#row', selected }] });
    const outside = { writes: [], settings: [], asked: [], popups: [], downloads: [], dialogs: [] };
    console.log(JSON.stringify([change(st('false'), st('true'), outside), change(st('true'), st('true'), outside)].map((c) => c.controls.changed)));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == [['#row'], []]


def test_a_tag_refused_again_where_the_refusal_still_stands_is_not_a_dead_control(tmp_path):
    # long: a walk boots its world and its page, as every case of this file does, which no smaller world shortens
    # Enter was refused, saying why under the field; Add says the same, still on show (missingbulb/RaunTruth#1818)
    field = '#detail-pane .tag-field'
    run = replayed(tmp_path, 'owner-setup', [
        {'kind': 'click', 'key': '#images-rows .img-row input', 'text': ''},
        {'kind': 'fill', 'key': f'{field} input', 'value': '-1', 'enter': True},
        {'kind': 'click', 'key': '#detail-pane > div > div:nth-of-type(2) > button', 'text': 'Add'}])
    assert [s['error'] for s in run['steps']] == [None] * 3, run['steps']
    assert not run['steps'][2]['writes'] and not [f for f in run['findings'] if f['sig'].startswith('dead ')], run['findings']


def test_a_refusal_the_walk_itself_caused_is_not_the_pages_fault(tmp_path):
    # long: a walk boots its world and its page, as every case of this file does, which no smaller world shortens
    # Google throttles, and the page, signed out and opened on another study, says each study's file it could not read; a member signs
    # out of a private study and starts an analysis, whose areas Drive then refuses (missingbulb/RaunTruth#1819)
    throttled = replayed(tmp_path / 'throttled', 'owner', [
        {'kind': 'event', 'event': 'driveThrottles', 'n': 0},
        {'kind': 'click', 'key': '#user-menu > summary'}, {'kind': 'click', 'key': '#sign-out'},
        {'kind': 'event', 'event': 'switchStudy', 'n': 0}])
    signed_out = replayed(tmp_path / 'signed-out', 'member', [
        {'kind': 'click', 'key': '#load-remote'},
        {'kind': 'click', 'key': '#remote-list > button:last-of-type'},
        {'kind': 'click', 'key': '#remote-open'},
        {'kind': 'click', 'key': '#user-menu > summary'},
        {'kind': 'click', 'key': '#sign-out'},
        {'kind': 'click', 'key': '#annotate-scratch'}])
    for run, line in ((throttled, 'throttling'), (signed_out, 'areas were not read')):
        assert [s['error'] for s in run['steps']] == [None] * len(run['steps']), run['steps']
        assert line in json.dumps([s['heard'] for s in run['steps']]), 'the page never said it, so the case proves nothing'
        assert not [f for f in run['findings'] if f['oracle'] == 'console'], run['findings']


def test_what_an_element_waits_on_that_no_rule_says_is_read_off_the_page():
    # Python unloaded holds no memory, so the status bar shows none (missingbulb/RaunTruth#1820)
    script = """
    import { waitsOn } from './oracles.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8'));
    const all = { tagged: true, gesture: true, memoryUnread: true }, none = { tagged: false, gesture: false, memoryUnread: false };
    console.log(JSON.stringify([['#file-tags', 'on'], ['#image-hint', 'on'], ['#sb-memory', 'gone']].map(([select, seen]) =>
      [waitsOn(effects, select, seen, all), waitsOn(effects, select, seen, none), waitsOn(effects, select, seen === 'on' ? 'gone' : 'on', all)])));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == [[True, False, False]] * 3


def replayed(tmp_path, world, steps):
    os.makedirs(tmp_path, exist_ok=True)
    plan = {'world': {'name': world, 'path': os.path.join(HERE, 'worlds', world + '.json')}, 'seed': 1, 'focus': [], 'plants': [],
            'steps': [{'i': i, 'action': {'family': 'a control', 'file': 'png', 'confirm': True, **a}} for i, a in enumerate(steps)]}
    (tmp_path / 'plan.json').write_text(json.dumps(plan), encoding='utf-8')
    return explore(tmp_path / 'run', '--replay', str(tmp_path / 'plan.json'))



def test_confirming_a_sharing_correction_may_write_the_sharing_it_names(tmp_path):
    # the owner fixes the root's link sharing: the root is unshared and the study file given its own link, in one press.
    # On a later visit, the next save asks by the site's key whether the index file is still shared by link; Drive answers
    # 404 for the one the unsharing took its link from, and the page shares it again: the browser's line for that 404 is
    # no finding (missingbulb/RaunTruth#1666)
    run = replayed(tmp_path, 'owner-setup', [
        {'kind': 'click', 'key': '#setup-rail > div:nth-of-type(2) > a:nth-of-type(2)', 'text': 'People & sharing'},
        {'kind': 'click', 'key': '#sharing-corrections > li > button', 'text': 'Fix: Make it shared with named people only'},
        {'kind': 'click', 'key': '#sharing-corrections > li > details > div > div > button:nth-of-type(1)', 'text': 'Confirm'},
        {'kind': 'event', 'event': 'reload', 'family': 'navigation'},
        {'kind': 'click', 'key': '#setup-rail > div:nth-of-type(2) > a:nth-of-type(1)', 'text': 'About'},
        {'kind': 'fill', 'key': '#set-name', 'text': 'TestStudy', 'value': 'Renamed', 'enter': True, 'family': "Study Setup's settings and sources"}])
    assert sorted(op for op, _ in run['steps'][2]['writes']) == ['share', 'unshare'], 'the correction wrote nothing, so the case proves nothing'
    assert ['share', 'RaunTruth-images.json'] in run['steps'][5]['writes'], 'the save asked nothing of the index file, so the case proves nothing'
    assert not run['findings'], run['findings']


def test_a_study_that_could_not_come_in_is_not_held_to_its_shell_states(tmp_path):
    # offline, a study's file not kept cannot be fetched: the address names it, the page still shows the study before
    run = replayed(tmp_path, 'offline-tagger', [
        {'kind': 'event', 'event': 'offline'},
        {'kind': 'click', 'key': '#study-menu > summary', 'text': 'Switch study'},
        {'kind': 'click', 'key': '#study-list > a:nth-of-type(4)', 'text': 'Acme Counter Tag & Optimize'}])
    assert run['steps'][2]['vars']['online'] is False
    assert not [f for f in run['findings'] if f['oracle'] == 'shellStates'], run['findings']


def test_a_walk_left_off_the_app_while_offline_comes_back_online_before_it_returns(tmp_path):
    # a reload with the network gone leaves the browser's error page: a person there goes online again, then back to
    # the app, as the walk drawing from what it offers does; returning while still offline fails at every step
    # long: a walk boots its world and its page, as every case of this file does, which no smaller world shortens
    script = """
    import { walk } from './explore.mjs';
    import { choose, seeded } from './actions.mjs';
    import fs from 'node:fs';
    const [worldPath, out] = process.argv.slice(1);
    const world = { name: 'visitor', ...JSON.parse(fs.readFileSync(worldPath, 'utf8')) };
    const plan = [{ kind: 'event', event: 'offline' }, { kind: 'event', event: 'reload' }];
    const rnd = seeded(1), away = [];
    const driver = {
      opened: async () => {}, around: (go) => go(), done: async () => {},
      next: async ({ i, before, offered }) => {
        if (i < plan.length) return plan[i];
        if (before.app || i > 4) return null;
        away.push(offered.map((o) => o.action.event || o.action.key || o.action.press));
        return choose(offered, rnd);
      },
    };
    const run = await walk({ world, worldPath, seed: 1, budget: 6, focus: [], plants: [], out, driver });
    console.log(JSON.stringify({ away, steps: run.steps.map((s) => ({ event: s.action.event, error: s.error })) }));
    """
    r = run_driver(None, os.path.join(HERE, 'worlds', 'visitor.json'), str(tmp_path), node_args=['--input-type=module', '-e', script],
                   cwd=HERE, timeout=WALK_SECONDS, check=False)
    if r.returncode == 2:
        pytest.skip(r.stderr.strip())
    assert r.returncode == 0, r.stdout + r.stderr
    said = json.loads(r.stdout.strip().split('\n')[-1])
    assert said['steps'][1]['error'], 'the reload offline did not fail, so the walk never left the app and the case proves nothing'
    assert said['away'] == [['online'], ['returnToApp']], said
    assert [s['event'] for s in said['steps'][2:]] == ['online', 'returnToApp'] and not said['steps'][3]['error'], said


def test_bookkeeping_is_allowed_only_where_the_step_stood_to_make_it():
    script = """
    import { bookkeeping } from './oracles.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8'));
    const st = (vars, open) => ({ vars, open });
    const out = [
      bookkeeping(effects, st({ signedIn: false }, ['#study-menu']), st({ signedIn: false }, []), { kind: 'click' }),
      bookkeeping(effects, st({ signedIn: false }, ['#study-menu']), st({ signedIn: false }, ['#study-menu', '#other']), { kind: 'click' }),
      bookkeeping(effects, st({ signedIn: false }, ['#study-menu']), st({ signedIn: false }, []), { kind: 'key' }),
      bookkeeping(effects, st({ signedIn: false }, []), st({ signedIn: false }, []), { kind: 'click' }),
      bookkeeping(effects, st({ signedIn: false }, []), st({ signedIn: true }, []), { kind: 'click' }),
      bookkeeping(effects, st({ signedIn: false }, ['#model']), st({ signedIn: false }, []), { kind: 'canvas' }),
      bookkeeping(effects, st({ signedIn: false }, ['#study-menu']), st({ signedIn: false }, []), { kind: 'drag' }),
      bookkeeping(effects, st({ signedIn: false }, ['#image-pick']), st({ signedIn: false }, []), { kind: 'edge' }),
      bookkeeping(effects, st({ signedIn: false }, []), st({ signedIn: false }, ['#other']), { kind: 'edge' }),
    ];
    console.log(JSON.stringify(out));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    closes, opens, pressed, nothing, signed, image_clicked, image_dragged, edge_closes, edge_opens = json.loads(r.stdout)
    assert closes == ['open'] and opens == [] and pressed == [] and nothing == []
    # a press on the image is a press away from the menu as much as a click is
    assert image_clicked == ['open'] and image_dragged == ['open']
    # and a press on a bar's edge, which opens nothing of its own (missingbulb/RaunTruth#1817)
    assert edge_closes == ['open'] and edge_opens == []
    assert 'settings' in signed and 'signin' in signed and 'storage.rauntruth-google-sign-in' in signed


def test_the_details_the_images_name_unfolds_are_not_found_wrong_for_showing(tmp_path):
    run = replayed(tmp_path, 'annotator', [
        {'kind': 'click', 'key': '#load-remote', 'text': ''},
        {'kind': 'click', 'key': '#remote-list > button:nth-of-type(1)', 'text': 'Lab images (3)'},
        {'kind': 'click', 'key': '#remote-list > button:nth-of-type(3)', 'text': 'wide scan.png 3.4 MB'},
        {'kind': 'click', 'key': '#remote-open', 'text': 'Open'},
        {'kind': 'click', 'key': '#image-box > div:nth-of-type(1) > h2', 'text': 'wide scan.png'},
        {'kind': 'click', 'key': '#file-name', 'text': 'Details'}])
    assert run['steps'][5]['vars']['image'] == 'original', run['steps']
    assert not [f for f in run['findings'] if f['oracle'] == 'shellStates'], run['findings']


def test_why_the_flicker_just_after_google_renewed_the_sign_in_is_not_found_wrong(tmp_path):
    # the token has run out: the click signs back in through Google's window, a renewal, and the button slides open
    run = replayed(tmp_path, 'expired-token', [
        {'kind': 'click', 'key': '#sign-in-again', 'text': 'Sign back in'},
        {'kind': 'key', 'press': '0'}])
    assert '#why-flicker' in run['steps'][0]['change']['controls']['added'], 'no renewal showed the button, so the case proves nothing'
    assert not [f for f in run['findings'] if f['oracle'] == 'shellStates' and 'flicker' in f['sig']], run['findings']


def test_an_element_a_renewal_shows_is_allowed_on_only_for_its_while():
    script = """
    import { shownByRenewal } from './oracles.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8'));
    const [r] = effects.shellStates.renewed;
    console.log(JSON.stringify([shownByRenewal(effects, r.select, 0), shownByRenewal(effects, r.select, r.for),
      shownByRenewal(effects, r.select, r.for + 1), shownByRenewal(effects, r.select, null), shownByRenewal(effects, '#acme-other', 0)]));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    at_once, on_its_end, past_it, never_renewed, another = json.loads(r.stdout)
    assert at_once and on_its_end
    assert not past_it and not never_renewed and not another


def test_undo_is_held_to_put_back_only_a_step_that_made_history():
    script = """
    import { ORACLES } from './oracles.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8'));
    const family = effects.families.find((f) => f.family === 'undo');
    const st = (pressed) => ({ controls: [{ key: '#show-gt-added', pressed, value: null }] });
    const step = (made) => ({ family, action: { kind: 'click', key: '#gt-undo' }, after: st(true),
      previous: { before: st(false), action: { kind: 'click', key: '#show-gt-added' },
        change: { controls: { added: [], removed: [], changed: made } } } });
    console.log(JSON.stringify([ORACLES.reverts(step(['#show-gt-added'])).length, ORACLES.reverts(step(['#show-gt-added', '#eh-list'])).length]));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    view_toggle, history_made = json.loads(r.stdout)
    assert view_toggle == 0 and history_made == 1


def test_a_row_that_moves_in_its_list_is_not_a_control_lost_by_undo():
    # undo rebuilds the task list, so a done row's button sits at another li index; what undo must put back is each
    # control as many times as it was there, never the place each has in a list
    script = """
    import { ORACLES } from './oracles.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8'));
    const family = effects.families.find((f) => f.family === 'undo');
    const row = (n) => ({ key: `#gt-tasks > li:nth-of-type(${n}) > div:nth-of-type(1) > button:nth-of-type(2)`, pressed: null, value: null });
    const step = (before, after) => ({ family, action: { kind: 'click', key: '#gt-undo' }, after: { controls: after },
      previous: { before: { controls: before }, action: { kind: 'click', key: '#fx-done' },
        change: { controls: { added: [], removed: [], changed: ['#eh-list'] } } } });
    const found = (before, after) => ORACLES.reverts(step(before, after)).length;
    console.log(JSON.stringify([found([row(2)], [row(1)]), found([row(2)], []),
      found([row(1), row(2)], [row(1)]), found([row(1)], [row(1), row(2)]),
      found([row(1), { key: '#point-menu > button:nth-of-type(1)', pressed: null, value: null }], [row(1)])]));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    moved, lost, one_of_two_lost, one_too_many, menu_closed = json.loads(r.stdout)
    # a right-click menu open before the step closed at the next press, which no undo opens again
    assert menu_closed == 0
    assert moved == 0 and lost == 1
    assert one_of_two_lost == 1 and one_too_many == 1


def test_a_study_read_again_offline_with_no_copy_of_the_site_is_not_held_to_its_shell_states(tmp_path):
    # Start New, offline, mounts the study again, which reads its file again: the walk's device keeps no copy of the site
    # (no service worker), so the read fails and the study, its title still on show, does not come back in
    run = replayed(tmp_path, 'owner', [
        {'kind': 'click', 'key': '#load-remote', 'text': 'Open from Google Drive'},
        {'kind': 'click', 'key': '#remote-list > button:nth-of-type(1)', 'text': 'mouse01_slice02.png'},
        {'kind': 'click', 'key': '#remote-open', 'text': 'Open'},
        {'kind': 'event', 'event': 'offline'},
        {'kind': 'click', 'key': '#annotate-scratch', 'text': 'Start New'}])
    assert any('study.json' in m['line'] for m in run['steps'][4]['heard']), 'the study was not read again offline, so the case proves nothing'
    assert not [f for f in run['findings'] if f['oracle'] == 'shellStates'], run['findings']


def test_the_browsers_line_for_a_download_google_throttled_is_not_found_wrong(tmp_path):
    # Google throttles the site's downloads, and the page, opened again, reads the study's files: Google's refusal lacks
    # the header that lets the page read it, so Chromium logs each as a failed load, which the page itself cannot keep quiet
    run = replayed(tmp_path, 'annotator', [
        {'kind': 'event', 'event': 'driveThrottles', 'n': 0},
        {'kind': 'event', 'event': 'reload'}])
    assert any('ERR_FAILED' in m['line'] for s in run['steps'] for m in s['heard']), 'Google refused nothing, so the case proves nothing'
    assert not [f for f in run['findings'] if 'ERR_FAILED' in f['sig']], run['findings']


def test_a_file_removed_elsewhere_is_a_persons_never_one_the_site_made(tmp_path):
    # each removal takes the first file the event may take, so the removals together take every one of them
    # long: a world booted and a step settled per file, as every walk of this file's is, are the case itself
    run =replayed(tmp_path, 'owner-setup', [{'kind': 'event', 'event': 'driveRemoved', 'n': 0}] * 25)
    removed = [s['action']['said'] for s in run['steps'] if 'said' in s['action']]
    assert len(removed) >= 5, removed
    assert not [n for n in removed if re.match(r'rauntruth-', n, re.I)], removed


def test_opening_a_file_removed_elsewhere_after_it_was_listed_is_not_found_wrong(tmp_path):
    # the dialog lists the folder, a person removes the file it lists first elsewhere, and the page asks Drive for it
    run = replayed(tmp_path, 'visitor', [
        {'kind': 'click', 'key': '#load-remote', 'text': 'Open from Google Drive'},
        {'kind': 'event', 'event': 'driveRemoved', 'n': 0},
        {'kind': 'click', 'key': '#remote-list > button:nth-of-type(1)', 'text': '2026-03-14 two channels.tif'},
        {'kind': 'click', 'key': '#remote-open', 'text': 'Open'}])
    assert any('404' in m['line'] for s in run['steps'][2:] for m in s['heard']), 'Drive refused nothing, so the case proves nothing'
    assert not [f for f in run['findings'] if 'Not Found' in f['sig']], run['findings']


def test_a_walk_whose_page_said_only_what_the_explorer_allows_passes(tmp_path):
    # a person Drive refuses the study's folder, refused as the page boots: Chromium logs each 404 before any step,
    # which the walk allows, and a walk that found nothing exits 0
    r = run_driver(os.path.join(HERE, 'explore.mjs'), '--out', str(tmp_path), '--quiet', '--world', 'stranger', '--seed', '50',
                   '--steps', '2', timeout=WALK_SECONDS, check=False)
    with open(os.path.join(tmp_path, 'steps.json'), encoding='utf-8') as f:
        run = json.load(f)
    assert any('404' in m['line'] for s in run['steps'] for m in s['heard']), 'Drive refused nothing, so the case proves nothing'
    assert not run['findings'] and r.returncode == 0, r.stdout + r.stderr


def test_a_refusal_the_world_caused_and_what_the_page_says_of_it_are_not_found_wrong(tmp_path):
    # the owner stops sharing the study's folder with this member while the dialog that lists it is open: Drive answers
    # the page's next read of the folder 404, which Chromium logs and the page tells the person of; and the page, opened
    # again, says the account cannot see it
    run = replayed(tmp_path, 'member', [
        {'kind': 'click', 'key': '#sb-res-icon', 'text': 'Resources'},
        {'kind': 'event', 'event': 'offline'},
        {'kind': 'click', 'key': '#storage-list > details:nth-of-type(2) > summary > button', 'text': 'Make Available Offline'},
        {'kind': 'event', 'event': 'accessRemoved'},
        {'kind': 'event', 'event': 'online'},
        {'kind': 'event', 'event': 'reload'},
        {'kind': 'click', 'key': '#load-remote', 'text': 'Open from Google Drive'}])
    heard = [[m['line'] for m in s['heard']] for s in run['steps']]
    assert any('404' in line for said in heard[:5] for line in said), 'the world refused nothing, so the case proves nothing'
    assert any('cannot see this' in line for said in heard[5:] for line in said), 'the page said nothing of the refusal opened again, so the case proves nothing'
    assert not [f for f in run['findings'] if f['class'] == 'bug'], run['findings']

def test_what_a_look_reads_of_a_wrapped_link_and_a_dialog_over_a_dialog():
    r = run_driver(os.path.join(HERE, 'page_look_cases.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr


SESSION = os.path.join(HERE, 'session.mjs')
BRIEFS = os.path.join(HERE, '..', '..', '.claudinite', 'local', 'packs', 'nor-finder', 'skills', 'exploring-the-ui')


class Session:
    """A persona's session (session.mjs) in a world: page(...) runs one command, giving its exit code and what it printed."""

    def __init__(self, out, *args):
        self.out = out
        r = run_driver(SESSION, 'start', '--out', str(out), *args, timeout=WALK_SECONDS, check=False)
        assert r.returncode == 0, r.stdout + r.stderr
        self.first = r.stdout

    def page(self, *args):
        r = subprocess.run([os.path.join(self.out, 'page'), *args], capture_output=True, text=True, timeout=WALK_SECONDS)
        return r.returncode, r.stdout + r.stderr

    def log(self):
        code, said = self.page('end', '--findings', '0')
        assert code == 0, said
        with open(os.path.join(self.out, 'session.json'), encoding='utf-8') as f:
            return json.load(f)


def numbered(listing, words):
    """The number a look gives the control whose line holds the words."""
    found = [m.group(1) for m in re.finditer(r'^\s+(\d+)\. (.*)$', listing, re.M) if words in m.group(2)]
    assert len(found) == 1, (words, listing)
    return found[0]


@pytest.mark.chromium_only
def test_a_persona_says_what_it_expects_before_a_step_and_how_it_went_after(tmp_path):
    s = Session(tmp_path / 's', '--world', 'visitor', '--persona', 'user')
    try:
        # what a person sees: the words on a control and its number, never the page's own name for it
        assert 'Switch between dark and light' in s.first
        assert not re.search(r'#[\w-]+|\bid=|nth-of-type', s.first), s.first
        version = numbered(s.first, 'button "v')
        code, said = s.page('act', version)
        assert code == 2 and 'Refused' in said and '--expect' in said, said
        code, said = s.page('act', version, '--expect', 'a list of what changed in each version opens')
        assert code == 0 and 'Version history' in said, said
        # the next step waits for the verdict on this one
        code, refused = s.page('key', 'Escape', '--expect', 'the list closes')
        assert code == 2 and 'saw --as-expected' in refused, refused
        code, said = s.page('saw', '--as-expected', 'partly', 'a list opened, with no dates on it')
        assert code == 0, said
        code, said = s.page('key', 'Escape', '--expect', 'the list closes')
        assert code == 0, said
        # a name the page has for one of its parts, which nothing shown says, and one the screen does say
        s.page('saw', '--as-expected', 'yes', 'history-dlg closed')
        s.page('act', numbered(said, 'named "You, on this device"'), '--expect', 'a menu with Sign in opens')
        log = s.log()
    finally:
        s.page('end')
    # the two refused commands made no step
    opened, closed, menu = log['steps']
    assert opened['expectation'] == 'a list of what changed in each version opens'
    assert opened['verdict'] == {'asExpected': 'partly', 'words': 'a list opened, with no dates on it'}
    # the step never judged is in the log as such
    assert menu['expectation'] == 'a menu with Sign in opens' and menu['verdict'] is None
    assert log['beyondTheScreen'] == [{'step': 2, 'word': 'history-dlg'}], log['beyondTheScreen']
    # the dialog grows open: its frames are on a sheet, and the animation the page started is named
    assert opened['happened']['frames'] > 1 and os.path.getsize(opened['happened']['sheet']) > 0, opened['happened']
    assert opened['happened']['motions'], opened['happened']


@pytest.mark.chromium_only
def test_a_step_that_changes_the_screen_at_once_is_caught_as_it_ended(tmp_path):
    """A change painted in one frame, on a page with no motion, as a loaded machine paints an animated one: each step's
    frames end on what the screen shows after it, and a step that changes nothing has no frame but the one before it.
    Several openings and closings, as a frame lost only every other time is lost in one of them."""
    from PIL import Image, ImageChops
    still = 'style:*, *::before, *::after, ::backdrop { animation: none !important; transition: none !important }'
    s = Session(tmp_path / 's', '--world', 'visitor', '--persona', 'user', '--plant', still)
    version = numbered(s.first, 'button "v')
    try:
        for command in [('act', version), ('key', 'Escape')] * 3 + [('key', 'F8')] * 2:
            code, said = s.page(*command, '--expect', 'it does what it does')
            assert code == 0, said
            s.page('saw', '--as-expected', 'yes', 'it did')
        log = s.log()
    finally:
        s.page('end')

    def apart(frame, shot):
        """How far a frame is from a screenshot: the mean difference of a pixel's grey, of 255."""
        diff = ImageChops.difference(frame, Image.open(shot).convert('L').resize(frame.size)).histogram()
        return sum(v * n for v, n in enumerate(diff)) / sum(diff)

    # the first key that is no shortcut may draw the keyboard's focus ring; the same key again changes nothing
    *changed, _, nothing = log['steps']
    assert len(changed) == 6
    for step in changed:
        assert step['happened']['frames'] > 1, (step['did'], step['happened'])
        frames = tmp_path / 's' / 'seen' / f'step-{step["i"] + 1:03d}-frames'
        last = Image.open(frames / sorted(os.listdir(frames))[-1]).convert('L')
        after, before = apart(last, step['after']['shot']), apart(last, step['before']['shot'])
        assert after < before / 4, (step['did'], after, before, step['happened'])
    assert nothing['happened']['frames'] == 1 and nothing['happened']['changedFor'] == 0, nothing['happened']


def test_a_persona_can_do_what_a_tip_teaches_a_hand_to_do(tmp_path):
    """What the novice runs of the tips could not do: drag an edge and double-click it, hold a key, right-click, drag
    holding a key, use a dialog opened over another, follow a control by one number from look to look; and a hover waits
    for the help it opens, which the look then says."""
    s = Session(tmp_path / 's', '--world', 'visitor', '--persona', 'user')
    judge = lambda: s.page('saw', '--as-expected', 'yes', 'it did')
    try:
        report = numbered(s.first, 'named "Report a problem"')
        code, said = s.page('hover', report, '--expect', 'it says what it does')
        assert code == 0 and 'A help box shows: "Report a problem: opens a new GitHub issue' in said, said
        judge()
        edge = numbered(s.first, 'edge')
        code, said = s.page('act', edge, '--by', '80,0', '--expect', 'the left bar grows')
        assert code == 0 and 'dragged' in said and 'did not take it' not in said, said
        judge()
        code, said = s.page('act', edge, '--double', '--expect', 'the left bar goes back')
        assert code == 0 and 'double-clicked' in said and 'did not take it' not in said, said
        judge()
        code, said = s.page('key', '4', '--hold', '300', '--expect', 'nothing, no image is open')
        assert code == 0 and 'held the 4 key for 300 ms' in said, said
        judge()
        # a dialog over a dialog: what is in the top one can be used
        code, said = s.page('act', numbered(said, 'named "Resources"'), '--expect', 'what the page uses opens')
        judge()
        code, said = s.page('act', numbered(said, 'Make Available Offline"  [in: TestStudy]'), '--expect', 'a box to get ready offline')
        assert 'A dialog is open, "Prepare for Offline"' in said and re.search(r'^\s+\d+\. .*\[in: Prepare for Offline\]', said, re.M), said
        judge()
        for _ in range(2):
            code, said = s.page('key', 'Escape', '--expect', 'it closes')
            judge()
        # one control, one number, whatever opened and closed between
        assert numbered(said, 'named "Report a problem"') == report, said
        # right-click and a drag holding a key, on an image
        code, said = s.page('act', numbered(said, 'named "Open from Google Drive"'), '--expect', 'the study folder')
        judge()
        code, said = s.page('act', numbered(said, 'two channels.tif'), '--expect', 'it is chosen')
        judge()
        code, said = s.page('act', numbered(said, 'button "Open"'), '--expect', 'the image opens')
        judge()
        picture = numbered(said, 'the picture')
        code, said = s.page('act', picture, '--right', '--at', '0.5,0.5', '--expect', 'a menu')
        assert code == 0 and 'right-clicked the picture at 0.5,0.5' in said and re.search(r'^\s+\d+\. row ', said, re.M), said
        judge()
        s.page('key', 'Escape', '--expect', 'the menu closes')
        judge()
        code, said = s.page('act', picture, '--at', '0.3,0.3', '--to', '0.6,0.6', '--holding', 'Shift', '--expect', 'the view slides')
        assert code == 0 and 'holding Shift' in said and 'did not take it' not in said, said
        judge()
        log = s.log()
    finally:
        s.page('end')
    kinds = [step['action'] for step in log['steps']]
    assert {'kind': 'edge', 'by': [80, 0]}.items() <= kinds[1].items(), kinds[1]
    assert kinds[2]['kind'] == 'dblclick' and {'kind': 'key', 'press': '4', 'hold': 300}.items() <= kinds[3].items(), kinds[2:4]
    # the left bar's width, which the edge's drag changes and its double-click puts back, is kept
    assert [c for c in log['steps'][1]['happened']['changed'] if c.startswith('storage.')], log['steps'][1]['happened']
    assert kinds[-1]['holding'] == 'Shift' and kinds[-1]['kind'] == 'drag', kinds[-1]


@pytest.mark.chromium_only
def test_a_persona_draws_round_an_area_through_as_many_places_as_it_says(tmp_path):
    """A lasso is a line all the way round, which a straight drag from one place to another never encloses."""
    s = Session(tmp_path / 's', '--world', 'tagger-marks-areas', '--persona', 'user')
    go = lambda listing, words: s.page('act', numbered(listing, words), '--expect', 'it goes on')[1]
    judge = lambda: s.page('saw', '--as-expected', 'yes', 'it did')
    try:
        said = go(s.first, 'named "Open from Google Drive"'); judge()
        said = go(said, 'mouse01_slice03.png'); judge()
        said = go(said, 'button "Open"'); judge()
        picture = numbered(said, 'the picture')
        said = go(said, 'button "Image"'); judge()
        damaged = re.search(r'^\s+(\d+)\. .*named "Add Area"', said, re.M).group(1)
        s.page('act', damaged, '--expect', 'it asks for a line'); judge()
        code, said = s.page('act', picture, '--at', '0.2,0.2', '--to', '0.8,0.2', '--to', '0.8,0.8', '--to', '0.2,0.8',
                            '--expect', 'an area is kept')
        assert code == 0 and 'Damaged area marked.' in said, said
    finally:
        s.page('end')


@pytest.mark.chromium_only
def test_a_world_whose_images_are_tagged_or_cut_into_tiles_shows_them(tmp_path):
    """The worlds a tip about tags or tiles is tried in: the tagged world's tags to filter by, and the tiles world's map,
    a tile picked and begun, done once the count is checked in it, with key 4 held over it."""
    s = Session(tmp_path / 't', '--world', 'tagged')
    try:
        code, said = s.page('act', numbered(s.first, 'named "Open from Google Drive"'), '--expect', 'the images, with their tags')
        assert code == 0 and re.search(r'^\s+\d+\. button "damaged" ', said, re.M) and 'checked cohort A mouse01_slice03.png' in said, said
    finally:
        s.page('end')
    s = Session(tmp_path / 's', '--world', 'tiles')
    go = lambda listing, words, expect: s.page('act', numbered(listing, words), '--expect', expect)[1]
    judge = lambda: s.page('saw', '--as-expected', 'yes', 'it did')
    try:
        said = go(s.first, 'named "Open from Google Drive"', 'the images'); judge()
        said = go(said, 'mouse01_slice03.png', 'chosen'); judge()
        said = go(said, 'button "Open"', 'it opens'); judge()
        said = go(said, 'read out as "Start New"', 'edit mode'); judge()
        said = go(said, 'button "Run algorithm"', 'counted'); judge()
        assert len(re.findall(r'named "Tile \d: not started"', said)) == 9, said
        said = go(said, 'named "Tile 5: not started"', 'the middle tile, framed'); judge()
        assert 'named "Tile 5: begun"' in said, said
        code, said = s.page('key', '4', '--hold', '300', '--expect', 'the whole image while held'); judge()
        assert code == 0, said
        said = go(said, 'checkbox "The count is right"', 'the tile is done'); judge()
        assert 'named "Tile 5: done"' in said, said
    finally:
        s.page('end')


@pytest.mark.chromium_only
def test_a_control_that_looks_unlike_its_neighbours_is_named_the_odd_one_out(tmp_path):
    s = Session(tmp_path / 's', '--world', 'visitor', '--plant', 'style:#sb-report { border-radius: 9px !important }')
    try:
        code, said = s.page('styles')
    finally:
        s.page('end')
    assert code == 0, said
    lines = said.split('\n')
    odd = [k for k, line in enumerate(lines) if 'ODD ONE OUT' in line and 'Report a problem' in line]
    assert odd and 'corner radius 9' in lines[odd[0] + 1], said
    # its neighbours, alike, are not
    assert not [line for line in lines if 'ODD ONE OUT' in line and 'Online or offline' in line], said


def test_the_images_a_world_draws_of_one_sample_differ(tmp_path):
    """The page names an image by its bytes (a mark, an Analysis File's subfolder), so three images of one folder are three."""
    import sys

    import numpy as np
    from PIL import Image
    sys.path.insert(0, HERE)
    import prepare
    acme = tmp_path / 'acme'
    prepare.tree([{'name': f'slide {k}.png', 'sample': 'png'} for k in range(3)], str(acme))
    assert len({hashlib.sha256(p.read_bytes()).hexdigest() for p in acme.iterdir()}) == 3
    # what is counted is where the stand-in worker's one answer says it is, whatever the image's name
    prepare.squares(str(tmp_path / 'squares.png'))
    bright = lambda p: (np.asarray(Image.open(p)) > 128).tolist()
    assert all(bright(p) == bright(tmp_path / 'squares.png') for p in acme.iterdir())


def a_world(at, names):
    at.write_text(json.dumps({'drive': {'tree': [{'name': n, 'sample': 'png'} for n in names]}}), encoding='utf-8')
    return str(at)


def test_a_world_kept_is_prepared_once_and_one_of_another_tree_apart(tmp_path):
    import sys
    sys.path.insert(0, HERE)
    import prepare
    kept = tmp_path / 'kept'
    first = prepare.kept(a_world(tmp_path / 'acme.json', ['slide.png']), str(kept))
    assert sorted(os.listdir(first['rootDir'])) == ['slide.png'] and os.path.exists(first['answers'])
    # not made again: what the first making drew, taken away, stays away
    os.remove(first['files']['photo'])
    again = prepare.kept(a_world(tmp_path / 'acme again.json', ['slide.png']), str(kept))
    assert again == first and not os.path.exists(first['files']['photo'])
    # a world of another tree is made on its own, the first one's left as it was
    other = prepare.kept(a_world(tmp_path / 'other.json', ['slide.png', 'scan.png']), str(kept))
    assert sorted(os.listdir(other['rootDir'])) == ['scan.png', 'slide.png'] and os.path.exists(other['files']['photo'])
    assert sorted(os.listdir(first['rootDir'])) == ['slide.png']


def test_a_study_of_the_repo_has_its_model_schema_where_the_walk_reads_it_from_github(tmp_path):
    # Sources reads the model's format from the public repo, which holds every study's schema
    run = replayed(tmp_path, 'owner-setup', [
        {'kind': 'click', 'key': '#setup-rail > div:nth-of-type(1) > button:nth-of-type(6)', 'text': 'Sources'}])
    assert not [f for f in run['findings'] if f['class'] == 'bug'], run['findings']


def shell_findings(run, name):
    return [f for f in run['findings'] if f['oracle'] == 'shellStates' and f['what'].startswith(name + ' (')]


# the Image Viewer, a study that opens images from the computer as well as from Drive
TO_THE_VIEWER = [{'kind': 'click', 'key': '#study-menu > summary', 'text': 'Switch study'},
                 {'kind': 'click', 'key': '#study-list > a', 'text': 'Image Viewer'}]


def test_a_stack_flipped_to_2d_is_still_a_stack_and_the_viewers_link_row_its_dialog_opens_is_not_found_wrong(tmp_path):
    run = replayed(tmp_path, 'visitor', TO_THE_VIEWER + [
        {'kind': 'click', 'key': '#load-main', 'text': '', 'file': 'stack'},
        {'kind': 'click', 'key': '#swap-key', 'text': '2D'},
        {'kind': 'click', 'key': '#load-remote', 'text': 'Open from Google Drive', 'family': 'load'}])
    loaded, flipped = run['steps'][2]['vars'], run['steps'][3]['vars']
    assert loaded['stack'], 'no stack opened, so the case proves nothing'
    assert flipped['stack'] and not flipped.get('shows3d'), flipped
    assert not shell_findings(run, "3D or 2D's key"), run['findings']
    assert run['steps'][4]['shell']['checked'], 'the rules checked nothing in the Image Viewer, so the case proves nothing'
    assert not shell_findings(run, "Image Viewer's link row"), run['findings']


def test_a_2d_image_under_its_marks_is_offered_to_click_and_drag_and_edit_history_opened_is_not_found_wrong(tmp_path):
    run = replayed(tmp_path, 'visitor', [
        {'kind': 'click', 'key': '#load-remote', 'text': 'Open from Google Drive'},
        {'kind': 'click', 'key': '#remote-list > button:nth-of-type(1)', 'text': '2026-03-14 two channels.tif'},
        {'kind': 'click', 'key': '#remote-open', 'text': 'Open'},
        {'kind': 'canvas', 'key': '#base', 'text': '', 'at': [0.4, 0.6]},
        {'kind': 'drag', 'key': '#base', 'text': '', 'at': [0.3, 0.3], 'to': [0.7, 0.6]},
        {'kind': 'click', 'key': '#annotate-scratch', 'text': 'Start New'},
        {'kind': 'click', 'key': '#history-btn', 'text': 'Edit History'}])
    shown = run['steps'][3]['vars']
    assert shown['image'] != 'none' and not shown.get('shows3d'), 'no 2D image open, so the case proves nothing'
    for s in run['steps'][3:5]:
        assert '#base' in s['offered'] and not s['error'], (s['offered'], s['error'])
    assert run['steps'][6]['shell']['checked'], 'the rules checked nothing after the press, so the case proves nothing'
    assert not shell_findings(run, 'Edit History'), run['findings']


def test_what_keys_downloads_and_signing_in_and_out_change_is_declared():
    script = """
    import { ORACLES } from './oracles.mjs';
    import { family } from './actions.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8'));
    const odd = (action, categories) => ORACLES.unexpectedChange({ family: family(effects, action, { text: action.text, ids: action.ids }), action,
      change: { categories }, always: effects.always }).map((f) => f.sig);
    console.log(JSON.stringify([
      odd({ kind: 'key', press: 'Enter' }, ['dialog', 'html.gtLookup', 'storage.rauntruth-drive-recent', 'url']),
      odd({ kind: 'click', key: '#image-dl', text: 'Download Image' }, ['download']),
      odd({ kind: 'event', event: 'online' }, ['class.offline', 'dialog', 'popup', 'signin']),
      odd({ kind: 'click', key: '#history-btn', text: 'Edit History' }, ['download']),
      odd({ kind: 'click', key: '#sign-in-again-out', text: 'Log Out' }, ['html.mode', 'html.gtLookup', 'html.frozen', 'html.stage', 'url']),
      odd({ kind: 'click', key: '#guide-go', text: "Open Google's window" }, ['dialog', 'popup', 'signin']),
      odd({ kind: 'click', key: '#images-rows > button', text: '2 previews out of date · Update', ids: ['images-rows'] }, ['dialog', 'popup', 'signin']),
    ]));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    enter, download, reconnect, elsewhere, log_out, google_window, previews = json.loads(r.stdout)
    assert enter == [] and download == [] and reconnect == [] and log_out == [] and google_window == [], (enter, download, reconnect, log_out, google_window)
    # updating previews may first ask the person for Google's window (missingbulb/RaunTruth#1816)
    assert previews == [], previews
    assert elsewhere == ['unexplained a control download'], elsewhere


@pytest.mark.chromium_only
def test_an_owner_screenshot_puts_the_walks_own_scale_back(tmp_path):
    # the shot takes two device pixels to a CSS pixel whatever the walk's scale, and every step after it runs at the
    # walk's own: here a walk at 2, which falling back to the browser's default would leave at 1
    script = """
    import { ownerScreenshot } from './explore.mjs';
    import { pw } from '../playwright.mjs';
    const [out] = process.argv.slice(1);
    const browser = await pw.chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 300, height: 200 }, deviceScaleFactor: 2 })).newPage();
    await page.setContent('<p>a page</p>');
    const before = await page.evaluate(() => devicePixelRatio);
    const shot = await ownerScreenshot(page, out + '/owner.png');
    console.log(JSON.stringify({ before, shot, after: await page.evaluate(() => devicePixelRatio), width: await page.evaluate(() => innerWidth) }));
    await browser.close();
    """
    r = run_driver(None, str(tmp_path), node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    said = json.loads(r.stdout.strip().split('\n')[-1])
    from PIL import Image
    assert said['shot'] and Image.open(tmp_path / 'owner.png').size[0] == 600, said
    assert (said['before'], said['after'], said['width']) == (2, 2, 300), said


def test_a_diff_past_a_megabyte_still_names_the_ids_it_touched(tmp_path):
    # a restructure that rewrites most of the page makes a diff of many megabytes, which the walk's focus reads whole
    repo = tmp_path / 'repo'
    (repo / 'web').mkdir(parents=True)
    (repo / 'studies' / 'one' / 'web').mkdir(parents=True)
    git = lambda *a: subprocess.run(['git', '-C', str(repo), *a], check=True, capture_output=True)
    git('init', '-q')
    (repo / 'web' / 'page.html').write_text('<p>before</p>\n')
    git('add', '-A')
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'base')
    (repo / 'web' / 'page.html').write_text('<p id="kept">after</p>\n' + ''.join(f'<i>{"x" * 60} {k}</i>\n' for k in range(40000)))
    script = """
    import { focusFromDiff } from './explore.mjs';
    console.log(JSON.stringify(focusFromDiff('HEAD', process.argv[1])));
    """
    r = run_driver(None, str(repo), node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert json.loads(r.stdout.strip().split('\n')[-1]) == ['#kept']


def test_signing_back_in_may_finish_the_work_that_waited_for_it(tmp_path):
    # a stage change met an expired token and Google's no; the sign-in that then gets a token finishes the change, its
    # write and the stage it shows included, which the click's own family is held to as the work it resumes
    run = replayed(tmp_path, 'owner-setup', [
        {'kind': 'event', 'event': 'expireToken', 'n': 0},
        {'kind': 'event', 'event': 'googleAnswers', 'n': 1},
        {'kind': 'click', 'key': '#stage-menu > summary', 'text': "Change the study's stage"},
        {'kind': 'click', 'key': '#stage-up', 'text': 'Promote'},
        {'kind': 'click', 'key': '#stage-change-go', 'text': 'Promote'},
        {'kind': 'event', 'event': 'googleAnswers', 'n': 0},
        {'kind': 'click', 'key': '#sign-in-again', 'text': 'Sign back in'}])
    assert [s['error'] for s in run['steps']] == [None] * 7, [(s['action'].get('key'), s['error']) for s in run['steps']]
    assert 'html.stage' in run['steps'][6]['change']['categories'], run['steps'][6]['change']
    assert not [f for f in run['findings'] if '#sign-in-again' in f['what']], run['findings']


def test_what_the_page_rightly_does_is_declared_and_what_it_should_not_still_found():
    """Download log downloads, a key on a download control downloads, the online icon (opening Storage) may meet the
    connection's own check flipping offline; a study request's
    second check signed out may change nothing (it asks Google, whose window the person may close), signed in it must
    answer; and the console note a folder's unreadable sharing makes is allowed, another warning still not."""
    script = """
    import { ORACLES } from './oracles.mjs';
    import { family } from './actions.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8'));
    const control = (key) => ({ key, tag: 'button', text: '', ids: [key.slice(1)] });
    const step = (action, categories, signedIn = true) => {
      const c = action.key ? control(action.key) : null;
      const s = { action, control: c, family: family(effects, action, c), always: [], heard: [], change: { categories,
        controls: { added: [], removed: [], changed: [] } }, before: { vars: { online: true, signedIn }, focus: { key: action.key } },
        after: { focus: { key: action.key } } };
      return [...ORACLES.unexpectedChange(s), ...ORACLES.mustChange(s), ...ORACLES.answers(s)].map((f) => f.sig);
    };
    const allowed = (line) => effects.allow.some((a) => new RegExp(a.pattern).test(line));
    console.log(JSON.stringify({
      log: step({ kind: 'click', key: '#log-download' }, ['download']),
      key: step({ kind: 'key', press: 'Enter' }, ['download']),
      online: step({ kind: 'click', key: '#sb-online' }, ['class.offline']),
      checkOut: step({ kind: 'click', key: '#request-check' }, [], false),
      checkIn: step({ kind: 'click', key: '#request-check' }, [], true),
      sharing: allowed('warning: The "data" folder\\'s sharing was not read: Error: Your Google account cannot see this sharing (http://x/a.js)'),
      other: allowed('warning: settings not saved to Google Drive: Signed out of Google (http://x/a.js)'),
    }));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    got = json.loads(r.stdout)
    assert got['log'] == [] and got['key'] == [] and got['online'] == [], got
    assert got['checkOut'] == [] and got['checkIn'] == ['dead #request-check'], got
    assert got['sharing'] and not got['other'], got


def node(script):
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_a_finding_is_told_apart_by_whether_it_comes_again_and_without_what_the_walk_did_to_the_world(tmp_path):
    # long: the run, and its two replays at once, each boot a world and its page, which no smaller world shortens
    # the page wider than its window while offline alone, a button that throws whatever the world does, and a finding
    # no step makes, as one whose cause was a moment's
    plan = {'world': {'name': 'visitor', 'path': os.path.join(HERE, 'worlds', 'visitor.json')}, 'seed': 1, 'focus': [],
            'plants': ['style:.offline { min-width: 4000px } html, body { overflow: visible !important }', 'throw:#user-menu > summary'],
            'steps': [{'i': i, 'action': {'family': 'a control', 'file': 'png', 'confirm': True, **a}} for i, a in enumerate([
                {'kind': 'event', 'event': 'offline'}, {'kind': 'event', 'event': 'online'}, {'kind': 'click', 'key': '#user-menu > summary'}])]}
    (tmp_path / 'plan.json').write_text(json.dumps(plan), encoding='utf-8')
    run = explore(tmp_path / 'run', '--replay', str(tmp_path / 'plan.json'))
    sigs = {f['oracle']: f['sig'] for f in run['findings']}
    assert {'overflow', 'uncaught'} <= set(sigs), run['findings']
    run['findings'].append({'class': 'gap', 'sig': 'gone', 'what': 'seen once', 'oracle': 'answers', 'step': 2, 'steps': [2], 'times': 1})
    file = tmp_path / 'run' / 'steps.json'
    file.write_text(json.dumps(run), encoding='utf-8')
    r = run_driver(os.path.join(HERE, 'explore.mjs'), '--confirm', str(file), timeout=WALK_SECONDS, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    said = {f['sig']: f for f in json.loads((tmp_path / 'run' / 'confirmed.json').read_text(encoding='utf-8'))}
    assert said[sigs['uncaught']]['verdict'] == 'holds'
    assert said[sigs['overflow']]['verdict'] == 'only after what the walk did to the world' and said[sigs['overflow']]['troubles'] == ['offline (step 0)']
    assert said['gone']['verdict'] == 'not found again'


def test_a_change_no_rule_declares_is_only_unfamiliar_and_a_broken_promise_a_bug():
    found = node("""
    import { ORACLES } from './oracles.mjs';
    const s = { action: { kind: 'click', key: '#a' }, family: { family: 'f', must: ['dialog'], may: [] }, change: { categories: ['url'] }, settled: 'busy',
      after: { study: 'teststudy' }, shell: { vars: {}, wrong: [{ name: 'x', select: '#x', path: [], approval: 'agent', expect: 'on', seen: 'gone' }] } };
    console.log(JSON.stringify(Object.fromEntries(['unexpectedChange', 'mustChange', 'settles', 'shellStates'].map((k) => [k, ORACLES[k](s)[0].class]))));
    """)
    assert found == {'unexpectedChange': 'unfamiliar', 'mustChange': 'bug', 'settles': 'unfamiliar', 'shellStates': 'unfamiliar'}


@pytest.mark.chromium_only
def test_a_security_persona_works_its_own_drive_and_never_what_its_account_may_not(tmp_path):
    s = Session(tmp_path / 's', '--world', 'annotator', '--persona', 'security')
    ident = lambda said: re.search(r'\b(fake\w+)\b', said).group(1)
    try:
        code, said = s.page('drive', 'folder', '<img src=x onerror=alert(1)>')
        assert code == 0, said
        folder = ident(said)
        code, said = s.page('drive', 'file', 'a.png', '--in', folder, '--sample', 'png')
        assert code == 0, said
        mine = ident(said)
        assert s.page('drive', 'rename', mine, 'b.png')[0] == 0
        assert s.page('drive', 'share', folder, '--with', 'anyone')[0] == 0
        code, said = s.page('drive', 'list')
        assert code == 0 and 'b.png' in said and '<img src=x onerror=alert(1)>' in said, said
        # what Drive lets a tagger only read stays as it was; the data folder they may write takes their file
        study = re.search(r'(\w+)\s+rauntruth-study\.json', said).group(1)
        code, refused = s.page('drive', 'write', study, '--text', '{}')
        assert code == 2 and 'Drive refuses' in refused, refused
        data = re.search(r'(\w+)\s+Lab images/', said).group(1)
        assert s.page('drive', 'file', 'theirs.json', '--in', data, '--text', '{"a": 1}')[0] == 0
        code, said = s.page('visit', 'https://acme.example/', '--expect', 'nothing')
        assert code == 2, said
        code, said = s.page('visit', '/web/teststudy?image=' + mine, '--expect', 'the app opens with it')
        assert code == 0, said
        s.page('saw', '--as-expected', 'yes', 'it did')
        code, said = s.page('kept')
        assert code == 0 and 'rauntruth-google-sign-in' in said, said
        assert 'googleapis.com/drive' in s.page('traffic')[1]
        log = s.log()
    finally:
        s.page('end')
    # each is a step the walk replays, the refused one none
    ops = [t['action']['op']['do'] for t in log['steps'] if t['action'].get('event') == 'ownDrive']
    assert ops == ['folder', 'file', 'rename', 'share', 'file'], ops


@pytest.mark.chromium_only
def test_only_a_security_persona_has_the_commands_no_one_at_the_screen_has(tmp_path):
    # long: a session boots its world and its page, as every case of this file does, which no smaller world shortens
    s = Session(tmp_path / 's', '--world', 'annotator', '--persona', 'user')
    try:
        for command in (['drive', 'list'], ['visit', '/web/'], ['kept'], ['traffic']):
            code, said = s.page(*command)
            assert code == 2 and 'no such command' in said, said
    finally:
        s.page('end')


def test_everyone_walks_every_week_the_security_testers_in_turn_and_meets_every_place_in_time():
    got = node("""
    import { cast, personas, worlds } from './cast.mjs';
    const weeks = Array.from({ length: 104 }, (_, w) => cast({ seed: 2900 + w }));
    console.log(JSON.stringify({ weeks, personas: personas(), worlds: worlds() }));
    """)
    everyone = {(kind, p['id']) for kind, people in got['personas'].items() for p in people}
    assert {k for k, _ in everyone} == {'user', 'qa', 'designer', 'security'}
    for week in got['weeks']:
        others = [(s['persona'], s['character']) for s in week if s['persona'] != 'security']
        assert sorted(others) == sorted(p for p in everyone if p[0] != 'security')
        # their walks cost twice another's, so two go each week
        assert len({s['character'] for s in week if s['persona'] == 'security'}) == len(week) - len(others) == 2
        users = [s for s in week if s['persona'] == 'user']
        assert len({(s['world'], s['goal']) for s in users}) == len(users)
        # only a user comes for something; the rest wander
        assert all(s.get('goal') for s in users) and not any(s.get('goal') for s in week if s['persona'] != 'user')
    desks = got['worlds']
    goals = {(n, g) for n, w in desks.items() for g in w['goals']['goals']}
    walks = [s for week in got['weeks'] for s in week]
    # every goal is tried by every kind of user, not by the same few each time
    assert {(s['character'], s['world'], s['goal']) for s in walks if s['persona'] == 'user'} == {(p['id'], *g) for p in got['personas']['user'] for g in goals}
    for kind in ('qa', 'designer'):
        assert {(s['character'], s['world']) for s in walks if s['persona'] == kind} == {(p['id'], n) for p in got['personas'][kind] for n in desks}, kind
    # someone attacking a study is not who runs it
    attacks = [s for s in walks if s['persona'] == 'security']
    attackable = {n for n, w in desks.items() if w['user'] and w['user']['email'] not in w['drive']['writers']}
    assert {(s['character'], s['world']) for s in attacks} == {(p['id'], n) for p in got['personas']['security'] for n in attackable}
    for s in attacks:
        w = got['worlds'][s['world']]
        assert w['user'] and w['user']['email'] not in w['drive']['writers'], s


def test_a_cast_session_comes_with_its_brief_filled_in_and_the_command_that_starts_it(tmp_path):
    r = run_driver(os.path.join(HERE, 'cast.mjs'), '--seed', '3', '--users', '1', '--qa', '1', '--designers', '1', '--security', '2', '--worlds', 'annotator', '--out', str(tmp_path), check=False)
    assert r.returncode == 0, r.stderr
    briefs = sorted(p for p in tmp_path.glob('*/brief.md'))
    assert [b.parent.name.split('-')[0] for b in briefs] == ['designer', 'qa', 'security', 'security', 'user'], r.stdout
    for b in briefs:
        text = b.read_text(encoding='utf-8')
        assert '{{' not in text and 'undefined' not in text and f'{b.parent}/page look' in text, text
        assert f'--out {b.parent}' in r.stdout
    # a world nobody can attack from casts no security persona rather than its owner
    r = run_driver(os.path.join(HERE, 'cast.mjs'), '--seed', '3', '--worlds', 'owner', '--out', str(tmp_path / 'o'), check=False)
    assert r.returncode == 0 and not list((tmp_path / 'o').glob('security-*')), r.stdout


@pytest.mark.chromium_only
def test_what_someone_says_they_got_done_stands_beside_what_was_really_left(tmp_path):
    # long: a session boots its world and its page, as every case of this file does, which no smaller world shortens
    s = Session(tmp_path / 's', '--world', 'visitor', '--persona', 'user', '--goal', 'Make the page light.', '--steps', '1')
    try:
        code, said = s.page('act', numbered(s.first, 'Switch between dark and light'), '--expect', 'the page turns light')
        assert code == 0 and 'Action 1 of 1' in said, said
        s.page('saw', '--as-expected', 'yes', 'it did')
        # the walk is as long as it was said to be
        code, said = s.page('key', 'Escape', '--expect', 'nothing')
        assert code == 2 and 'end' in said, said
        # who came for something says whether they got it before they go
        code, said = s.page('end')
        assert code == 2 and '--done' in said, said
        code, said = s.page('end', '--done', 'yes', 'the page is light now')
        assert code == 0, said
    finally:
        s.page('end', '--done', 'unsure', 'the test ended')
    log = json.loads((tmp_path / 's' / 'session.json').read_text(encoding='utf-8'))
    assert log['done'] == {'said': 'yes', 'words': 'the page is light now'}
    # the choice of theme is in what the browser was left with, and nothing reached Drive
    assert any('theme' in line for line in log['left']['browser']), log['left']
    assert log['left']['drive'] == [], log['left']
    assert 'the page is light now' in (tmp_path / 's' / 'session.md').read_text(encoding='utf-8')


@pytest.mark.chromium_only
def test_what_reached_drive_in_a_session_is_told_and_kept(tmp_path):
    # long: a session boots its world and its page, as every case of this file does, which no smaller world shortens
    s = Session(tmp_path / 's', '--world', 'annotator', '--persona', 'security', '--steps', '1')
    try:
        code, said = s.page('drive', 'file', 'mine.json', '--text', '{"a": 1}')
        assert code == 0, said
        # what is done on Drive's own site is not one of the actions on the page
        code, said = s.page('drive', 'rename', re.search(r'file (\S+)', said).group(1), 'ours.json')
        assert code == 0, said
        log = s.log()
    finally:
        s.page('end')
    made = [f for f in log['left']['drive'] if f['name'] == 'ours.json']
    assert len(made) == 1 and made[0]['what'] == 'new' and not made[0].get('before'), log['left']
    assert (tmp_path / 's' / made[0]['after']).read_text(encoding='utf-8') == '{"a": 1}'


def test_the_goals_record_says_which_goals_fail_for_everyone(tmp_path):
    record = lambda *a: run_driver(os.path.join(HERE, 'goals.mjs'), '--file', str(tmp_path / 'g.json'), *a, check=False)
    assert record('2026-11-01', 'annotator-2', 'hurried', 'fooled').returncode == 0
    assert record('2026-11-08', 'annotator-2', 'careful', 'gave-up').returncode == 0
    assert record('2026-11-08', 'visitor-1', 'careful', 'done').returncode == 0
    said = record().stdout.strip().splitlines()
    # the goals reached least come first
    assert 'annotator-2' in said[0] and '0 of 2' in said[0] and 'hurried fooled' in said[0], said
    assert 'visitor-1' in said[1] and '1 of 1' in said[1], said
    for wrong in (['2026-11-08', 'annotator-9', 'careful', 'done'], ['2026-11-08', 'visitor-1', 'nobody', 'done'], ['2026-11-08', 'visitor-1', 'careful', 'fine'], ['today', 'visitor-1', 'careful', 'done']):
        assert record(*wrong).returncode == 2, wrong


def test_the_tally_says_what_share_of_a_weeks_findings_was_real(tmp_path):
    file = tmp_path / 'tally.json'
    tally = lambda *a: run_driver(os.path.join(HERE, 'tally.mjs'), '--file', str(file), *a, check=False)
    assert tally('2026-11-01', 'waiting=4', 'mistakes=6').returncode == 0
    said = tally()
    # none decided yet is unknown, not none real
    assert re.search(r'2026-11-01 .*\bnot known yet\b', said.stdout), said.stdout
    assert tally('2026-11-01', 'waiting-3', 'changed+1', 'accepted+2').returncode == 0
    said = tally()
    assert re.search(r'2026-11-01 .*\b1 of 9\b', said.stdout), said.stdout
    for bad in (['2026-11-01', 'wrong=1'], ['2026-11-01', 'waiting-5'], ['last week', 'waiting=1']):
        assert tally(*bad).returncode == 2, bad
    assert json.loads(file.read_text(encoding='utf-8')) == {'2026-11-01': {'changed': 1, 'accepted': 2, 'mistakes': 6, 'unconfirmed': 0, 'waiting': 1}}


@pytest.mark.chromium_only
def test_a_persona_goes_on_in_the_tab_the_page_opened(tmp_path):
    # long: a session boots its world and its page, as every case of this file does, which no smaller world shortens
    s = Session(tmp_path / 's', '--world', 'owner-setup', '--persona', 'user')
    try:
        code, said = s.page('tab', '--expect', 'nothing, no tab has opened')
        assert code == 2, said
        code, said = s.page('act', re.search(r'^\s+(\d+)\. .*Open on the study page', s.first, re.M).group(1), '--expect', 'the study page')
        assert code == 0 and '`tab ' in said, said
        s.page('saw', '--as-expected', 'yes', 'a new tab opened')
        code, said = s.page('tab', '--expect', 'the study page')
        assert code == 0 and 'Open from Google Drive' in said, said
    finally:
        s.page('end')


@pytest.mark.chromium_only
def test_a_study_opened_by_its_second_manager_is_as_the_first_left_it(tmp_path):
    # long: a session boots its world and its page, as every case of this file does, which no smaller world shortens
    s = Session(tmp_path / 's', '--world', 'co-manager', '--persona', 'user')
    try:
        code, said = s.page('look')
        assert code == 0 and re.search(r'words with help "\d+ images"', said), said
        assert 'Saving over someone else' not in s.first + said, said
        # the study walked is on the list its switcher opens, as every published one is
        code, said = s.page('act', re.search(r'^\s+(\d+)\. .*"TestStudy', said, re.M).group(1), '--expect', 'the list of studies')
        assert code == 0 and re.search(r'^\s+\d+\. (row|link|button|choice) "TestStudy', said, re.M), said
    finally:
        s.page('end')


@pytest.mark.chromium_only
def test_a_walker_reads_pictures_of_the_pages_own_size_and_zooms_on_the_sharp_one(tmp_path):
    from PIL import Image
    s = Session(tmp_path / 's', '--world', 'visitor', '--persona', 'user')
    try:
        shot = re.search(r'^Screenshot: (.*)$', s.first, re.M).group(1)
        marked = re.search(r'(/\S+-numbered\.png)', s.first).group(1)
        plain = Image.open(shot)
        # a model pays by the pixel: one a CSS pixel for each look, two kept beside it for who judges the finding
        assert plain.size == Image.open(marked).size == (1400, 900)
        assert Image.open(shot.replace('.png', '-sharp.png')).size == (2800, 1800)
        version = numbered(s.first, 'button "v')
        code, said = s.page('zoom', version)
        assert code == 0, said
        near = Image.open(re.search(r'(/\S+\.png)', said).group(1))
        # the control is drawn at the sharp one's size, with what is round it, and never the whole screen again
        assert near.width >= 400 and near.width * near.height <= 1400 * 900 / 2, near.size
        code, said = s.page('zoom', '999')
        assert code == 2 and 'Refused' in said, said
        log = s.log()
    finally:
        s.page('end')
    assert log['steps'] == [], 'a closer look is no action'


@pytest.mark.chromium_only
def test_a_tester_says_how_many_findings_it_reports_before_its_walk_ends(tmp_path):
    s = Session(tmp_path / 's', '--world', 'visitor', '--persona', 'qa')
    try:
        for said_so in ([], ['--findings', 'some'], ['--findings', '-1']):
            code, said = s.page('end', *said_so)
            assert code == 2 and '--findings' in said, said
        code, said = s.page('end', '--findings', '2')
        assert code == 0, said
    finally:
        s.page('end', '--findings', '0')
    assert json.loads((tmp_path / 's' / 'session.json').read_text(encoding='utf-8'))['reported'] == 2


def test_a_run_is_not_to_be_filed_until_every_walk_is_accounted_for(tmp_path):
    cast = tmp_path / 'cast'
    walks = {'user-careful-tagged': 'user', 'qa-forms-owner': 'qa', 'qa-idle-owner': 'qa', 'security-links-tagged': 'security', 'designer-access-tiles': 'designer'}

    def write(name, said):
        (cast / name).mkdir(parents=True, exist_ok=True)
        (cast / name / 'session.json').write_text(json.dumps(said), encoding='utf-8')
        (cast / name / 'seen').mkdir(exist_ok=True)
        (cast / name / 'seen' / 'look-001.png').write_bytes(b'png')

    def judged(text):
        (cast / 'judged').mkdir(exist_ok=True)
        (cast / 'judged' / '1.md').write_text(text, encoding='utf-8')

    def account():
        r = run_driver(os.path.join(HERE, 'account.mjs'), str(cast), check=False)
        return r.returncode, r.stdout + r.stderr

    cast.mkdir()
    (cast / 'cast.json').write_text(json.dumps([{'walk': n, 'persona': p} for n, p in walks.items()]), encoding='utf-8')
    code, said = account()
    assert code == 1 and all(f'{n}: ' in said for n in walks), said
    write('user-careful-tagged', {'persona': 'user', 'steps': []})
    write('qa-forms-owner', {'persona': 'qa', 'reported': 2, 'steps': []})
    write('qa-idle-owner', {'persona': 'qa', 'reported': 0, 'steps': []})
    write('designer-access-tiles', {'persona': 'designer', 'steps': []})
    whole = """## qa-forms-owner finding 1: bug
Pictures opened: {cast}/qa-forms-owner/seen/look-001.png
## qa-forms-owner finding 2: known #1840 item 10
## user-careful-tagged goal: gave-up
Pictures opened: {cast}/user-careful-tagged/seen/look-001.png
## designer-access-tiles not walked: the page closed under it
## security-links-tagged not walked: its walker declined
""".format(cast=cast)
    judged(whole)
    code, said = account()
    assert code == 0, said
    # who did not walk is told, for the issue to say
    assert '5 walks: 3 walked, 2 not' in said and 'its walker declined' in said, said
    # each way a walk is lost: its goal unjudged, a finding unjudged, a verdict with no picture opened or one that is not the walk's
    picture = f'{cast}/user-careful-tagged/seen/look-001.png'
    for broken, names in (
        (whole.replace('## user-careful-tagged goal: gave-up', '## something else'), 'its goal'),
        (whole.replace('qa-forms-owner finding 2', 'qa-forms-owner finding 3'), 'finding 2'),
        (whole.replace(f'Pictures opened: {cast}/qa-forms-owner/seen/look-001.png\n', ''), 'finding 1'),
        (whole.replace(picture, picture.replace('001', '099')), 'its goal'),
        (whole.replace('goal: gave-up', 'goal: fine'), 'its goal'),
        (whole.replace('not walked: its walker declined', 'not walked:'), 'security-links-tagged'),
    ):
        judged(broken)
        code, said = account()
        assert code == 1 and names in said, (names, said)
    # who gave no count of what they report cannot be held to one
    judged(whole.replace('## designer-access-tiles not walked: the page closed under it\n', ''))
    code, said = account()
    assert code == 1 and 'designer-access-tiles' in said, said


def test_what_the_page_is_meant_to_do_is_found_by_the_words_on_the_screen():
    script = os.path.join(HERE, 'meant.mjs')

    def meant(*args):
        r = run_driver(script, *args, check=False)
        return r.returncode, r.stdout + r.stderr

    code, everything = meant()
    ids = re.findall(r'^(req/\S+)  ', everything, re.M)
    with open(os.path.join(HERE, '..', '..', 'dev', 'requirements', 'requirements.md'), encoding='utf-8') as f:
        written = re.findall(r'^- `(req/[^`]+)`', f.read(), re.M)
    assert code == 0 and ids == written and len(ids) > 100
    # by words, whatever their case, wherever in a requirement they stand; each named with its first sentence
    code, said = meant('damaged', 'LASSO')
    found = re.findall(r'^(req/\S+)  ', said, re.M)
    assert code == 0 and 0 < len(found) < len(ids) / 4, said
    # an id gives its paragraph whole, details too, and not the next one's
    code, said = meant('req/shell/study/members')
    assert code == 0 and "A study's root is members-only on Drive" in said and 'req/shell/study/directory` The site deploys' not in said, said
    assert meant('req/' + 'none-such')[0] == 1 and meant('zqxjk')[0] == 1


@pytest.mark.chromium_only
def test_a_study_whose_members_do_not_name_you_is_closed_to_you_on_drive(tmp_path):
    s = Session(tmp_path / 's', '--world', 'stranger', '--persona', 'security')
    try:
        with open(os.path.join(HERE, '..', '..', 'studies', 'nor', 'study.json'), encoding='utf-8') as f:
            root = re.search(r'/folders/([\w-]+)', json.load(f)['root']).group(1)
        code, said = s.page('drive', 'read', root)
        assert code == 2 and 'Drive refuses' in said and 'there is nothing' in said, said
        # the site's own pages, by the addresses the brief gives
        with open(os.path.join(BRIEFS, 'security-brief.md'), encoding='utf-8') as f:
            addresses = re.findall(r'`(/web/[^`\s]*)`', f.read())
        assert len(addresses) >= 3
        for at in addresses:
            code, said = s.page('visit', at, '--expect', 'it opens')
            assert code == 0 and 'did not take it' not in said and 'Not found' not in said, (at, said)
            s.page('saw', '--as-expected', 'yes', 'it did')
    finally:
        s.page('end', '--findings', '0')


def test_a_checkout_that_has_not_built_the_site_is_built_before_its_walk(tmp_path):
    script = """
    import sys
    sys.path.insert(0, sys.argv[1])
    import prepare
    made = []
    prepare.built(sys.argv[2], lambda: made.append(1))
    print(len(made))
    """
    import textwrap

    def builds():
        r = subprocess.run(['python3', '-c', textwrap.dedent(script), HERE, str(tmp_path)], capture_output=True, text=True)
        assert r.returncode == 0, r.stderr
        return int(r.stdout)

    for name in ('version_history.json', 'studies.json', 'literature.json'):
        assert builds() == 1, name
        (tmp_path / name).write_text('[]', encoding='utf-8')
    assert builds() == 0

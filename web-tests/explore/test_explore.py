"""The explorer's own rules, a case each, with no walk taken: what a step may change, what is found wrong and what is not,
who is cast, and the records kept of it. What takes a walk is test_explore_saga.py's.

How it works: the explorer's modules and commands run as Node scripts in a process (an inline script run through
run_driver(None, node_args=...)); a case hands them made-up steps, worlds or folders, or builds a scratch git repo.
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


def test_a_button_whose_answer_a_look_can_miss_is_not_called_dead():
    # another tip in the same dialog changes no control of it, only the words read (missingbulb/RaunTruth#1815); a press
    # repeated with nothing changed between answers as it did
    script = """
    import { ORACLES } from './oracles.mjs';
    const st = (seen) => ({ vars: {}, focus: { key: '#next' }, seen, controls: [] });
    const step = (after, more = {}) => ({ action: { kind: 'click', key: '#next' }, family: {}, control: { tag: 'button' }, before: st('one'), after: st(after), heard: [], reads: 0,
      change: { categories: [], controls: { added: [], removed: [], changed: [] }, status: null, notice: undefined }, previous: { action: { key: '#other' } }, ...more });
    console.log(JSON.stringify([step('one'), step('two'), step('one', { repeated: true })].map((s) => ORACLES.answers(s).length)));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == [1, 0, 0]


def test_what_an_element_waits_on_that_no_rule_says_is_read_off_the_page():
    # Python unloaded holds no memory, so the status bar shows none (missingbulb/RaunTruth#1820)
    script = """
    import { waitsOn } from './oracles.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8'));
    const facts = ['tagged', 'gesture', 'memoryUnread', 'damaged', 'tiled', 'lockable'], said = (v) => Object.fromEntries(facts.map((f) => [f, v])), all = said(true), none = said(false);
    console.log(JSON.stringify([['#file-tags', 'on'], ['#image-hint', 'on'], ['#sb-memory', 'gone'], ['#esc-key', 'on'], ['#areas-damaged-clear', 'on'], ['#gt-areas-row', 'on'], ['#minimap', 'on'], ['#area-key', 'on'], ['#gt-lock', 'on'], ['#gt-lock-help', 'on']].map(([select, seen]) =>
      [waitsOn(effects, select, seen, all), waitsOn(effects, select, seen, none), waitsOn(effects, select, seen === 'on' ? 'gone' : 'on', all)])));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == [[True, False, False]] * 10


def test_an_area_drawn_may_be_saved_and_nothing_else_a_drag_writes():
    # an area marked is a file beside the image (missingbulb/RaunTruth#1873)
    script = """
    import { ORACLES } from './oracles.mjs';
    import { family } from './actions.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8')), action = { kind: 'drag', key: '#base' };
    console.log(JSON.stringify([['a_areas.json'], ['a_areas.json', 'a_model.json'], ['a_model.json']].map((names) =>
      ORACLES.driveWrites({ action, family: family(effects, action, null), writes: names.map((n) => ['create', n]) }).map((f) => f.class))));
    """
    assert node(script) == [[], ['bug'], ['bug']]


def test_enter_on_a_button_is_a_press_of_it():
    # Enter with the keyboard on Update wrote the previews Update writes, and was called a write nobody asked for
    # (missingbulb/RaunTruth#1863); on a field, or off any control, it is only a key
    script = """
    import { familyNow } from './actions.mjs';
    import fs from 'node:fs';
    const effects = JSON.parse(fs.readFileSync('./effects.json', 'utf8')), at = '#images-rows > button';
    const now = (control) => ({ focus: { key: at }, controls: [{ key: at, tag: 'button', role: '', text: 'Update previews', ids: ['images-rows'], disabled: false, ...control }] });
    const writes = (press, control) => familyNow(effects, { kind: 'key', press }, now(control)).writes;
    console.log(JSON.stringify([writes('Enter'), writes(' '), writes('z'), writes('Enter', { tag: 'input' }), writes('Enter', { disabled: true }), writes('Enter', { key: '#other' })]));
    """
    assert node(script) == ['any', 'any', 0, 0, 0, 0]


def test_a_line_drawn_by_hand_always_encloses_something():
    # a drag along a ruler enclosed no area, which no person's hand does (missingbulb/RaunTruth#1863)
    script = """
    import { handsWay } from './actions.mjs';
    const area = (ps) => Math.abs(ps.reduce((s, [x, y], i) => { const [a, b] = ps[(i + 1) % ps.length]; return s + x * b - a * y; }, 0)) / 2;
    const straight = [[10, 10], [210, 10]], back = [[10, 10], [210, 10], [10, 10]], way = handsWay(straight);
    console.log(JSON.stringify([area([straight[0], ...way]) > 500, area([back[0], ...handsWay(back)]) > 500, way.at(-1), handsWay(back)[7]]));
    """
    assert node(script) == [True, True, [210, 10], [210, 10]]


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
    const made = step(['#show-gt-added', '#eh-list']), resumed = { ...made, previous: { ...made.previous, action: { kind: 'click', key: '#annotate-local' } } };
    console.log(JSON.stringify([ORACLES.reverts(step(['#show-gt-added'])).length, ORACLES.reverts(made).length, ORACLES.reverts(resumed).length]));
    """
    r = run_driver(None, node_args=['--input-type=module', '-e', script], cwd=HERE, check=False)
    assert r.returncode == 0, r.stderr
    view_toggle, history_made, resumed = json.loads(r.stdout)
    assert view_toggle == 0 and history_made == 1
    # Resume brings a history back whole and adds nothing to it: Undo takes back its last edit (missingbulb/RaunTruth#1840)
    assert resumed == 0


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


def test_what_a_look_reads_of_a_wrapped_link_and_a_dialog_over_a_dialog():
    r = run_driver(os.path.join(HERE, 'page_look_cases.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr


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


def test_a_change_no_rule_declares_is_only_unfamiliar_and_a_broken_promise_a_bug():
    found = node("""
    import { ORACLES } from './oracles.mjs';
    const s = { action: { kind: 'click', key: '#a' }, family: { family: 'f', must: ['dialog'], may: [] }, change: { categories: ['url'] }, settled: 'busy',
      after: { study: 'teststudy' }, shell: { vars: {}, wrong: [{ name: 'x', select: '#x', path: [], approval: 'agent', expect: 'on', seen: 'gone' }] } };
    console.log(JSON.stringify(Object.fromEntries(['unexpectedChange', 'mustChange', 'settles', 'shellStates'].map((k) => [k, ORACLES[k](s)[0].class]))));
    """)
    assert found == {'unexpectedChange': 'unfamiliar', 'mustChange': 'bug', 'settles': 'unfamiliar', 'shellStates': 'unfamiliar'}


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
        assert ('your hand slips' in text) == b.parent.name.startswith('user-')
    assert r.stdout.count('--slips ') == 1
    # a world nobody can attack from casts no security persona rather than its owner
    r = run_driver(os.path.join(HERE, 'cast.mjs'), '--seed', '3', '--worlds', 'owner', '--out', str(tmp_path / 'o'), check=False)
    assert r.returncode == 0 and not list((tmp_path / 'o').glob('security-*')), r.stdout


def test_a_users_hand_slips_now_and_then_onto_what_could_be_taken_for_what_they_meant():
    got = node("""
    import { cast } from './cast.mjs';
    import { mistakable, slips } from './slips.mjs';
    const at = (key, text, x, y, kind = 'button', state = []) => ({ key, text, name: '', x, y, w: 80, h: 24, kind, state });
    const meant = at('#save', 'Save settings', 0, 0);
    const shown = [meant, at('#beside', 'Cancel', 90, 0), at('#far', 'Delete', 600, 400), at('#alike', 'Clear settings', 600, 0), at('#box', 'Help', 0, 30, 'checkbox'),
      at('#edge', 'Edge', 140, 0, 'link'), at('#past', 'Past', 141, 0), at('#on', 'On', 0, 30, 'button', ['selected'])];
    const walk = (seed, could) => { const s = slips(seed); return Array.from({ length: 200 }, () => s.instead(could)); };
    const alone = slips(1);
    console.log(JSON.stringify({ could: mistakable(meant, shown).map((d) => d.key), walks: Array.from({ length: 30 }, (_, k) => walk(k, ['a', 'b'])), again: walk(3, ['a', 'b']),
      none: Array.from({ length: 9 }, () => alone.instead([])), then: alone.instead(['a']), cast: cast({ seed: 7 }) }));
    """)
    assert got['could'] == ['#beside', '#edge', '#alike']
    for walk in got['walks']:
        at = [k for k, s in enumerate(walk) if s]
        assert 2 <= at[0] <= 6 and {b - a for a, b in zip(at, at[1:])} <= set(range(6, 12)), at
        assert set(filter(None, walk)) == {'a', 'b'}
    assert got['again'] == got['walks'][3] and len({tuple(w) for w in got['walks']}) > 20
    # a press nothing could be taken for goes right, and the slip waits for the next
    assert got['none'] == [None] * 9 and got['then'] == 'a'
    slipping = {s['persona'] for s in got['cast'] if 'slips' in s}
    assert slipping == {'user'} and all('slips' in s for s in got['cast'] if s['persona'] == 'user')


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

"""req/checks/live-site: the live check draws any of a study's images at random, and a second attempt opens the image the
first one did, so a broken image is never cleared by drawing another; the studies are checked in an order drawn each run,
so no one of them is always the last; and no key or token is in what is logged."""
import json
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))


def ran(module, expression, *args):
    js = ('import * as m from %s; const args = JSON.parse(process.argv[1]);'
          'process.stdout.write(JSON.stringify(%s));') % (json.dumps(os.path.join(HERE, module)), expression)
    out = subprocess.run(['node', '--input-type=module', '-e', js, json.dumps(args)], check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def drawn(ids, was=None, chances=(0,)):
    return ran('drawn.mjs', 'args[2].map((c) => m.drawnImage(args[0], args[1], () => c))', ids, was, list(chances))


def test_every_image_can_be_drawn():
    assert drawn(['a', 'b', 'c'], chances=(0, 0.34, 0.999999)) == ['a', 'b', 'c']


def test_a_second_attempt_opens_the_same_image():
    assert drawn(['a', 'b', 'c'], was='b', chances=(0, 0.999999)) == ['b', 'b']


def test_every_study_comes_last_in_some_order_and_none_is_lost():
    orders = ran('drawn.mjs', 'args[1].map((c) => m.shuffled(args[0], () => c))', ['a', 'b', 'c'], [0, 0.34, 0.999999])
    assert {o[-1] for o in orders} == {'a', 'b', 'c'}
    assert all(sorted(o) == ['a', 'b', 'c'] for o in orders)


def test_the_log_holds_no_key_or_token():
    said = ran('page_log.mjs', 'm.keyless(args[0])', 'GET https://acme.example/f?fields=id&key=AIzaSecret&q=x then Bearer ya29.secret, {"access_token": "ya29.other"}')
    assert 'fields=id' in said and 'q=x' in said
    assert 'AIza' not in said and 'ya29' not in said

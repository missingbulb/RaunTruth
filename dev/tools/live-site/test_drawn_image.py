"""req/checks/live-site: the live check draws any of a study's images at random, and a second attempt opens the image the
first one did, so a broken image is never cleared by drawing another."""
import json
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))


def drawn(ids, was=None, chances=(0,)):
    js = ('import { drawnImage } from %s; const [ids, was, chances] = JSON.parse(process.argv[1]);'
          'process.stdout.write(JSON.stringify(chances.map((c) => drawnImage(ids, was, () => c))));') % json.dumps(os.path.join(HERE, 'drawn_image.mjs'))
    out = subprocess.run(['node', '--input-type=module', '-e', js, json.dumps([ids, was, list(chances)])], check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def test_every_image_can_be_drawn():
    assert drawn(['a', 'b', 'c'], chances=(0, 0.34, 0.999999)) == ['a', 'b', 'c']


def test_a_second_attempt_opens_the_same_image():
    assert drawn(['a', 'b', 'c'], was='b', chances=(0, 0.999999)) == ['b', 'b']

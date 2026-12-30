"""The documents a study's frame is made of (web/sandbox/), filled as the page fills them, run under Node
(test_boot_document.mjs): the policy comes first and allows no network, and the frame no more than scripts."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_policy_of_a_studys_frame():
    r = run_driver(os.path.join(HERE, 'test_boot_document.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr

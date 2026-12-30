"""The messages between the shell and a study's frame (web/sandbox/protocol.js), run under Node (test_protocol.mjs):
what is not whole and of its kind's form is dropped and counted, and an ask always ends."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_messages_from_a_study():
    r = run_driver(os.path.join(HERE, 'test_protocol.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr

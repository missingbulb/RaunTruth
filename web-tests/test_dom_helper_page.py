"""The page's one element helper and one esc (web/base/dom.js, web/base/text.js), which shell.el and shell.esc lend a
study (req/shell/study/parts): what el makes of its props and kids, and what esc makes safe, in headless Chromium
(dom_helper_driver.mjs)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))


def test_el_makes_the_element_its_props_and_kids_say_and_esc_makes_markup_safe():
    run_driver(os.path.join(HERE, 'dom_helper_driver.mjs'), timeout=60)

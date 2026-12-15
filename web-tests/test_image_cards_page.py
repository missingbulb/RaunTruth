"""req/shell/image-cards: the image cards Open Image and Study Setup share (web/shell/image_cards.js): a card's parts and a host's
slots, the same node kept from one listing to the next, the filter in place, the model's icon and the Wanted strip, heads
that fold or stand, and the list one tab stop, in headless Chromium (image_cards_driver.mjs)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_image_cards_draw_keep_filter_and_mark_each_image():
    run_driver(os.path.join(HERE, 'image_cards_driver.mjs'))

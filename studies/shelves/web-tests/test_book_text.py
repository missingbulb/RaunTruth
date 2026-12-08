"""req/shelves/books/text: how a book's text is laid over it on the photo and the backing it is drawn on (web/model-view-layer/book_text.js), run under Node."""
import os

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


def test_book_text():
    r = run_driver(os.path.join(HERE, 'test_book_text.mjs'), timeout=60, check=False)
    assert r.returncode == 0, r.stdout + r.stderr

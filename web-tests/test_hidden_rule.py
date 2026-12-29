"""An element carrying hidden draws nothing, on either page, whatever a stylesheet says of its kind, by the cascade: the reset
layer, the first of the pages' layers, holds hidden to display none as important, and an important declaration of an earlier
layer wins over every later layer's and over any outside a layer. What could still win is an important display set on the
element itself, which neither page writes, or a stylesheet declaring a layer before the order is set. The sweep that reads
every view at rest (test_style_sweep_page.py) is a recording for style_diff.py, run with STYLE_SNAPSHOT set.

How it works: it walks the page's and every study's web folder for stylesheets and reads their text for a rule that
could show a hidden element.
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
WEB = os.path.join(REPO, 'web')
PAGES = ('index.html', 'setup.html')
RULE = '[hidden]:not([data-fold-going]) { display: none !important; }'
IMPORTANT_DISPLAY = re.compile(r'style="[^"]*display\s*:[^"]*!important'
                               r'|setProperty\(\s*["\']display["\'][^)]*important'
                               r'|cssText[^;\n]*display\s*:[^;\n]*!important')


def read(*path):
    with open(os.path.join(*path), encoding='utf-8') as f:
        return f.read()


def first_layer(tokens):
    """The first layer the order statement opening tokens.css names, or None."""
    m = re.match(r'\s*@layer\s+([\w-]+)\s*[,;]', tokens)
    return m and m.group(1)


def held_in_reset(base):
    """Whether the rule stands inside the stylesheet's @layer reset block."""
    m = re.search(r'@layer\s+reset\s*\{(.*?)\n\}', base, re.S)
    return bool(m) and RULE in m.group(1)


def first_sheet(html):
    """The first stylesheet a page links, and whether a <style> comes before it."""
    link = re.search(r'<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"', html)
    style = html.find('<style')
    return (link and link.group(1)), (style != -1 and (not link or style < link.start()))


def page_code():
    """The pages' own markup and script, the marketing site's left out."""
    studies = os.path.join(REPO, 'studies')
    roots = [os.path.join(REPO, 'web')] + [os.path.join(studies, s, 'web') for s in sorted(os.listdir(studies))]
    files = []
    for root in roots:
        for d, dirs, names in os.walk(root):
            dirs[:] = [x for x in dirs if x != 'node_modules' and os.path.join(d, x) != os.path.join(REPO, 'web', 'www')]
            files += [os.path.relpath(os.path.join(d, n), REPO) for n in names if n.endswith(('.html', '.js', '.mjs'))]
    return files


def test_the_reset_layer_comes_first_and_holds_hidden_to_display_none():
    assert first_layer(read(WEB, 'base', 'tokens.css')) == 'reset'
    assert held_in_reset(read(WEB, 'base', 'base.css')), f'base.css\'s @layer reset holds no {RULE}'


def test_each_page_sets_the_layer_order_before_any_other_style():
    for page in PAGES:
        sheet, style_first = first_sheet(read(WEB, page))
        assert sheet == 'base/tokens.css' and not style_first, (page, sheet, style_first)


def test_no_page_sets_an_important_display_on_an_element():
    files = page_code()
    assert len(files) >= 200, len(files)
    found = [f'{f}: {m.group(0)}' for f in files for m in IMPORTANT_DISPLAY.finditer(read(REPO, f))]
    assert not found, found


def test_the_checks_see_what_would_break_the_rule():
    assert first_layer('@layer tokens, reset;') == 'tokens'
    assert not held_in_reset('@layer reset {\n* { margin: 0; }\n}\n@layer base {\n' + RULE + '\n}')
    assert held_in_reset('@layer reset {\n' + RULE + '\n}')
    assert first_sheet('<style>p{}</style><link rel="stylesheet" href="base/tokens.css">') == ('base/tokens.css', True)
    assert first_sheet('<link rel="stylesheet" href="shell/shell.css"><link rel="stylesheet" href="base/tokens.css">')[0] == 'shell/shell.css'
    assert IMPORTANT_DISPLAY.search('el.style.setProperty("display", "flex", "important")')
    assert IMPORTANT_DISPLAY.search('<div style="display: flex !important">')
    assert not IMPORTANT_DISPLAY.search('el.style.display = "flex"')

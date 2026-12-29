"""req/shell/site/preload: each page of the app the build publishes asks, in its head, for its module script and every
JavaScript module that imports, at once. The list the build writes is held to the import graph TypeScript's parser finds
(module_graph.mjs), so an import the build's reading misses fails here.

Run: python3 -m pytest web-tests/test_module_preloads.py

How it works: the build assembles the site into a scratch folder, and each of the app's pages, globbed there, has
its preloads compared with the import graph module_graph.mjs finds.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'build'))
import build
from drivers import run_driver

SCRIPT = re.compile(r'<script type="module" src="([^"]+)"></script>')
# the list the page's head preloads, where no service worker serves the visit
PRELOAD = re.compile(r'if \(!navigator\.serviceWorker\?\.controller\) for \(const href of (\[[^\]]*\])\) document\.head\.append\(Object\.assign\(document\.createElement\("link"\), \{ rel: "modulepreload", href \}\)\);')


def graphs(entries):
    r = run_driver(os.path.join(HERE, 'module_graph.mjs'), *entries, cwd=ROOT, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_each_app_page_preloads_its_whole_module_graph(tmp_path):
    build.assemble(ROOT, str(tmp_path), {})
    app = tmp_path / build.APP
    pages = {p.name: p.read_text() for p in app.glob('*.html')}
    entries = {name: 'web/' + SCRIPT.search(text).group(1) for name, text in pages.items()}
    assert {'index.html', 'setup.html'} <= set(entries) and len(entries) > 2, sorted(entries)
    graph = graphs(sorted(set(entries.values())))
    shell = graph['web/study/shell.js']
    assert len(shell) == len(set(shell)) > 50 and any(m.endswith('.json') for m in shell), 'the parser reads the shell\'s imports, a JSON module among them'
    for name, text in pages.items():
        lists = PRELOAD.findall(text)
        assert len(lists) == 1, f'{name} carries {len(lists)} preload lists'
        hrefs = json.loads(lists[0])
        want = [os.path.relpath(m, 'web').replace(os.sep, '/') for m in graph[entries[name]] if m.endswith('.js')]
        assert len(hrefs) == len(set(hrefs)), f'{name} preloads a module twice'
        assert set(hrefs) == set(want), f'{name}: preloads none of {sorted(set(want) - set(hrefs))}, and needlessly {sorted(set(hrefs) - set(want))}'
        assert PRELOAD.search(text).start() < text.index('</head>'), name


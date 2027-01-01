"""The study-code-in-the-page check, run by the engine on a violating tree, a clean one and the page as it is
(req/shell/study/sandbox): no file under web/ but the sandbox's own inside imports, links or trusts a study's files.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests

How it works: the page's own files are copied into the scratch repo the check is run on, so that what the check says of
them is read here and not only where the whole check set runs.
"""
import os

from test_async_wait_predicate import ROOT, findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'study-code-in-the-page')


def test_an_import_a_link_a_script_and_trusted_markup_of_a_study_are_found(tmp_path):
    assert findings(tmp_path, {
        'web/study/a.js': ('const page = import(url(m.page));\n'
                           'const own = await import(`../studies/${id}/web/x.js`);\n'
                           'const actions = await import(new URL(`../studies/${id}/${rel}`, location.href).href);\n'
                           'import { a } from "../../studies/x/web/x.js";\n'
                           'export { b } from "../../studies/x/web/x.js";\n'
                           'new Worker(url(m.worker));\n'),
        'web/shell/b.js': ('const l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + style;\n'
                           'Object.assign(l, { rel: "stylesheet", href });\n'
                           'document.head.append(document.createElement("script"));\n'
                           'setHTML(box, trusted(await r.text()));\n'),
        'web/setup.html': ('<link rel="stylesheet" href="studies/x/web/x.css">\n'
                           '<script type="module">import(at);</script>\n'),
        'web/sandbox/realm.js': 'const study = await import(address);\n',
        'web/study/c.css': '@import "../../studies/x/web/x.css";\n',
    }) == ['web/sandbox/realm.js:1', 'web/setup.html:1', 'web/setup.html:2', 'web/shell/b.js:1', 'web/shell/b.js:2', 'web/shell/b.js:3',
           'web/shell/b.js:4', 'web/study/a.js:1', 'web/study/a.js:2', 'web/study/a.js:3', 'web/study/a.js:4', 'web/study/a.js:5',
           'web/study/a.js:6', 'web/study/c.css:1']


def test_what_runs_inside_a_type_a_pinned_library_and_a_study_s_data_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/sandbox/inside/link.js': 'const mine = await import(at(study));\nsetHTML(box, trusted(markup));\n',
        'web/index.html': '    const { bringIn } = await import(address(e.data.link));\n<link rel="stylesheet" href="study/study.css">\n',
        'web/study/a.js': ('import { el } from "../base/dom.js";\n'
                           '/** @import { A } from "./contract.js" */\n'
                           ' * @param {import("./contract.js").A} a\n'
                           'heif ||= import(tryAgain(LIBHEIF, failed));\n'
                           '// never import(url(m.page)) here\n'
                           'const m = await fetch(`../studies/${id}/study.json`);\n'
                           'remote.image(id, { trusted: true });\n'),
        'web/vendor/lib.js': 'import(x);\n',
    }) == []


def test_the_page_as_it_is_runs_no_study_code(tmp_path):
    files = {}
    for at, _, names in os.walk(os.path.join(ROOT, 'web')):
        rel = os.path.relpath(at, ROOT)
        if not rel.startswith(os.path.join('web', 'vendor')):
            files.update({os.path.join(rel, n): open(os.path.join(at, n), encoding='utf8').read() for n in names if n.endswith(('.js', '.html', '.css'))})
    assert len(files) > 200, f'read only {len(files)} of the page\'s files'
    assert findings(tmp_path, files) == []

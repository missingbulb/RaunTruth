"""The raw-html-sink check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'raw-html-sink')


def test_each_string_sink_is_found_in_the_shell_setup_a_study_and_a_page(tmp_path):
    assert findings(tmp_path, {
        'web/shell/a.js': ('box.innerHTML = `<b>${name}</b>`;\n'
                           'row.outerHTML += s;\n'
                           'Object.assign(e, { innerHTML: s });\n'
                           'e["innerHTML"] = s;\n'),
        'web/study-management/b.js': ('box.insertAdjacentHTML("beforeend", s);\n'
                                      'range.createContextualFragment(s);\n'
                                      'new DOMParser().parseFromString(s, "text/html");\n'),
        'studies/x/web/summary-box/c.js': ('document.write(s);\n'
                                           'box.setHTMLUnsafe(s);\n'
                                           'frame.srcdoc = s;\n'
                                           'shell.setHTML(box, shell.html(parts, v));\n'),
        'web/index.html': '<script>document.body.innerHTML = s;</script>\n',
    }) == ['studies/x/web/summary-box/c.js:1', 'studies/x/web/summary-box/c.js:2', 'studies/x/web/summary-box/c.js:3',
           'studies/x/web/summary-box/c.js:4', 'web/index.html:1', 'web/shell/a.js:1', 'web/shell/a.js:2', 'web/shell/a.js:3',
           'web/shell/a.js:4', 'web/study-management/b.js:1', 'web/study-management/b.js:2', 'web/study-management/b.js:3']


def test_the_sinks_home_a_read_a_comparison_a_tagged_template_a_comment_vendor_and_tests_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/base/dom.js': 'export function setHTML(e, m) { e.innerHTML = markupText(m); }\n',
        'studies/x/web/summary-box/view.js': ('const was = box.innerHTML;\n'
                                              'return n.outerHTML;\n'
                                              'if (a.innerHTML === b.innerHTML) f();\n'
                                              'shell.setHTML(box, shell.html`<b>${v}</b>`);\n'
                                              '// box.innerHTML = s would skip the escaping\n'
                                              ' * new DOMParser() is the shell\'s\n'),
        'web/vendor/lib.js': 'e.innerHTML = s;\n',
        'web-tests/a_driver.mjs': 'document.body.innerHTML = s;\n',
    }) == []


def test_a_frame_written_in_the_html_is_not_but_one_a_script_writes_is_in_html_too(tmp_path):
    assert findings(tmp_path, {
        'web/index.html': ('<template><iframe sandbox="allow-scripts" srcdoc="<!doctype html>\n'
                           "<iframe sandbox='allow-scripts' srcdoc=&quot;<p>&quot;></iframe>\"></iframe></template>\n"
                           '<script>frame.srcdoc = s;\n'
                           'frame.setAttribute("srcdoc", s);\n'
                           'Object.assign(frame, { srcdoc: s });</script>\n'),
        'web/shell/a.js': 'box.append(`<iframe srcdoc="${s}">`);\n',
    }) == ['web/index.html:3', 'web/index.html:4', 'web/index.html:5', 'web/shell/a.js:1']

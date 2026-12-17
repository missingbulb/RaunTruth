"""The display-set-in-script check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'display-set-in-script')


def test_a_display_or_pointer_events_set_from_script_is_found_in_the_shell_a_study_and_a_page(tmp_path):
    assert findings(tmp_path, {
        'web/study/image/viewer2d.js': ('    for (const g of groups) g.style.display = on ? "" : "none";\n'
                                        '    g.dataset.box = "1"; g.style.pointerEvents = "none";\n'),
        'web/base/fold_motion.js': '    if (going) { f.style.display=shown.get(f) || "block"; held.add(f); }\n',
        'studies/x/web/model-view-layer/widths_look.js': "  g.style.pointerEvents = 'none';\n",
        'web/index.html': '<script>document.body.style.display = "block";</script>\n',
    }) == ['studies/x/web/model-view-layer/widths_look.js:1', 'web/base/fold_motion.js:1', 'web/index.html:1',
           'web/study/image/viewer2d.js:1', 'web/study/image/viewer2d.js:2']


def test_a_read_a_comparison_another_property_a_comment_a_test_and_vendored_code_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/study/image/viewer2d.js': ('    if (g.style.display === "none") return;\n'
                                        '    const d = f.style.display, p = g.style.pointerEvents;\n'
                                        '    g.toggleAttribute("hidden", !on);\n'
                                        '    f.style.setProperty("--fold-display", "block");\n'
                                        '    // ring.style.display = "none" was the old way\n'),
        'web/study/shell.js': '    $("#view").style.removeProperty("--gt-ring");\n',
        'web-tests/viewer3d_driver.mjs': '        const svg = $("#v3-ruler"); svg.style.pointerEvents = "auto";\n',
        'studies/x/web-tests/x_driver.mjs': '  f.style.display = "none";\n',
        'web/vendor/lib.js': 'e.style.display = "none";\n',
    }) == []

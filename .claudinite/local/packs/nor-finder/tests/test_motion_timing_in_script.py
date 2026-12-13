"""The motion-timing-in-script check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'motion-timing-in-script')


def test_a_duration_beside_a_cubic_bezier_is_found_in_the_shell_and_a_study_either_way_round(tmp_path):
    assert findings(tmp_path, {
        'web/base/dialog_motion.js': 'const GROW = { duration: 200, easing: "cubic-bezier(.2, .8, .2, 1)" };\n',
        'studies/x/web/ground-truth-tasks/cards.js': "    const t = { easing: 'cubic-bezier(.2,.7,.3,1)', duration:220 };\n",
    }) == ['studies/x/web/ground-truth-tasks/cards.js:1', 'web/base/dialog_motion.js:1']


def test_a_token_read_a_measured_duration_a_named_easing_a_comment_a_test_and_the_stylesheet_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/base/dialog_motion.js': ('    d.animate(frames, timing("fold"));\n'
                                      '    const a = f.animate(k, { duration, delay, easing: style.transitionTimingFunction });\n'
                                      '    el.animate(k, { duration: 300, easing: "ease-out" });\n'
                                      '// { duration: 200, easing: "cubic-bezier(.2, .8, .2, 1)" } was written here\n'),
        'web/base/tokens.css': ':root { --ease-out: cubic-bezier(.2, .8, .2, 1); --t-fold: .2s; }\n',
        'web-tests/page_motions.mjs': 'const t = { duration: 200, easing: "cubic-bezier(.2, .8, .2, 1)" };\n',
        'web/vendor/lib.js': 'x.animate(k, { duration: 9, easing: "cubic-bezier(0,0,1,1)" });\n',
    }) == []

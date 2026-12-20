"""The raw-design-value check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'raw-design-value')


def test_a_colour_a_size_and_a_layer_written_as_literals_are_found_in_the_shell_and_a_panel(tmp_path):
    assert findings(tmp_path, {
        'web/shell/shell.css': ('#tip { color: #fff; box-shadow: 0 2px 8px #0006; }\n'
                                '.dot {\n  background: #FFD400;\n}\n'
                                '.x { font-size: 12.5px; }\n'
                                'kbd { font: 12px ui-monospace, monospace; }\n'
                                '#notice { z-index: 40; }\n'
                                '.under { z-index:-1 }\n'),
        'web/study-management/panels/images.css': '.frame { border-color: #ffffff59 #0000 #00000059 #fff0; }\n',
    }) == ['web/shell/shell.css:1', 'web/shell/shell.css:3', 'web/shell/shell.css:5', 'web/shell/shell.css:6',
           'web/shell/shell.css:7', 'web/shell/shell.css:8', 'web/study-management/panels/images.css:1']


def test_tokens_their_uses_an_id_selector_relative_sizes_a_comment_a_study_and_the_site_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/base/tokens.css': ':root { --white: #fff; --fs-5: 12px; --z-notice: 40; }\n',
        'web/shell/shell.css': ('#add, #bad, #face { color: var(--white); font-size: var(--fs-5); z-index: var(--z-notice); }\n'
                                '#c0ffee:hover { font-size: .9em; }\n'
                                '.a #fade,\n#dead .b { font: inherit; font-size: 1.2rem; }\n'
                                '/* text on the accent is #fff in either theme */\n'
                                '  * at 12px it reads; z-index: 3 stays */\n'
                                '.eye { mask: url("data:image/svg+xml,%3Csvg fill=%23fff%3E"); }\n'),
        'studies/x/web/ground-truth-tasks/tasks.css': '@layer studies {\n.ring { stroke: #e86ab0; font-size: 11px; }\n}\n',
        'web/vendor/lib.css': '.x { color: #fff; }\n',
        'web/www/site.css': '.x { color: #fff; z-index: 2; }\n',
    }) == []

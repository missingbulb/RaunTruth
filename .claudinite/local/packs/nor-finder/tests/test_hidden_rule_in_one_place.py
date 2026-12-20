"""The hidden-rule-in-one-place check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'hidden-rule-in-one-place')


def test_a_rule_that_only_hides_a_hidden_part_is_found_in_the_shell_a_panel_and_a_study(tmp_path):
    assert findings(tmp_path, {
        'web/base/base.css': '@layer base {\nsvg[hidden] { display: none; }\n.menu .pop [hidden], #model[hidden] {display:none}\n}\n',
        'web/shell/shell.css': '#open-setup { display: flex; gap: 8px; } #open-setup[hidden] { display: none; }\n',
        'web/study-management/panels/images.css': '#setup-rail #rail-folders[hidden]  {  display: none  }\n',
        'studies/x/web/ground-truth-tasks/tasks.css': '@layer studies {\n#task-now[hidden], #task-menu[hidden] { display: none; }\n}\n',
    }) == ['studies/x/web/ground-truth-tasks/tasks.css:2', 'web/base/base.css:2', 'web/base/base.css:3',
           'web/shell/shell.css:1', 'web/study-management/panels/images.css:1']


def test_the_one_rule_a_rule_doing_more_hidden_as_logic_a_comment_vendor_and_the_site_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/base/base.css': ('@layer reset {\n[hidden]:not([data-fold-going]) { display: none !important; }\n}\n'
                              '[data-fold][hidden] { height: 0; opacity: 0; }\n'),
        'web/study/study.css': ('.key-tiles:not(:has(> .key-row:not([hidden]))) { display: none; }\n'
                                '#analysis-box:has(#tasks-box[hidden]) #gt-strip { display: none; }\n'
                                '#image-foot:not(:has(> :not([hidden], input, svg))) { display: none; }\n'
                                '#gt-counters > button[hidden] { display: none; margin: 0; }\n'
                                '/* #x[hidden] { display: none; } is the base rule\'s */\n'),
        'web/vendor/lib.css': '.x[hidden] { display: none; }\n',
        'web/www/site.css': '.x[hidden] { display: none; }\n',
    }) == []

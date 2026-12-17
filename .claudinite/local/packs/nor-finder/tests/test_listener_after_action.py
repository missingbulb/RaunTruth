"""The listener-after-action check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'listener-after-action')


def test_a_listener_awaited_where_it_starts_is_found(tmp_path):
    assert findings(tmp_path, {
        'web-tests/a_driver.mjs': ('await page.click("#go");\n'
                                   'await page.waitForEvent("download");\n'
                                   'const tab = await ctx.waitForEvent("page");\n'
                                   '  await main.waitForResponse((r) => r.ok());\n'),
        'studies/x/web-tests/b_driver.mjs': 'await page.waitForNavigation();\n',
    }) == ['studies/x/web-tests/b_driver.mjs:1'] + [f'web-tests/a_driver.mjs:{n}' for n in range(2, 5)]


def test_a_listener_started_with_its_action_a_held_one_a_marked_one_a_comment_and_page_code_are_not(tmp_path):
    assert findings(tmp_path, {
        'web-tests/a_driver.mjs': ('const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#dl")]);\n'
                                   'const got = page.waitForEvent("download");\n'
                                   'await page.click("#dl");\n'
                                   'await got;\n'
                                   'await page.waitForEvent("console"); // waits on purpose (no event): the page logs on its own\n'
                                   '// await page.waitForEvent("popup") starts too late\n'),
        'web/page.js': 'await page.waitForEvent("popup");\n',
    }) == []

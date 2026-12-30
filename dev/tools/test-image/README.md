# Running the tests

```
pip install -r requirements.txt
```

```
python3 dev/tools/test-image/quick.py
```

`quick.py` is the loop to work in (req/checks/quick-loop), about ten seconds for most changes and under a minute for
any: the tests that drive no browser and took at most 3 s by `long_test_durations.json`, and of those the ones the
change reaches. `--with PATTERN` adds every test whose name holds it, a browser's or a long one too, for the scenario
being changed; `quick.py list` says what would run and why, and which tests are nearest 3 s. It picks them by the map
of the files each test reads, which the daily `test-read-map` task leaves as an artifact and `read_map.py` takes from
there at most once a day (req/checks/quick-loop/reads); without one, as where `gh` has no sign-in, it runs all of
them. `reads.py record MAP` makes the map from a run here. Once a failure is fixed, `quick.py failed` reruns the
tests that failed last alone (req/checks/quick-loop/failed), so the failure the first one hid shows next. Neither
replaces the full set, which the pull request runs. Where Node is not installed, `python3 -m pytest web-tests studies
-m "not full"` runs the tests that need none.

The full set (`PYTHONPATH=dev/tools/test-image python3 -m pytest -p shard
$(python3 dev/tools/test-image/shard.py paths) -n $(python3 dev/tools/test-image/shard.py workers) --dist worksteal`)
also needs Node, the page's libraries (`python3 web-tests/page_libraries.py`) and Playwright's Chromium. It runs as CI
does: two pytest-xdist workers per core, since the browser tests mostly wait on the page, the longest tests first, and
`worksteal` hands a worker that is done another's waiting tests, so one long file does not hold the run. No test asserts
how long something takes: one bounds the work it counts instead, so the machine's load cannot fail it. What a study's
page costs is the exception, held as processor time on a runner of its own (`web-tests/perf/README.md`). Every failure is printed with its traceback the moment it fails, not only in the summary at the end
(`dev/tools/build/pytest_ci.py`), so a session runs the set in the background, its output in a log, and watches that
log with Monitor for `FAILED` and `ERROR` lines, starting on the first while the rest still runs; a foreground run of
many tests is refused (`suite-in-background`). Each test keeps its files under its own `tmp_path`; the one writing into the tree, the offline test's build,
writes each file whole.

Every test as CI runs it is one command in its engine's test image, with no way off the machine
(`dev/tools/test-image/`). Build Chromium's with `python3 dev/tools/test-image/inputs.py --context /tmp/inputs && docker
build --build-arg ENGINE=chromium -t rauntruth-tests -f /tmp/inputs/dev/tools/test-image/Dockerfile /tmp/inputs`, or
pull CI's, `ghcr.io/missingbulb/rauntruth/tests:<tag>-chromium` with the tag `inputs.py --tag` prints; then:

```
sh dev/tools/test-image/run.sh rauntruth-tests
```

`firefox` or `webkit` in place of `chromium`, and as run.sh's second argument, run the set on that engine.

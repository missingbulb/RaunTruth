# Running the tests

```
pip install -r requirements.txt
```

```
python3 dev/tools/test-image/quick.py
```

`quick.py` is the loop to work in (req/checks/quick-loop): every test of at most 3 s by
`dev/tools/test-image/long_test_durations.json`, and the long tests the change reaches narrowly, about a minute in
the foreground. `--with PATTERN` adds the long tests whose name holds it, for the scenario being changed; `quick.py
list` says what would run and why, and which long tests are nearest 3 s; its last line says how many long tests the
change reaches that it left out, which `quick.py affected` runs with the short ones, in the background. It picks them
by `test_reads.GENERATED.json`, the files each test read when the nightly Tests run recorded them
(req/checks/quick-loop/reads; `reads.py record` makes it from a run here). Like the full set it needs Node, the
page's libraries and Chromium; where none is installed, `python3 -m pytest web-tests studies -m "not full"` runs the
tests that need neither. Neither replaces the full set before a push. Once a failure is fixed, `quick.py failed`
reruns the tests that failed last alone (req/checks/quick-loop/failed), so the failure the first one hid shows next.

The full set (`PYTHONPATH=dev/tools/test-image python3 -m pytest -p shard
$(python3 dev/tools/test-image/shard.py paths) -n $(python3 dev/tools/test-image/shard.py workers) --dist worksteal`)
also needs Node, the page's libraries (`python3 web-tests/page_libraries.py`) and Playwright's Chromium. It runs as CI
does: two pytest-xdist workers per core, since the browser tests mostly wait on the page, the longest tests first, and
`worksteal` hands a worker that is done another's waiting tests, so one long file does not hold the run. No test asserts how long something takes: one bounds the work it counts
instead, so the machine's load cannot fail it. Every failure is printed with its traceback the moment it fails, not only in the summary at the end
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

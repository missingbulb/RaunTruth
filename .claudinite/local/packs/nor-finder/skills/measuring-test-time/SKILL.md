---
name: measuring-test-time
description: Where the tests' time goes, from a whole local run down to the call sites inside the page tests. Use before a test-speed pass, to measure one, or when asked for a timing breakdown of the tests.
metadata:
  body: workflow
  usage:
    expect: judgment
---

# Measuring the tests' time

Start from the last row of `dev/tools/perf/test_timings.json` and what its `what` says was tried: it is where the
previous pass stopped. CI's step timings are [ci-performance-evaluation](../../../../shared/packs/basics/skills/ci-performance-evaluation/SKILL.md)'s;
balancing the CI shards is the `test-times-refreshed` rule's. This skill is the run's own breakdown.

## 1. One whole run, every test's time

Run the whole set as the shards would, alone on the machine, the install done first:

```
(time PYTHONPATH=dev/tools/test-image python3 -m pytest -p shard $(python3 dev/tools/test-image/shard.py paths) -q -n 8 --dist worksteal --durations=0 -p no:cacheprovider) > run.txt 2>&1
```

```
PYTHONPATH=dev/tools/test-image python3 -m pytest -p shard $(python3 dev/tools/test-image/shard.py paths) --collect-only -q -p no:cacheprovider > ids.txt
```

Each group's duration histogram and the split of its time by kind, shown in the chat:

```
python3 dev/tools/test-image/waits.py groups run.txt --ids ids.txt --figure groups.png
```

The run's row in the trend, which the pass's pull request commits:

```
python3 dev/tools/test-image/waits.py record run.txt --ids ids.txt --wall SECONDS --what "THE CHANGE" --commit SHA
```

## 2. One page-test run, every call site

Inside the page tests each kind (loads, actions, page calls, waits, the page's work) sums many call sites. Run the
page tests once with the ledger telling each by where it was spent:

```
WAIT_LEDGER_WHERE=1 PYTHONPATH=dev/tools/test-image python3 -m pytest -p shard $(git ls-files 'web-tests/test_*_page.py' 'studies/*/web-tests/test_*_page.py' 'web-tests/explore/test_*.py') -q -n 8 --dist worksteal --durations=0 -p no:cacheprovider > where.txt 2>&1
```

```
python3 dev/tools/test-image/waits.py blocks where.txt --figure blocks.png
```

Number the blocks you show, so the owner can answer about one.

## 3. Reading the numbers

- Seconds are summed over tests running 8 at a time on 4 cores: a busy machine stretches every block, and one run
  moves 5-10%. A smaller difference is no finding.
- Two blocks can overlap in time (a call a fake makes alongside a load counts in both): don't add the panels up.
- To compare a change, alternate runs of the two (A B A B A B) and read machine-wide CPU from `/proc/stat` beside
  the wall time; `time` misses the browser's processes.
- Say beside each number that rests on one run that it does.

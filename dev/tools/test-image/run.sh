#!/bin/sh
# Runs the test set in the test image, on this checkout, on an engine (chromium when none is named), as CI does:
#   sh dev/tools/test-image/run.sh IMAGE [firefox|webkit]
# GROUP, set, runs that runner's part of the set (shard.py), on any engine; DURATIONS=0 prints every test's time; TEST_READS,
# a folder of this checkout, has the run write there what each test read (reads.py); CPU_COSTS, a file of this
# checkout, what each test cost (cpu_cost.py).
# The container's network is an internal one, with no way off this machine: a test that downloads anything fails, and
# a browser still sees a network there, as a person's does, where none at all would make it say it is offline.
set -e
image=$1; shift
# a clone without blobs holds no file's past contents and the container cannot fetch one: bring in HEAD's history first
missing=$(git rev-list --objects --missing=print HEAD | sed -n 's/^?//p')
past_files() { echo "$missing" | git -c fetch.negotiationAlgorithm=noop "$@" fetch -q origin --no-tags --no-write-fetch-head --recurse-submodules=no --filter=blob:none --stdin; }
# one that stands still for 20 s is given up and asked for again, that time with no such limit
[ -z "$missing" ] || past_files -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=20 || { echo "the history's download stalled or failed: asking again" >&2; past_files; }
docker network inspect rauntruth-tests > /dev/null 2>&1 || docker network create --internal rauntruth-tests > /dev/null
# the run's temporary files in memory (req/checks/test-browser): a tmpfs at /tmp that runs what a test writes there
exec docker run --rm --tmpfs /tmp:rw,exec,nosuid,size=4g --network rauntruth-tests -e CI=true -e GROUP -e DURATIONS -e TEST_READS -e CPU_COSTS -v "$PWD:/repo" -w /repo "$image" sh dev/tools/test-image/inside.sh "$@"

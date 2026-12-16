#!/bin/sh
# Runs the test set in the test image, on this checkout, on an engine (chromium when none is named), as CI does:
#   sh dev/tools/test-image/run.sh IMAGE [firefox|webkit]
# GROUP, set, runs that group of the set (shard.py), on any engine; REACHED leaves out the tests marked reached that the
# change does not reach, and TIMED runs the tests timed against a bound (shard.py run); DURATIONS=0 prints every test's
# time; TEST_READS, a folder of this checkout, has the run write there what each test read (reads.py).
# The container's network is an internal one, with no way off this machine: a test that downloads anything fails, and
# a browser still sees a network there, as a person's does, where none at all would make it say it is offline.
set -e
image=$1; shift
# a clone without blobs holds no file's past contents and the container cannot fetch one: bring in HEAD's history first
missing=$(git rev-list --objects --missing=print HEAD | sed -n 's/^?//p')
[ -z "$missing" ] || echo "$missing" | git -c fetch.negotiationAlgorithm=noop fetch -q origin --no-tags --no-write-fetch-head --recurse-submodules=no --filter=blob:none --stdin
docker network inspect rauntruth-tests > /dev/null 2>&1 || docker network create --internal rauntruth-tests > /dev/null
exec docker run --rm --network rauntruth-tests -e CI=true -e GROUP -e REACHED -e TIMED -e DURATIONS -e TEST_READS -v "$PWD:/repo" -w /repo "$image" sh dev/tools/test-image/inside.sh "$@"

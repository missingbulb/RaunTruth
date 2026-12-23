# test-read-map

Daily, where main moved, runs the quick loop's tests (`dev/tools/test-image/quick.py`) in main's Chromium test image,
recording the files of the repo each reads (`dev/tools/test-image/reads.py`), and writes the map of them to
`.claudinite/temp/test-read-map/`. The executor's workflow keeps that folder as the `test-read-map` artifact, for 90
days, and `dev/tools/test-image/read_map.py` takes the newest. Nothing of it is committed: a run that fails leaves
the last map in use, and with none the quick loop runs all its tests.

# image-prune

Weekly, deletes the versions of the repository's `tests` container package that no run needs any more
(`dev/tools/test-image/prune.py`): those older than 14 days, but main's image, each engine's `cache-*` tag and the parts
of every kept image. It logs in to the registry with the executor job's token, which holds `packages: write` for this.

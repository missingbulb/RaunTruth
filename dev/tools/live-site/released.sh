#!/bin/sh
# Whether the site serves a release holding commit SHA (req/checks/live-site), whichever run woke that release: waits
# until the newest release commit on origin/main holds SHA and SITE serves its version, then prints "check VERSION";
# prints "none" and why after WAIT seconds (1800 when unset) without one. Run in a checkout of the repo.
#   sh dev/tools/live-site/released.sh SHA SITE
sha=$1 site=$2 wait=${WAIT:-1800} poll=${POLL:-30}
start=$(date +%s)
while :; do
  git fetch -q origin main
  rel=$(git log -1 --format=%H --grep='^Claudinite-Task: cloudflare-site/site-release$' origin/main)
  if [ -n "$rel" ] && git merge-base --is-ancestor "$sha" "$rel"; then
    want=$(git show "$rel:package.json" | jq -r .version)
    served=$(curl -fsS "$site" | grep -o 'title="version [^"]*"' | head -1)
    if [ "$served" = "title=\"version $want\"" ]; then echo "check $want"; exit 0; fi
    why="release $want holds the commit, the site serves ${served:-nothing readable}"
  else
    why="no release holds the commit"
  fi
  if [ $(($(date +%s) - start)) -ge "$wait" ]; then echo "none: $why after $wait s"; exit 0; fi
  sleep "$poll"
done

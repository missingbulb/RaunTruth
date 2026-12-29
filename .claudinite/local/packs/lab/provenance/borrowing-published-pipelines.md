## 2026-12-07 · born · the owner asked to use published ImageJ/Fiji know-how
- **Source:** the owner, in this session: "enhance the algorithms improvement skill to also take
  advantage of the existing know-how for the problem domain" (ImageJ/Fiji macros and scripts), with
  "a dictionary between ImageJ functions/filters and python" and "a psudocode description of all the
  fetchable algorithms you can find". an Opus trial of §2 on vascular v5: the ledger's failure
  classes predated the scorer, five of eight new directions came from recipes no list ranked, and
  the study had no sweep record.
- **Reason:** the trick pool held single operations, and nothing held how published tools chain them
  for a named problem, so first versions were invented from nothing. §2 now breaks the score down
  with the current scorer, reads past the ranking, and covers a study without a sweep.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a workflow skill reached by its description, and handed to from
  image-algorithm-development (first version) and algorithm-ideation (a fifth route); its data is
  `dev/tools/recipe_book/`, kept consistent by that folder's test.
- **Rejected:** extending the trick pool with whole pipelines: a pipeline is an order over ops, and
  ranking a version against others needs that order, which a flat trick catalog does not hold.
- **Retire when:** the research-project canon pack carries a corpus of published pipelines of its
  own.

## 2026-12-09 · reworded · §3 collects a macro's inherited state, §4 scouts name dictionary misses (#1396)
- **Source:** an analysis of YusukeKimata-Moo/fiji-skill against the recipe book, asked for by the
  owner.
- **Reason:** the dictionary already carried every inherited-state gotcha, but no step made a reader
  of a macro collect them; 46 rows stayed `unverified` with no record of which were met most; a
  dialog key matching no label is silently ignored; the owner's own Fiji output is a free check of a
  port. `verified: source` checked our reading of the Java only against our own numpy re-statement;
  recorded ImageJ output closes that loop.
- **Actor:** @missingbulb (owner); the oracle on condition that ImageJ runs by hand and never in the
  regular tests.
- **Model:** claude-opus-5-5
- **Rejected:** fiji-skill's own flow (propose, then drive a live Fiji): no study or page runs Fiji;
  full Fiji (706 MB) and pyimagej; running published macros as the oracle.

## 2026-12-09 · strengthened · §3 reads the Java for an `unverified` row as for a miss (#1396)
- **Reason:** a session used `unverified` rows as they stood; the "check first" note lived only in
  the dictionary's header, and this batch found such rows wrong (Interpolate, Fit.doFit).
- **Actor:** @missingbulb (owner).

## 2026-12-09 · reworded · points at the development-history rule for the version it ends (#1370)
- **Reason:** the history entry is owed by whoever makes a version; the rule lives once, in image-algorithm-development.
- **Actor:** @missingbulb (owner), through the #1370 build session.
- **Model:** claude-sonnet-5-5
- **Landed:** #1370

## 2026-12-10 · reworded · names the lab command that runs it
- **Reason:** the owner asked for the most-used operations to be runnable and for a lab command for
  the crop screen.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-20 · moved · from the local pack nor-finder into the new local pack lab
- **Reason:** the owner gave the lab one home: its tooling in lab/, its rules, skills and task in a
  pack of their own.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same carrier and trigger, in the lab pack.

## 2026-12-29 · strengthened · a dictionary row is added only once its Java is read
- **Reason:** rows added from documentation became a weekly backlog, and most were wrong or
  incomplete in some gotcha when read.
- **Actor:** @missingbulb (owner), through the session that cleared the backlog.

## 2026-12-29 · reworded · a port is compared with ImageJ once, and no test of it is kept
- **Source:** the owner: "The conversion was a one-time thing. [...] There's nothing to test there."
- **Reason:** the ported Python is a template for later algorithms and runs nowhere in production;
  the recorded ImageJ outputs and their tests are deleted.
- **Actor:** @missingbulb (owner).

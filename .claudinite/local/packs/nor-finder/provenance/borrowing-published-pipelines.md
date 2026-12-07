## 2026-12-07 · born · the owner asked to use published ImageJ/Fiji know-how
- **Source:** the owner, in this session: "enhance the algorithms improvement skill to also take
  advantage of the existing know-how for the problem domain" (ImageJ/Fiji macros and scripts), with
  "a dictionary between ImageJ functions/filters and python" and "a psudocode description of all the
  fetchable algorithms you can find".
- **Reason:** the trick pool held single operations, and nothing held how published tools chain them
  for a named problem, so first versions were invented from nothing.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a workflow skill reached by its description, and handed to from
  image-algorithm-development (first version) and algorithm-ideation (a fifth route); its data is
  `dev/tools/recipe_book/`, kept consistent by that folder's test.
- **Rejected:** extending the trick pool with whole pipelines: a pipeline is an order over ops, and
  ranking a version against others needs that order, which a flat trick catalog does not hold.
- **Retire when:** the research-project canon pack carries a corpus of published pipelines of its
  own.

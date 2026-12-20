## 2026-12-20 · born · a measured number kept within its noise
- **Source:** the owner on PR #1711: "0.134ms changes to 0.135ms, but it should have always been
  rounded to 0.13ms".
- **Reason:** only 9% of test times were identical between refreshes (median swing 1.3x); in #1711
  425 of 429 moved.
- **Actor:** @missingbulb (owner).
- **Mechanism:** prose; the durations writer carries it as a 2x band.
- **Retire when:** no committed file holds a re-measured number.
- **Model:** claude-opus-5-5

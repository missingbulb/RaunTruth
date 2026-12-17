## 2026-12-14 · born · data-redraws is the one way past the no-rebuild guard (#1524)
- **Source:** the owner on #1524: "I'm worried that such an easy get-out-of-jail-free card would let
  the LLM just add that notation to fix a failing test."
- **Reason:** a mark that silences a failing test must cost an owner's yes, and the count must stay
  visible.
- **Actor:** @missingbulb (owner), choosing "Approval list" over a bare count.
- **Mechanism:** prose for the asking and the no-self-merge, which no check can see; the
  redraws-approved check holds the list.
- **Rejected:** a ceiling on the count alone, which a session could still spend without asking.
- **Retire when:** nothing on the page carries data-redraws and the guard has no way out.

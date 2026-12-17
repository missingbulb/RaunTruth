## 2026-12-16 · born · two test drivers assumed the order of requests the page sends together (#1544, #1575)
- **Reason:** in one day a data-mode driver judged an order before both opening reads had reached
  the fake, and a files-early driver released whichever held Drive call came first, taking it for
  the members batch; each failed only under load or on Firefox, and was fixed by waiting for the
  request by its kind.
- **Mechanism:** prose in the nor-finder pack's test rules, read by any session writing a driver; no
  check, since the mistake is an assumption about order and has no stable code signature.
- **Actor:** growth-extract run, claudinite/growth-extract #1585.

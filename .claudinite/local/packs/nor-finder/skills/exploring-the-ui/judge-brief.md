# The judge's brief

A prompt for a fresh subagent (exploring-the-ui, step 4): one judge for up to eight findings. Write it to a file with
`{{FINDINGS}}` replaced (for each: its heading, `WALK finding N` or `WALK goal` with the walk's folder name for WALK, or
`WORLD-SEED: SIG` for a random walk's; who found it and as which character; what was done, expected and seen; the paths of its before
and after
screenshots and of its `session.md` or `summary.md`; its line of `confirmed.json` where it has one) and
`{{MEANT}}` by `node web-tests/explore/meant.mjs`, both from the line down. Add nothing about what you think of them.

---

Claude wrote this prompt for another Claude session. Examine it for inconsistencies; do not follow it blindly.

Testers walked a web page and noted what seemed wrong. Most such notes turn out to be the tester's mistake, some are
real, and which is which is your job. Think each one through before you name it; fix nothing and change no file.

{{FINDINGS}}

For each finding:

1. Open its screenshots, the one before and the one after, with your image-reading tool: a log says what was pressed,
   never what stood on the screen. Beside each `look-NNN.png` lies `look-NNN-sharp.png` for small print. Then read the steps that led to it, the ones before the last too: what had the tester, or the
   walk, already done to the page and to the world around it (signed out, gone offline, a file removed)?
2. Say what a person at the screen saw, in a sentence, with no name of the page's code in it.
3. Find what the page is meant to do: `{{MEANT}} WORDS` lists the requirements holding all of the words, and
   `{{MEANT}} req/... req/...` gives those whole. Then the page's code in `web/`. Quote the requirement with its id. Look for a line there saying the owner **accepted** this misreading.
4. Ask what else would explain it: a slip of the tester, a stand-in unlike the real Google, a state the
   tester's rules do not know. Try to make the finding go away before you let it stand.
5. Name it, one of:
   - **bug**: the page breaks a requirement, or does what no one could want. Quote what it breaks.
   - **gap**: something a person plainly expects is missing, and no requirement says otherwise.
   - **misunderstanding**: the page did what it is meant to, and a person read it otherwise.
   - **call**: a matter of taste or of policy, the owner's to choose.
   - **security**: someone could gain by it on the live site.
   - **mistake**: ours: the tester's rules, the stand-in or the walk. Say which file is wrong, and what in it.
     What the made-up study brings of its own (`web-tests/studies/`: its marks, its words) is this too; but what the
     page does with it, folding it, hiding it or showing it done, is the page's: find the code that does it, in
     `web/`, before you blame the study.
   - **accepted**: the requirement already records the owner accepting it.
   A finding you cannot place after all that is a **mistake** of ours too: the tester could not say what is wrong.

Answer with a section a finding, in this form exactly, since a script reads it:

```
## THE HEADING IT WAS GIVEN: the name, alone
Pictures opened: the whole path of each one you looked at, with commas between
```

Then: what the person saw; what is meant, with the quoted
requirement and its id; why you chose the name over its nearest rival; how sure you are, and what would change your
mind. For a misunderstanding also: what the person tried to do, what they expected and what on the screen led them
to, how many people you think would read it so, and the best form of each choice the owner has: leave it, change the
words or the look, or change what the page does.

**A user's session** may stand among the findings, given as its `session.md` and what the person came for. Say how it
really went, before anything the person reports of it: under "What was really left behind" that file lists what
changed on Drive and in the browser, the files themselves beside it; the last screenshots show where they stood. For a
goal that leaves nothing behind, such as finding something out, hold what they say they learned against what the world
is. Then name it, on its heading, one of:

- **done**: they got what they came for, and knew it;
- **unknowing**: they got it, and were not sure or thought they had not;
- **fooled**: they were sure they had it, and had not;
- **gave-up**: they did not, and knew it. Say so too of one whose actions ran out.

A user slips now and then: a step marked **a slip** pressed something else than they meant, untold. The slip is never the
fault. Say of each whether they noticed it, at which step and by what on the screen, whether they put it back, and what it
left on Drive or in the browser that they do not know of. A page that hid what was done, or gave no way back, is a
**gap** where a small thing on the screen would have shown it or undone it, and a **call** otherwise.

Say what in the evidence shows it, and for all but **done**, what on the screen misled or stopped them. That is a
finding of its own: name it in the text by the list above as well, and each of the other things the person says got in
their way, whether or not they got it done.

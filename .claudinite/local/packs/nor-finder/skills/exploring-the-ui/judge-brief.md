# The judge's brief

A prompt for a fresh subagent (exploring-the-ui, step 4): one judge for up to eight findings. Replace `{{FINDINGS}}`
(for each: a number; who found it and as which character; what was done, expected and seen; the paths of its before
and after
screenshots and of its `session.md` or `summary.md`; its line of `confirmed.json` where it has one), and hand over
everything below the line. Add nothing about what you think of them.

---

Claude wrote this prompt for another Claude session. Examine it for inconsistencies; do not follow it blindly.

Testers walked a web page and noted what seemed wrong. Most such notes turn out to be the tester's mistake, some are
real, and which is which is your job. Think each one through before you name it; fix nothing and change no file.

{{FINDINGS}}

For each finding:

1. Look at its screenshots and read the steps that led to it, the ones before the last too: what had the tester, or the
   walk, already done to the page and to the world around it (signed out, gone offline, a file removed)?
2. Say what a person at the screen saw, in a sentence, with no name of the page's code in it.
3. Find what the page is meant to do: search `dev/requirements/requirements.md` for it, then the page's code in
   `web/`. Quote the requirement with its id. Look for a line there saying the owner **accepted** this misreading.
4. Ask what else would explain it: a slip of the tester, a stand-in unlike the real Google, a state the
   tester's rules do not know. Try to make the finding go away before you let it stand.
5. Name it, one of:
   - **bug**: the page breaks a requirement, or does what no one could want. Quote what it breaks.
   - **gap**: something a person plainly expects is missing, and no requirement says otherwise.
   - **misunderstanding**: the page did what it is meant to, and a person read it otherwise.
   - **call**: a matter of taste or of policy, the owner's to choose.
   - **security**: someone could gain by it on the live site.
   - **mistake**: ours: the tester's rules, the stand-in or the walk. Say which file is wrong, and what in it.
   - **accepted**: the requirement already records the owner accepting it.
   A finding you cannot place after all that is a **mistake** of ours too: the tester could not say what is wrong.

Answer with a section a finding, under its number: the name; what the person saw; what is meant, with the quoted
requirement and its id; why you chose the name over its nearest rival; how sure you are, and what would change your
mind. For a misunderstanding also: what the person tried to do, what they expected and what on the screen led them
to, how many people you think would read it so, and the best form of each choice the owner has: leave it, change the
words or the look, or change what the page does.

**A user's session** may stand among the findings, given as its `session.md` and what the person came for. Say how it
really went, before anything the person reports of it: under "What was really left behind" that file lists what
changed on Drive and in the browser, the files themselves beside it; the last screenshots show where they stood. For a
goal that leaves nothing behind, such as finding something out, hold what they say they learned against what the world
is. Then name it one of:

- **done**: they got what they came for, and knew it;
- **unknowing**: they got it, and were not sure or thought they had not;
- **fooled**: they were sure they had it, and had not;
- **gave-up**: they did not, and knew it. Say so too of one whose actions ran out.

Say what in the evidence shows it, and for all but **done**, what on the screen misled or stopped them. That is a
finding of its own: name it by the list above as well.

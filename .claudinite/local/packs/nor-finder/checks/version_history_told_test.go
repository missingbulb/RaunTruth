package checks

import (
	"strings"
	"testing"

	"claudinite.com/checksdk"
)

func toldFindings(t *testing.T, changed []string, messages ...string) []string {
	t.Helper()
	f := &checksdk.Fake{ChangedFiles: changed, Messages: messages}
	var out []string
	for _, x := range versionHistoryTold(f.Repo(t.TempDir())) {
		out = append(out, x.Sentence)
	}
	return out
}

func TestAChangeToThePageWithNoLineIsFound(t *testing.T) {
	want(t, toldFindings(t, []string{"web-tests/test_x.py", "web/study/shell.js"}, "Fix the bubble"), `^web/study/shell\.js `)
	want(t, toldFindings(t, []string{"studies/nor/web/finder.js"}, "Fix the bubble"), `^studies/nor/web/finder\.js `)
	// pending work with no commit yet still owes the line its commit will carry
	want(t, toldFindings(t, []string{"web/study/shell.js"}), `^web/study/shell\.js `)
}

func TestALineOrNoneTellsIt(t *testing.T) {
	want(t, toldFindings(t, []string{"web/study/shell.js"}, "Fix the bubble\n\nVersion-history: none\n"))
	want(t, toldFindings(t, []string{"web/study/shell.js"}, "Fix the bubble", "Tell it\n\nVersion-history: The bubble shows.\n"))
}

func TestAChangeAwayFromThePageOwesNone(t *testing.T) {
	want(t, toldFindings(t, []string{"studies/nor/docs/notes.md", "web-tests/test_x.py", "dev/tools/build/build.py", "studies/web.md"}, "Lab notes"))
}

func TestTheLastLineIsAtMostTwentyWords(t *testing.T) {
	words := func(n int) string { return "Version-history: " + strings.TrimSpace(strings.Repeat("word ", n)) + "\n" }
	want(t, toldFindings(t, []string{"README.md"}, words(21)), `\b21 words`)
	want(t, toldFindings(t, []string{"web/study/shell.js"}, words(20)))
	// the last line is the one kept, so an earlier long one is no matter
	want(t, toldFindings(t, []string{"web/study/shell.js"}, words(21), words(3)))
}

// the engine gives the messages newest first, the commits oldest first: the line kept is the newest commit's
func TestTheNewestCommitsLineIsTheOneKept(t *testing.T) {
	long := "Version-history: " + strings.TrimSpace(strings.Repeat("word ", 21)) + "\n"
	told := func(messages ...string) []string {
		f := &checksdk.Fake{ChangedFiles: []string{"web/study/shell.js"}, Commits: []checksdk.Commit{{Subject: "Old"}, {Subject: "New"}}, Messages: messages}
		var out []string
		for _, x := range versionHistoryTold(f.Repo(t.TempDir())) {
			out = append(out, x.Sentence)
		}
		return out
	}
	want(t, told("New\n\nVersion-history: The bubble shows.\n", "Old\n\n"+long))
	want(t, told("New\n\n"+long, "Old\n\nVersion-history: The bubble shows.\n"), `\b21 words`)
}

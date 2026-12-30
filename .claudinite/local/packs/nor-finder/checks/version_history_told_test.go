package checks

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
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
	// pending work with no commit yet still owes the line its commit will carry
	want(t, toldFindings(t, []string{"web/study/shell.js"}), `^web/study/shell\.js `)
}

func TestALineOrNoneTellsIt(t *testing.T) {
	want(t, toldFindings(t, []string{"web/study/shell.js"}, "Fix the bubble\n\nVersion-history: none\n"))
	want(t, toldFindings(t, []string{"web/study/shell.js"}, "Fix the bubble", "Tell it\n\nVersion-history: The bubble shows.\n"))
}

func TestAChangeAwayFromThePageOwesNone(t *testing.T) {
	want(t, toldFindings(t, []string{"studies/acme/docs/notes.md", "web-tests/test_x.py", "dev/tools/build/build.py", "studies/web.md"}, "Lab notes"))
}

// a change inside one study is not told: the history the page shows is the shell's
func TestAChangeInsideOneStudyOwesNone(t *testing.T) {
	want(t, toldFindings(t, []string{"studies/acme/web/finder.js"}, "Fix the finder"))
}

func TestALineNamingAStudyIsFound(t *testing.T) {
	root := t.TempDir()
	files := map[string]string{"studies/acme/study.json": "{\"title\": \"Acme Counter\"}\n", "studies/zet/study.json": "{\"title\": \"ZeT Finder\"}\n"}
	var tracked []string
	for rel, text := range files {
		p := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
		tracked = append(tracked, rel)
	}
	told := func(line string) []string {
		f := &checksdk.Fake{Tracked: tracked, ChangedFiles: []string{"web/study/shell.js"}, Messages: []string{"Fix\n\nVersion-history: " + line + "\n"}}
		var out []string
		for _, x := range versionHistoryTold(f.Repo(root)) {
			out = append(out, x.Sentence)
		}
		return out
	}
	want(t, told("In Acme Counter, the menu closes."), `\bacme\b`)
	want(t, told("ZeT's cards open at once."), `\bzet\b`)
	want(t, told("The menu closes; acme counters stay."))
}

func TestTheLastLineIsAtMostTwentyWords(t *testing.T) {
	words := func(n int) string { return "Version-history: " + strings.TrimSpace(strings.Repeat("word ", n)) + "\n" }
	want(t, toldFindings(t, []string{"README.md"}, words(21)), `\b21 words`)
	want(t, toldFindings(t, []string{"web/study/shell.js"}, words(20)))
	// the last line is the one kept, so an earlier long one is no matter
	want(t, toldFindings(t, []string{"web/study/shell.js"}, words(21), words(3)))
	// the tips named at the line's end are a link, not words a user reads
	want(t, toldFindings(t, []string{"web/study/shell.js"}, strings.TrimSuffix(words(20), "\n")+" (tips 6, 34)\n"))
	want(t, toldFindings(t, []string{"web/study/shell.js"}, strings.TrimSuffix(words(21), "\n")+" (tip 34)\n"), `\b21 words`)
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

// a change adding a tip of the page links it from its version history
func TestATipAddedIsNamedAtTheLinesEnd(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "web"), 0o755); err != nil {
		t.Fatal(err)
	}
	tips := "addTips([\n  { n: 6, title: \"Turning\", text: \"Drag.\" },\n  { n: 34, title: \"Rolling\", text: \"Scroll.\" },\n]);\n"
	if err := os.WriteFile(filepath.Join(root, "web", "viewer.js"), []byte(tips), 0o644); err != nil {
		t.Fatal(err)
	}
	run := func(msg string) []string {
		f := &checksdk.Fake{ChangedFiles: []string{"web/viewer.js"}, Messages: []string{msg},
			Base: map[string]string{"web/viewer.js": "addTips([\n  { n: 6, title: \"Turning\", text: \"Drag.\" },\n]);\n"}}
		var out []string
		for _, x := range versionHistoryTold(f.Repo(root)) {
			out = append(out, x.Sentence)
		}
		return out
	}
	want(t, run("Roll\n\nVersion-history: A sideways scroll rolls the 3D view. (tip 34)\n"))
	want(t, run("Roll\n\nVersion-history: Scrolling rolls it. (tips 6, 34)\n"))
	want(t, run("Roll\n\nVersion-history: A sideways scroll rolls the 3D view.\n"), `\btip 34\b`)
	want(t, run("Roll\n\nVersion-history: none\n"), `\btip 34\b`)
}

// a tip whose file the change moves is the same tip at a new path
func TestATipMovedWithItsFileIsNotAdded(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "web", "shell"), 0o755); err != nil {
		t.Fatal(err)
	}
	tips := "addTips([\n  { n: 6, title: \"Turning\", text: \"Drag.\" },\n]);\n"
	if err := os.WriteFile(filepath.Join(root, "web", "shell", "viewer.js"), []byte(tips), 0o644); err != nil {
		t.Fatal(err)
	}
	f := &checksdk.Fake{ChangedFiles: []string{"web/shell/viewer.js"}, Deleted: []string{"web/study/viewer.js"},
		Messages: []string{"Move it\n\nVersion-history: none\n"}, Base: map[string]string{"web/study/viewer.js": tips}}
	var out []string
	for _, x := range versionHistoryTold(f.Repo(root)) {
		out = append(out, x.Sentence)
	}
	want(t, out)
}

// the guard that stops an over-long line before its commit is declared with the limit in its pattern: read as declared, it
// finds a line one word past vhMaxWords and none within it
func TestTheGuardBeforeACommitHoldsTheSameLimit(t *testing.T) {
	text, err := os.ReadFile(filepath.Join("..", "declared-checks.json"))
	if err != nil {
		t.Fatal(err)
	}
	var declared []struct {
		ID             string `json:"id"`
		GuardToolCalls []struct {
			Match string `json:"match"`
		} `json:"guardToolCalls"`
	}
	if err := json.Unmarshal(text, &declared); err != nil {
		t.Fatal(err)
	}
	var guard *regexp.Regexp
	for _, d := range declared {
		if d.ID == "version-history-word-cap" {
			guard = regexp.MustCompile("(?m)" + strings.TrimSuffix(strings.TrimPrefix(d.GuardToolCalls[0].Match, "/"), "/m"))
		}
	}
	if guard == nil {
		t.Fatal("version-history-word-cap is not declared")
	}
	line := func(n int) string { return "Version-history: " + strings.TrimSpace(strings.Repeat("word ", n)) }
	over, within := line(vhMaxWords+1), line(vhMaxWords)
	for _, command := range []string{
		"git commit -F - <<'E'\nFix\n\n" + over + "\nE",
		"git commit -m \"Fix\" -m \"" + over + "\"",
		"git commit -m 'Fix' -m 'Version-history: The viewer's (?) (this) \"says" + strings.Repeat(" word", vhMaxWords-4) + "'",
	} {
		if !guard.MatchString(command) {
			t.Errorf("not found: %s", command)
		}
	}
	for _, command := range []string{
		"git commit -F - <<'E'\nFix\n\n" + within + "\n\nRefs #1\nE",
		"git commit -m \"" + within + "\" && git push origin HEAD",
		"git commit -m '" + within + "'; git push origin HEAD",
		"git commit -m \"" + within + " (tips 6, 34)\"",
		"git commit -m \"Fix\n\nVersion-history: none\n\nRefs #1\"",
	} {
		if guard.MatchString(command) {
			t.Errorf("found: %s", command)
		}
	}
}

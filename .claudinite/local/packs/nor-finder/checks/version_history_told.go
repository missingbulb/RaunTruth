package checks

import (
	"regexp"
	"strconv"
	"strings"

	"claudinite.com/checksdk"
)

// A change that alters what a user of the page sees tells it in its own Version-history line, which the site build
// reads off the squash; one that tells nothing is missing from the history for good. Work not yet committed is part
// of the change, so it owes the line the commit carrying it will hold. The history is the shell's: a change inside one
// study is not told, and a line names no study. A change adding a tip of the empty viewer names it at the line's end, so
// the history links to it.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "version-history-told",
		Tags:   []string{"work"},
		OnFail: "block",
		Since:  "2026-11-04",
		Why:    "the version history is told by the change itself, so a page change that tells nothing is missing from it for good",
		Run:    versionHistoryTold,
	})
}

// what every user of the page sees: the shell's page
var pageFile = regexp.MustCompile(`^web/`)

const vhMaxWords = 20

// the tips that teach the change, named at the line's end: a link in the history, not words a user reads
var vhTips = regexp.MustCompile(`\s*\(tips? \d+(?:,\s*\d+)*\)\s*$`)
var vhTipNumber = regexp.MustCompile(`\d+`)

// a tip of the page, as addTips lists it beside its feature
var pageTip = regexp.MustCompile(`\{ n: (\d+),`)

// the page's tips the change adds: a number its changed script files list now and listed nowhere at the merge base,
// so a tip moved from one file to another is not new
func tipsAdded(repo checksdk.Repo) []string {
	var files []string
	for _, f := range repo.ChangedFiles() {
		if pageFile.MatchString(f) && strings.HasSuffix(f, ".js") {
			files = append(files, f)
		}
	}
	before := map[string]bool{}
	// a moved file's tips were at its old path
	for _, f := range append(repo.Deleted(), files...) {
		was, _ := repo.ReadBase(f)
		for _, m := range pageTip.FindAllStringSubmatch(was, -1) {
			before[m[1]] = true
		}
	}
	var out []string
	for _, f := range files {
		now, _ := repo.Read(f)
		for _, m := range pageTip.FindAllStringSubmatch(now, -1) {
			if !before[m[1]] {
				out = append(out, m[1])
				before[m[1]] = true
			}
		}
	}
	return out
}

func versionHistoryTold(repo checksdk.Repo) []checksdk.Finding {
	// the last line is the one the squash keeps
	var last *string
	for _, msg := range oldestFirst(repo) {
		if m := vhLine.FindAllStringSubmatch(msg, -1); m != nil {
			last = &m[len(m)-1][1]
		}
	}
	if last == nil {
		for _, f := range repo.ChangedFiles() {
			if pageFile.MatchString(f) {
				return []checksdk.Finding{{
					Sentence: f + " changes what a user of the page sees, and no commit of the change tells it",
					Fix:      "end a commit message with a line \"Version-history: <at most 20 words a user reads>\", or \"Version-history: none\" (the writing-version-history skill)",
				}}
			}
		}
		return nil
	}
	if added := tipsAdded(repo); len(added) > 0 {
		named := map[string]bool{}
		if m := vhTips.FindString(*last); m != "" {
			for _, n := range vhTipNumber.FindAllString(m, -1) {
				named[n] = true
			}
		}
		for _, n := range added {
			if !named[n] {
				return []checksdk.Finding{{
					Sentence: "the change adds tip " + n + " of the empty viewer, and its Version-history line does not name it: \"" + *last + "\"",
					Fix:      "end the line with \"(tip " + n + ")\", which links the change to the tip in the version history (the writing-version-history skill)",
				}}
			}
		}
	}
	if strings.EqualFold(*last, "none") {
		return nil
	}
	for _, st := range shStudies(repo, repo.Tracked()) {
		if m := st.matcher.FindString(*last); m != "" {
			return []checksdk.Finding{{
				Sentence: "the Version-history line names the study " + st.id + " (" + m + "): \"" + *last + "\"",
				Fix:      "tell only what changed for every study's users, or say \"Version-history: none\" for a change inside one study",
			}}
		}
	}
	if n := len(strings.Fields(vhTips.ReplaceAllString(*last, ""))); n > vhMaxWords {
		return []checksdk.Finding{{
			Sentence: "the Version-history line is " + strconv.Itoa(n) + " words, past the " + strconv.Itoa(vhMaxWords) + " a user reads: \"" + *last + "\"",
			Fix:      "add a commit whose Version-history line says it in fewer words; the last line is the one kept",
		}}
	}
	return nil
}

// the change's messages, oldest first: the engine does not say the order of its messages, only that its commits (merges
// left out) are oldest first, so the messages are turned round when the commits they name run newest first
func oldestFirst(repo checksdk.Repo) []string {
	msgs := repo.CommitMessages()
	at := map[string]int{}
	for i, c := range repo.BranchCommits() {
		at[c.Subject] = i
	}
	var seen []int
	for _, m := range msgs {
		if i, ok := at[strings.TrimSpace(strings.SplitN(m, "\n", 2)[0])]; ok {
			seen = append(seen, i)
		}
	}
	if len(seen) < 2 || seen[0] < seen[len(seen)-1] {
		return msgs
	}
	out := make([]string, len(msgs))
	for i, m := range msgs {
		out[len(msgs)-1-i] = m
	}
	return out
}

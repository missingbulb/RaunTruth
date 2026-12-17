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
// study is not told, and a line names no study.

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
	if n := len(strings.Fields(*last)); n > vhMaxWords {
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

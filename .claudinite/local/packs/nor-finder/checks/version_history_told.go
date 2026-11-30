package checks

import (
	"regexp"
	"strconv"
	"strings"

	"claudinite.com/checksdk"
)

// A change that alters what a user of the page sees tells it in its own Version-history line, which the site build
// reads off the squash; one that tells nothing is missing from the history for good. Work not yet committed is part
// of the change, so it owes the line the commit carrying it will hold.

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

// what a user of the page sees: the shell's page and each study's
var pageFile = regexp.MustCompile(`^(web|studies/[^/]+/web)/`)

const vhMaxWords = 20

func versionHistoryTold(repo checksdk.Repo) []checksdk.Finding {
	// the last line is the one the squash keeps
	var last *string
	for _, msg := range repo.CommitMessages() {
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
	if n := len(strings.Fields(*last)); n > vhMaxWords {
		return []checksdk.Finding{{
			Sentence: "the Version-history line is " + strconv.Itoa(n) + " words, past the " + strconv.Itoa(vhMaxWords) + " a user reads: \"" + *last + "\"",
			Fix:      "add a commit whose Version-history line says it in fewer words; the last line is the one kept",
		}}
	}
	return nil
}

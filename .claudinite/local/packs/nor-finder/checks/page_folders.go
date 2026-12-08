package checks

import (
	"path"
	"regexp"
	"strings"

	"claudinite.com/checksdk"
)

// The study page (web/study/) and Study Management (web/study-management/) share only what web/shared/ holds; an
// import from one into the other ties the pages together where neither can change alone. The crossings still to
// be untangled are listed, one "from -> to" a line, in the pack's page-folder-crossings.txt; a listed crossing the
// code no longer makes is a finding too, so the list only shrinks.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "page-folders-apart",
		Tags:   []string{"world"},
		OnFail: "block",
		Since:  "2026-12-08",
		Why:    "an import between the study page and Study Management ties the two pages together where web/shared/ should stand between them",
		Run:    pageFoldersApart,
	})
}

const pfCrossings = ".claudinite/local/packs/nor-finder/page-folder-crossings.txt"

var (
	pfFolders = []string{"web/study/", "web/study-management/"}
	pfImport  = regexp.MustCompile(`(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"](\.{1,2}/[^'"]+)['"]`)
)

func pfFolder(rel string) string {
	for _, f := range pfFolders {
		if strings.HasPrefix(rel, f) {
			return f
		}
	}
	return ""
}

func pageFoldersApart(repo checksdk.Repo) []checksdk.Finding {
	allowed, line := map[string]int{}, 0
	if text, ok := repo.Read(pfCrossings); ok {
		for _, l := range strings.Split(text, "\n") {
			line++
			if l = strings.TrimSpace(l); l != "" && !strings.HasPrefix(l, "#") {
				allowed[strings.Join(strings.Fields(l), " ")] = line
			}
		}
	}
	var out []checksdk.Finding
	made := map[string]bool{}
	for _, rel := range repo.Tracked() {
		from := pfFolder(rel)
		if from == "" || !strings.HasSuffix(rel, ".js") {
			continue
		}
		text, ok := repo.Read(rel)
		if !ok {
			continue
		}
		for n, l := range strings.Split(checksdk.StripComments(text), "\n") {
			for _, m := range pfImport.FindAllStringSubmatch(l, -1) {
				to := path.Join(path.Dir(rel), m[1])
				if into := pfFolder(to); into == "" || into == from {
					continue
				}
				key := rel + " -> " + to
				made[key] = true
				if _, ok := allowed[key]; !ok {
					out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
						Sentence: rel + " imports " + to + " across the study page and Study Management",
						Fix:      "move what both need into web/shared/, or import it there; never add the crossing to " + pfCrossings})
				}
			}
		}
	}
	for key, n := range allowed {
		if !made[key] {
			out = append(out, checksdk.Finding{Path: pfCrossings, Line: n,
				Sentence: "the listed crossing " + key + " is no longer made",
				Fix:      "take its line out of " + pfCrossings})
		}
	}
	return out
}

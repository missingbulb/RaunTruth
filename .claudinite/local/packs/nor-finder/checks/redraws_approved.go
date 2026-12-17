package checks

import (
	"regexp"
	"strings"

	"claudinite.com/checksdk"
)

// A container the page marks data-redraws is one the no-rebuild guard of the page tests lets the page draw anew
// (req/shell/rendering/no-rebuild). Each mark names itself, data-redraws="<name>", and each name stands in the pack's
// redraws-approved.txt, one "<name>: <why it must be drawn anew> (approved by the owner on <date>, <where>)" a line,
// so every way out of the guard is one the owner said yes to, and their count is the list's length. A mark the list
// does not name, a mark whose name is not written out, a line saying no approval and a line no mark uses any more are
// findings.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "redraws-approved",
		Tags:   []string{"world"},
		OnFail: "block",
		Since:  "2026-12-14",
		Why:    "data-redraws lets a part of the page past the guard that fails every page test on a needless rebuild, so each use is one the owner approved, listed where it can be counted",
		Run:    redrawsApproved,
	})
}

const rdLedger = ".claudinite/local/packs/nor-finder/redraws-approved.txt"

var (
	rdFiles = regexp.MustCompile(`^(web|studies/[^/]+/web)/.*\.(m?js|html)$`)
	rdAny   = regexp.MustCompile(`data-redraws\b|dataset\.redraws\b`)
	rdNamed = regexp.MustCompile(`data-redraws\s*=\s*\\?["']([a-z0-9][a-z0-9-]*)\\?["']|dataset\.redraws\s*=\s*["']([a-z0-9][a-z0-9-]*)["']|setAttribute\(\s*["']data-redraws["']\s*,\s*["']([a-z0-9][a-z0-9-]*)["']`)
	rdEntry = regexp.MustCompile(`^([a-z0-9][a-z0-9-]*):\s+\S.*\(approved by the owner on \d{4}-\d{2}-\d{2}, [^)]+\)\s*$`)
)

func redrawsApproved(repo checksdk.Repo) []checksdk.Finding {
	var out []checksdk.Finding
	listed := map[string]int{}
	if text, ok := repo.Read(rdLedger); ok {
		for n, l := range strings.Split(text, "\n") {
			if l = strings.TrimSpace(l); l == "" || strings.HasPrefix(l, "#") {
				continue
			}
			m := rdEntry.FindStringSubmatch(l)
			if m == nil {
				out = append(out, checksdk.Finding{Path: rdLedger, Line: n + 1,
					Sentence: "a line of " + rdLedger + " does not say its name, why, and when and where the owner approved it",
					Fix:      "write it as \"<name>: <why it must be drawn anew> (approved by the owner on <date>, <where>)\", from the owner's own answer"})
				continue
			}
			listed[m[1]] = n + 1
		}
	}
	used := map[string]bool{}
	for _, rel := range repo.Tracked() {
		if !rdFiles.MatchString(rel) || strings.HasPrefix(rel, "web/vendor/") {
			continue
		}
		text, ok := repo.Read(rel)
		if !ok {
			continue
		}
		if !strings.HasSuffix(rel, ".html") {
			text = checksdk.StripComments(text)
		}
		for n, l := range strings.Split(text, "\n") {
			marks := len(rdAny.FindAllStringIndex(l, -1))
			named := rdNamed.FindAllStringSubmatch(l, -1)
			for _, m := range named {
				name := m[1] + m[2] + m[3]
				used[name] = true
				if _, ok := listed[name]; !ok {
					out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
						Sentence: rel + " marks a part data-redraws=\"" + name + "\", which " + rdLedger + " does not name",
						Fix:      "draw the part with redraw (web/base/redrawn.js) so nothing is rebuilt; only where it must be drawn anew, ask the owner, and list it once they approve"})
				}
			}
			if marks > len(named) {
				out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
					Sentence: rel + " marks a part data-redraws with no name written out",
					Fix:      "write the mark as data-redraws=\"<name>\", the name its line in " + rdLedger + " gives"})
			}
		}
	}
	for name, n := range listed {
		if !used[name] {
			out = append(out, checksdk.Finding{Path: rdLedger, Line: n,
				Sentence: "the listed redraw " + name + " is marked nowhere",
				Fix:      "take its line out of " + rdLedger})
		}
	}
	return out
}

package checks

import (
	"regexp"
	"strconv"
	"strings"

	"claudinite.com/checksdk"
)

// trusted(text) in web/base/dom.js is the one way page code puts markup on the page that html`…` did not escape
// (req/shell/rendering/outside-text). Each call stands in the pack's trusted-markup.txt, one
// "<path>: <what markup, and why it is the page's own> (approved by the owner on <date>, <where>)" a line per call, so
// every exception is one the owner said yes to and their count is the list's length. A call its file's lines do not
// cover, a call in a study, trusted taken under another name, a line saying no approval and a line no call uses any
// more are findings.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "trusted-markup-listed",
		Tags:   []string{"world"},
		OnFail: "block",
		Since:  "2026-12-17",
		Why:    "trusted() puts markup on the page unescaped, so each call is one the owner approved, listed where it can be counted",
		Run:    trustedMarkupListed,
	})
}

const tmLedger = ".claudinite/local/packs/nor-finder/trusted-markup.txt"

var (
	tmFiles = regexp.MustCompile(`^(web|studies/[^/]+/web)/.*\.(m?js|html)$`)
	tmCall  = regexp.MustCompile(`\btrusted\s*\(`)
	tmAlias = regexp.MustCompile(`\btrusted\s+as\b|\btrusted\s*:\s*\w[^=]*}\s*=[^=>]|=\s*trusted\s*([,;)]|$)`)
	tmEntry = regexp.MustCompile(`^((?:web|studies)/\S+\.m?js):\s+\S.*\(approved by the owner on \d{4}-\d{2}-\d{2}, [^)]+\)\s*$`)
)

func trustedMarkupListed(repo checksdk.Repo) []checksdk.Finding {
	var out []checksdk.Finding
	listed := map[string][]int{}
	if text, ok := repo.Read(tmLedger); ok {
		for n, l := range strings.Split(text, "\n") {
			if l = strings.TrimSpace(l); l == "" || strings.HasPrefix(l, "#") {
				continue
			}
			m := tmEntry.FindStringSubmatch(l)
			if m == nil {
				out = append(out, checksdk.Finding{Path: tmLedger, Line: n + 1,
					Sentence: "a line of " + tmLedger + " does not say its file, what markup and why, and when and where the owner approved it",
					Fix:      "write it as \"<path>: <what markup, and why it is the page's own> (approved by the owner on <date>, <where>)\", from the owner's own answer"})
				continue
			}
			listed[m[1]] = append(listed[m[1]], n+1)
		}
	}
	calls := map[string]int{}
	for _, rel := range repo.Tracked() {
		if !tmFiles.MatchString(rel) || strings.HasPrefix(rel, "web/vendor/") || rel == "web/base/dom.js" {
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
			if tmAlias.MatchString(l) {
				out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
					Sentence: rel + " takes trusted under another name, where its calls go uncounted",
					Fix:      "call trusted by its own name"})
			}
			for range tmCall.FindAllStringIndex(l, -1) {
				calls[rel]++
				if strings.HasPrefix(rel, "studies/") {
					out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
						Sentence: rel + " puts markup on the page unescaped; a study's markup comes from shell.html alone",
						Fix:      "write it with shell.html`…`, whose values are escaped for where they stand"})
				} else if calls[rel] > len(listed[rel]) {
					out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
						Sentence: rel + " calls trusted() " + strconv.Itoa(calls[rel]) + " times, and " + tmLedger + " lists " + strconv.Itoa(len(listed[rel])),
						Fix:      "write the markup with html`…`, or build the nodes; only where markup must pass unescaped, ask the owner, and list it once they approve"})
				}
			}
		}
	}
	for path, lines := range listed {
		for _, n := range lines[min(calls[path], len(lines)):] {
			out = append(out, checksdk.Finding{Path: tmLedger, Line: n,
				Sentence: "a listed trusted() call in " + path + " is made nowhere",
				Fix:      "take its line out of " + tmLedger})
		}
	}
	return out
}

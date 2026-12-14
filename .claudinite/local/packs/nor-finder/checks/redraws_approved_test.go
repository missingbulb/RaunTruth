package checks

import (
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"testing"

	"claudinite.com/checksdk"
)

func redrawsFindings(t *testing.T, files map[string]string) []string {
	t.Helper()
	root := t.TempDir()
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
	var out []string
	for _, f := range redrawsApproved((&checksdk.Fake{Tracked: tracked}).Repo(root)) {
		out = append(out, f.Path+":"+strconv.Itoa(f.Line)+" "+f.Sentence)
	}
	sort.Strings(out)
	return out
}

const approvedLine = "acme-list: each row is a canvas drawn anew (approved by the owner on 2026-12-14, missingbulb/RaunTruth#1)\n"

func TestAMarkTheLedgerDoesNotNameIsFoundInScriptAndMarkup(t *testing.T) {
	got := redrawsFindings(t, map[string]string{
		rdLedger:                         "# header\n",
		"web/study/list.js":              "box.dataset.redraws = \"acme-list\";\n",
		"web/index.html":                 "<div id=\"x\" data-redraws=\"acme-markup\"></div>\n",
		"studies/acme/web/part/part.js":  "el.setAttribute(\"data-redraws\", \"acme-part\");\n",
		"web/study/comment.js":           "// box.dataset.redraws = \"acme-commented\";\n",
		"web/vendor/lib.js":              "x.dataset.redraws = \"acme-vendor\";\n",
		"web-tests/acme_driver.mjs":      "x.dataset.redraws = \"acme-test\";\n",
	})
	want(t, got,
		`^studies/acme/web/part/part\.js:1 .*acme-part`,
		`^web/index\.html:1 .*acme-markup`,
		`^web/study/list\.js:1 .*acme-list`,
	)
}

func TestAMarkTheLedgerApprovesIsSilentAndAnEntryNothingUsesIsFound(t *testing.T) {
	got := redrawsFindings(t, map[string]string{
		rdLedger:            "# header\n" + approvedLine + "acme-gone: no longer drawn (approved by the owner on 2026-12-01, missingbulb/RaunTruth#2)\n",
		"web/study/list.js": "box.dataset.redraws = \"acme-list\";\n",
	})
	want(t, got, `^\.claudinite/local/packs/nor-finder/redraws-approved\.txt:3 .*acme-gone`)
}

func TestAMarkWithNoNameWrittenOutIsFound(t *testing.T) {
	got := redrawsFindings(t, map[string]string{
		rdLedger:            "# header\n" + approvedLine,
		"web/study/list.js": "box.dataset.redraws = \"acme-list\";\nother.dataset.redraws = name;\nhtml = `<div data-redraws>`;\n",
	})
	want(t, got, `^web/study/list\.js:2 `, `^web/study/list\.js:3 `)
}

func TestALedgerLineThatSaysNoApprovalIsFound(t *testing.T) {
	got := redrawsFindings(t, map[string]string{
		rdLedger:            "# header\nacme-list: each row is a canvas drawn anew\n",
		"web/study/list.js": "box.dataset.redraws = \"acme-list\";\n",
	})
	want(t, got, `^\.claudinite/local/packs/nor-finder/redraws-approved\.txt:2 .*owner`, `^web/study/list\.js:1 .*acme-list`)
}

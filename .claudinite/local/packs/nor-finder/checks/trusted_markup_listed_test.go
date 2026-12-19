package checks

import (
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"testing"

	"claudinite.com/checksdk"
)

func trustedFindings(t *testing.T, files map[string]string) []string {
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
	for _, f := range trustedMarkupListed((&checksdk.Fake{Tracked: tracked}).Repo(root)) {
		out = append(out, f.Path+":"+strconv.Itoa(f.Line)+" "+f.Sentence)
	}
	sort.Strings(out)
	return out
}

const trustedLine = "web/study/acme.js: the acme panels file, the deploy's own (approved by the owner on 2026-12-17, missingbulb/RaunTruth#1)\n"

func TestACallItsFileLinesDoNotCoverACallInAStudyAndARenameAreFound(t *testing.T) {
	got := trustedFindings(t, map[string]string{
		tmLedger:                        "# header\n" + trustedLine,
		"web/study/acme.js":             "a(trusted(x));\nb(trusted (y));\n",
		"web/shell/acme.js":             "setHTML(box, trusted(text));\n",
		"studies/acme/web/part/part.js": "shell.setHTML(box, shell.trusted(text));\n",
		"web/study/rename.js":           "import { trusted as t } from \"../base/dom.js\";\nconst { trusted: u } = dom;\n",
		"web/base/dom.js":               "export function trusted(text) { return trusted(text); }\n",
		"web/study/comment.js":          "// trusted(x) would put it on the page\n",
		"web/study/option.js":           "remote.image(id, { sha, trusted: recent, path });\nf({ trusted: true }).then(g);\n",
		"web/vendor/lib.js":             "trusted(x);\n",
		"web-tests/acme_driver.mjs":     "trusted(x);\n",
	})
	want(t, got,
		`^studies/acme/web/part/part\.js:1 .*shell\.html`,
		`^web/shell/acme\.js:1 .*1 times.* lists 0`,
		`^web/study/acme\.js:2 .*2 times.* lists 1`,
		`^web/study/rename\.js:1 .*another name`,
		`^web/study/rename\.js:2 .*another name`,
	)
}

func TestListedCallsAreSilentAndALineNoCallUsesOrNoApprovalIsFound(t *testing.T) {
	got := trustedFindings(t, map[string]string{
		tmLedger: "# header\n" + trustedLine + trustedLine + "web/study/gone.js: a file since rewritten (approved by the owner on 2026-12-01, missingbulb/RaunTruth#2)\n" +
			"web/study/acme.js: no approval said\n",
		"web/study/acme.js": "const m = trusted(x);\n",
	})
	want(t, got,
		`^\.claudinite/local/packs/nor-finder/trusted-markup\.txt:3 .*web/study/acme\.js is made nowhere`,
		`^\.claudinite/local/packs/nor-finder/trusted-markup\.txt:4 .*web/study/gone\.js is made nowhere`,
		`^\.claudinite/local/packs/nor-finder/trusted-markup\.txt:5 .*does not say`,
	)
}

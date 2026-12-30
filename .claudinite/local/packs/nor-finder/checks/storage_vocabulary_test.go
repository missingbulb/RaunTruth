package checks

import (
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"testing"

	"claudinite.com/checksdk"
)

func storageVocabularyFindings(t *testing.T, files map[string]string) []string {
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
	for _, f := range storageVocabulary((&checksdk.Fake{Tracked: tracked}).Repo(root)) {
		out = append(out, f.Path+":"+strconv.Itoa(f.Line)+" "+f.Sentence)
	}
	sort.Strings(out)
	return out
}

const acmeVocabulary = `{"home": ["web/storage/acme.js"], "idioms": ["acmeCursor", "acme\\.example"]}`

func TestAnIdiomOutsideItsHomeIsFoundInEveryKindOfPageFileCommentsIncluded(t *testing.T) {
	want(t, storageVocabularyFindings(t, map[string]string{
		svDir + "acme.json":          acmeVocabulary,
		"web/shell/list.js":          "export const a = 1;\n// asks on by acmeCursor\n",
		"web/index.html":             "<a href=\"https://acme.example/\">\n",
		"studies/x/web/x.js":         "const u = \"https://acme.example/f\";\n",
		"web/study/contract.d.ts":    "type C = { acmeCursor: string };\n",
		"web/storage/study_map.json": "{\"acmeCursor\": 1}\n",
	}),
		`^studies/x/web/x\.js:1 .*acme\.example.*acme's alone`,
		`^web/index\.html:1 .*acme\.example`,
		`^web/shell/list\.js:2 .*acmeCursor`,
		`^web/storage/study_map\.json:1 .*acmeCursor`,
		`^web/study/contract\.d\.ts:1 .*acmeCursor`,
	)
}

func TestItsHomeTheSitesOwnPagesVendoredCodeAndTestsMayHoldIt(t *testing.T) {
	want(t, storageVocabularyFindings(t, map[string]string{
		svDir + "acme.json":      acmeVocabulary,
		"web/storage/acme.js":    "const u = \"https://acme.example/\";\n",
		"web/www/privacy.html":   "acme.example\n",
		"web/vendor/lib.js":      "acmeCursor\n",
		"web-tests/a_driver.mjs": "acmeCursor\n",
	}))
}

func TestAListedStorageCrossingPassesAndOneNoLongerMadeIsFound(t *testing.T) {
	want(t, storageVocabularyFindings(t, map[string]string{
		svDir + "acme.json": acmeVocabulary,
		svCrossings:         "# why\nweb/shell/list.js : acmeCursor\nweb/shell/gone.js : acmeCursor\n",
		"web/shell/list.js": "acmeCursor\n",
	}), `^\S+crossings\.txt:3 .*web/shell/gone\.js : acmeCursor`)
}

func TestAVocabularyThatHoldsNothingInIsFound(t *testing.T) {
	want(t, storageVocabularyFindings(t, map[string]string{
		svDir + "bad.json":   "{",
		svDir + "empty.json": `{"home": ["web/a.js"], "idioms": []}`,
		svDir + "regex.json": `{"home": ["web/a.js"], "idioms": ["("]}`,
	}), `bad\.json:0`, `empty\.json:0`, `regex\.json:0 .*idiom \(`)
}

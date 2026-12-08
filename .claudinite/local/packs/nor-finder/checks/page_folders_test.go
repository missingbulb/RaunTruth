package checks

import (
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"testing"

	"claudinite.com/checksdk"
)

func pageFolderFindings(t *testing.T, files map[string]string) []string {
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
	for _, f := range pageFoldersApart((&checksdk.Fake{Tracked: tracked}).Repo(root)) {
		out = append(out, f.Path+":"+strconv.Itoa(f.Line)+" "+f.Sentence)
	}
	sort.Strings(out)
	return out
}

func TestAnImportBetweenTheTwoPagesIsFoundEitherWay(t *testing.T) {
	got := pageFolderFindings(t, map[string]string{
		"web/study/viewer.js":           "import { a } from \"../study-management/batch.js\";\nexport const v = 1;\n",
		"web/study-management/setup.js": "import { v } from \"../study/viewer.js\";\nconst m = await import(\"../study/lazy.js\");\n",
	})
	want(t, got,
		`^web/study-management/setup\.js:1 .*web/study/viewer\.js`,
		`^web/study-management/setup\.js:2 .*web/study/lazy\.js`,
		`^web/study/viewer\.js:1 .*web/study-management/batch\.js`,
	)
}

func TestImportsThroughSharedWithinAFolderAndInCommentsAreNot(t *testing.T) {
	got := pageFolderFindings(t, map[string]string{
		"web/study/viewer.js":           "import { s } from \"../shared/drive.js\";\nimport { o } from \"./other.js\";\n// from \"../study-management/x.js\"\n",
		"web/study-management/setup.js": "import { s } from \"../shared/drive.js\";\n",
		"web/shared/drive.js":           "import { p } from \"../study/pending.js\";\n",
	})
	want(t, got)
}

func TestAListedCrossingPassesAndOneNoLongerMadeIsFound(t *testing.T) {
	got := pageFolderFindings(t, map[string]string{
		pfCrossings:                     "# still to untangle\nweb/study-management/setup.js -> web/study/shell.js\nweb/study-management/gone.js -> web/study/pending.js\n",
		"web/study-management/setup.js": "import { boot } from \"../study/shell.js\";\n",
	})
	want(t, got, `^\.claudinite/local/packs/nor-finder/page-folder-crossings\.txt:3 .*gone\.js -> web/study/pending\.js.*no longer made`)
}

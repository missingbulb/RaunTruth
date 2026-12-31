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

func TestImportsDownTheLayersWithinAFolderAndInCommentsAreNot(t *testing.T) {
	got := pageFolderFindings(t, map[string]string{
		"web/study/frame.js":            "import { b } from \"../sandbox/realm.js\";\n",
		"web/sandbox/realm.js":          "import { p } from \"../base/pending.js\";\nimport { r } from \"../models/replay.js\";\n",
		"web/models/replay.js":          "export const r = 1;\n",
		"web/study/viewer.js":           "import { s } from \"../storage/files.js\";\nimport { o } from \"./image/other.js\";\n// from \"../study-management/x.js\"\n",
		"web/study/image/other.js":      "import { h } from \"../../shell/header.js\";\nimport { v } from \"../shell.js\";\n",
		"web/study-management/setup.js": "import { s } from \"../storage/files.js\";\nimport { m } from \"../models/lock.js\";\n",
		"web/shell/header.js":           "import { d } from \"../storage/files.js\";\nimport { m } from \"../models/lock.js\";\nimport { p } from \"../base/pending.js\";\n",
		"web/storage/files.js":          "import { p } from \"../base/pending.js\";\nimport { t } from \"../formats/tiff_file.js\";\n",
		"web/models/lock.js":            "import { t } from \"../formats/tiff_file.js\";\n",
		"web/formats/tiff_file.js":      "import { c } from \"./tiff_codecs.js\";\n",
		"web/base/pending.js":           "// import { d } from \"../storage/files.js\";\n",
		"web/python_worker.js":                 "import { t } from \"./formats/tiff_file.js\";\nimport { b } from \"./study/bridge.js\";\n",
	})
	want(t, got)
}

func TestAnImportUpTheLayersIsFound(t *testing.T) {
	got := pageFolderFindings(t, map[string]string{
		"web/base/pending.js":      "import { d } from \"../storage/files.js\";\nimport { c } from \"../config.js\";\n",
		"web/formats/tiff_file.js": "import { p } from \"../base/pending.js\";\n",
		"web/storage/files.js":     "const m = await import(\"../models/lock.js\");\n",
		"web/models/lock.js":       "import { p } from \"../base/pending.js\";\n",
		"web/shell/header.js":      "import { v } from \"../study/image/viewer2d.js\";\nimport { s } from \"../study-management/setup.js\";\n",
	})
	want(t, got,
		`^web/base/pending\.js:1 .*web/storage/files\.js.*web/base/ may not reach`,
		`^web/base/pending\.js:2 .*web/config\.js.*web/base/ may not reach`,
		`^web/formats/tiff_file\.js:1 .*web/base/pending\.js.*web/formats/ may not reach`,
		`^web/models/lock\.js:1 .*web/base/pending\.js.*web/models/ may not reach`,
		`^web/shell/header\.js:1 .*web/study/image/viewer2d\.js.*web/shell/ may not reach`,
		`^web/shell/header\.js:2 .*web/study-management/setup\.js.*web/shell/ may not reach`,
		`^web/storage/files\.js:1 .*web/models/lock\.js.*web/storage/ may not reach`,
	)
}

func TestAScriptInAFolderTheLayeringDoesNotNameIsFound(t *testing.T) {
	got := pageFolderFindings(t, map[string]string{
		"web/helpers/drive.js":   "export const d = 1;\n",
		"web/sw.js":              "self.addEventListener(\"fetch\", () => {});\n",
		"web/guide-shots/a.json": "{}\n",
		"studies/x/web/x.js":     "import { d } from \"../../../web/helpers/drive.js\";\n",
	})
	want(t, got, `^web/helpers/drive\.js:0 .*sits in a folder under web/ the layering does not name`)
}

func TestAListedCrossingPassesAndOneNoLongerMadeIsFound(t *testing.T) {
	got := pageFolderFindings(t, map[string]string{
		pfCrossings:                     "# still to untangle\nweb/study-management/setup.js -> web/study/shell.js\nweb/study-management/gone.js -> web/study/pending.js\n",
		"web/study-management/setup.js": "import { boot } from \"../study/shell.js\";\n",
	})
	want(t, got, `^\.claudinite/local/packs/nor-finder/page-folder-crossings\.txt:3 .*gone\.js -> web/study/pending\.js.*no longer made`)
}

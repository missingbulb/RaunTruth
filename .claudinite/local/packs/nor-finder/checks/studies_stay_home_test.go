package checks

import (
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strconv"
	"testing"

	"claudinite.com/checksdk"
)

func studiesHomeFindings(t *testing.T, files map[string]string) []string {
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
	for _, f := range studiesStayHome((&checksdk.Fake{Tracked: tracked}).Repo(root)) {
		out = append(out, f.Path+":"+strconv.Itoa(f.Line))
	}
	sort.Strings(out)
	return out
}

// two studies, one titled in ordinary words and one with a coined name, and the default the page opens on
func homeWorld(more map[string]string) map[string]string {
	files := map[string]string{
		"web/study/shell.js":              "const DEFAULT_STUDY = \"plain\";\n",
		"studies/plain/study.json":        "{\"title\": \"Plain Viewer\"}\n",
		"studies/acme/study.json":         "{\"title\": \"Acme Counter\"}\n",
		"studies/zet/study.json":          "{\"title\": \"ZeT Finder\"}\n",
		"studies/acme/web/acme.js":        "// Acme Counter, studies/acme/, req/acme/model, ZeT's neighbour\n",
		"studies/zet/docs/notes.md":       "ZeT counts what Acme's sister study does\n",
		"web/shell/clean.js":              "// a study's page module; the acme of design, acme counters\n",
		".claudinite/shared/packs/x/a.md": "studies/acme/ and ZeT Finder\n",
	}
	for k, v := range more {
		files[k] = v
	}
	return files
}

func TestAStudyIsNamedOnlyAtHome(t *testing.T) {
	got := studiesHomeFindings(t, homeWorld(map[string]string{
		"web/a.js":        "x\nconst s = \"acme\";\n",
		"docs/b.md":       "see studies/zet/docs\nthe Acme Counter page\nreq/acme/model/run\n",
		"README.md":       "ZeT opens; the Plain Viewer and studies/plain/ are the shell's\n",
		"web-tests/c.mjs": "await opens('zet/web/x')\n",
	}))
	want := []string{"README.md:1", "docs/b.md:1", "docs/b.md:2", "docs/b.md:3", "studies/acme/web/acme.js:1",
		"studies/zet/docs/notes.md:1", "web-tests/c.mjs:1", "web/a.js:2"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func TestAnOrdinaryShortNameCountsOnlyAsAPossessive(t *testing.T) {
	got := studiesHomeFindings(t, homeWorld(map[string]string{
		"docs/a.md": "Acme is a word\nAcme's layer\n",
		"docs/b.md": "Zet is not the coined name\n",
	}))
	want := []string{"docs/a.md:2", "studies/acme/web/acme.js:1", "studies/zet/docs/notes.md:1"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func TestAHeldOutFileIsAllowedUntilItNamesNoStudy(t *testing.T) {
	got := studiesHomeFindings(t, homeWorld(map[string]string{
		shHoldouts: "# files\nstudies/acme/web/acme.js\nstudies/zet/docs/notes.md\nweb/shell/clean.js\n",
	}))
	want := []string{shHoldouts + ":4"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

// inside a study, another's id is as likely a word of its own vocabulary, and an all-capitals short name is an acronym
// anywhere; a path, a requirement, a title, a possessive or a coined name still names it
func TestInsideAStudyOnlyAReferenceNamesAnother(t *testing.T) {
	got := studiesHomeFindings(t, homeWorld(map[string]string{
		"studies/qxr/study.json":    "{\"title\": \"QXR Leakage\"}\n",
		"studies/acme/web/acme.js":  "const parts = {'zet': 1}; // the QXR of the tissue\nas ZeT does\n",
		"studies/zet/docs/notes.md": "as QXR's, never as Acme's\nthe Acme Counter's walk\nreq/acme/truth/order\n",
		"docs/a.md":                 "a QXR in the tissue\n",
	}))
	want := []string{"studies/acme/web/acme.js:2", "studies/zet/docs/notes.md:1", "studies/zet/docs/notes.md:1", "studies/zet/docs/notes.md:2", "studies/zet/docs/notes.md:3"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

// a pack is the repo's, whatever its name; its provenance is history, which quotes what was decided as it was said
func TestNoPackIsAStudysHomeButItsHistoryMayNameOne(t *testing.T) {
	got := studiesHomeFindings(t, homeWorld(map[string]string{
		".claudinite/local/packs/acme-study/RULES.md":          "studies/acme/ only\n",
		".claudinite/local/packs/repo/provenance/a-rule.md":    "the owner on the Acme Counter's walk\n",
		".claudinite/local/packs/repo/skills/a-skill/SKILL.md": "ZeT's walk\n",
	}))
	want := []string{".claudinite/local/packs/acme-study/RULES.md:1", ".claudinite/local/packs/repo/skills/a-skill/SKILL.md:1",
		"studies/acme/web/acme.js:1", "studies/zet/docs/notes.md:1"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

package checks

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"claudinite.com/checksdk"
)

// a change as the engine reports it: each file's text at the base and now, its added and removed lines between
type change struct {
	base, now map[string]string
	messages  []string
}

func (c change) repo(t *testing.T) checksdk.Repo {
	t.Helper()
	root := t.TempDir()
	f := &checksdk.Fake{Base: map[string]string{}, Added: []checksdk.Line{}, Removed: []checksdk.Line{}, Messages: c.messages}
	for rel, text := range c.now {
		p := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
		f.ChangedFiles = append(f.ChangedFiles, rel)
		old, had := c.base[rel]
		if had {
			f.Base[rel] = old
		}
		gone, came := lineDiff(old, text, had)
		for _, l := range gone {
			f.Removed = append(f.Removed, checksdk.Line{Path: rel, Line: l.n, Text: l.text})
		}
		for _, l := range came {
			f.Added = append(f.Added, checksdk.Line{Path: rel, Line: l.n, Text: l.text})
		}
	}
	return f.Repo(root)
}

type numbered struct {
	n    int
	text string
}

// the lines one side holds and the other does not, as a line diff reports them, unchanged lines matched in order
func lineDiff(old, now string, had bool) (gone, came []numbered) {
	a, b := []string{}, strings.Split(now, "\n")
	if had {
		a = strings.Split(old, "\n")
	}
	// longest common subsequence, enough for the small texts here
	lcs := make([][]int, len(a)+1)
	for i := range lcs {
		lcs[i] = make([]int, len(b)+1)
	}
	for i := len(a) - 1; i >= 0; i-- {
		for j := len(b) - 1; j >= 0; j-- {
			if a[i] == b[j] {
				lcs[i][j] = lcs[i+1][j+1] + 1
			} else {
				lcs[i][j] = max(lcs[i+1][j], lcs[i][j+1])
			}
		}
	}
	i, j := 0, 0
	for i < len(a) && j < len(b) {
		switch {
		case a[i] == b[j]:
			i, j = i+1, j+1
		case lcs[i+1][j] >= lcs[i][j+1]:
			gone = append(gone, numbered{i + 1, a[i]})
			i++
		default:
			came = append(came, numbered{j + 1, b[j]})
			j++
		}
	}
	for ; i < len(a); i++ {
		gone = append(gone, numbered{i + 1, a[i]})
	}
	for ; j < len(b); j++ {
		came = append(came, numbered{j + 1, b[j]})
	}
	return gone, came
}

func sentences(fs []checksdk.Finding) []string {
	var out []string
	for _, f := range fs {
		out = append(out, f.Sentence)
	}
	return out
}

func words(n int) string { return strings.TrimSpace(strings.Repeat("word ", n/5+1))[:n] }

func TestALineAddedPastItsLimitIsFound(t *testing.T) {
	c := change{now: map[string]string{
		"web/a.js":         "short\n" + strings.Repeat("x", 1001) + "\n",
		"web/b.js":         strings.Repeat("x", 1000) + "\n",
		"docs/a.md":        "# A\n\n" + words(121) + "\n",
		"docs/b.md":        words(120) + "\n",
		"docs/rows.md":     "| " + words(300) + " |\n",
		"docs/fenced.md":   "```\n" + words(300) + "\n```\n",
		"docs/unbroken.md": "- " + strings.Repeat("u", 300) + "\n",
		"docs/link.md":     "see " + strings.Repeat("u", 300) + "\n",
	}}
	want(t, sentences(longLineAdded(c.repo(t))), `^docs/a\.md:3 `, `^docs/link\.md:1 `, `^web/a\.js:2 `)
}

func TestALongLineInAFileListedOrNotOursOrNotTextIsLeft(t *testing.T) {
	long := strings.Repeat("x", 2000) + "\n"
	c := change{now: map[string]string{
		"web/long-lines-allowed.txt":           "# why each\natom.svg: one path no break shortens\nart/why-not.svg:\n",
		"web/atom.svg":                         long,
		"studies/s/long-lines-allowed.txt":     "web/fixtures/real.json: a value copied whole\n",
		"studies/s/web/fixtures/real.json":     long,
		".claudinite/shared/packs/a/x.json":    long,
		".claudinite/cache/rules.GENERATED.md": long,
		"web/shot.webp":                        "RIFF\x00" + long,
	}}
	want(t, sentences(longLineAdded(c.repo(t))))
	elsewhere := change{now: map[string]string{
		"web/long-lines-allowed.txt": "atom.svg: one path no break shortens\n",
		"site/atom.svg":              long,
		"web/art/why-not.svg":        long,
	}}
	elsewhere.now["web/long-lines-allowed.txt"] += "art/why-not.svg:\n"
	want(t, sentences(longLineAdded(elsewhere.repo(t))), `^site/atom\.svg:1 `, `^web/art/why-not\.svg:1 `)
}

func TestALongLineTheChangeOnlyKeptIsLeft(t *testing.T) {
	old := strings.Repeat("x", 3000) + "\nshort\n"
	c := change{base: map[string]string{"web/a.js": old}, now: map[string]string{"web/a.js": old + "more\n"}}
	want(t, sentences(longLineAdded(c.repo(t))))
}

// rows of a table with no break in the shown bytes: each row a few tokens
func table(n int, row func(i int) string) string {
	var b strings.Builder
	for i := 0; i < n; i++ {
		b.WriteString(row(i) + "\n")
	}
	return b.String()
}

func TestADiffMuchLargerThanItsEditIsFound(t *testing.T) {
	rows := func(order []int) string {
		var b strings.Builder
		for _, i := range order {
			fmt.Fprintf(&b, "\"web/module_%03d_with_a_long_name.js\": %d,\n", i, i)
		}
		return b.String()
	}
	fwd, back := make([]int, 400), make([]int, 400)
	for i := range fwd {
		fwd[i], back[i] = i, 399-i
	}
	jitter := func(d int) string {
		return table(400, func(i int) string {
			return fmt.Sprintf("\"web-tests/test_%03d.py::test_something_long\": %d.%d,", i, i, (i+d)%10)
		})
	}
	c := change{
		base: map[string]string{"data/sorted.json": rows(fwd), "data/times.json": jitter(0), "data/grown.json": rows(fwd)},
		now:  map[string]string{"data/sorted.json": rows(back), "data/times.json": jitter(1), "data/grown.json": rows(fwd) + table(400, func(i int) string { return fmt.Sprintf("\"web/new_%03d_a_real_addition_of_its_own.js\": %d,", i, i) })},
	}
	want(t, sentences(diffAmplified(c.repo(t))), `^data/sorted\.json `, `^data/times\.json `)
}

func TestASmallOrNewOrDeclaredDiffIsLeft(t *testing.T) {
	re := table(40, func(i int) string { return fmt.Sprintf("line %d", i) })
	big := table(600, func(i int) string { return fmt.Sprintf("    \"a_somewhat_long_key_%03d\": true,", i) })
	small := change{base: map[string]string{"a.json": re}, now: map[string]string{"a.json": strings.ReplaceAll(re, "line", "Line")}}
	want(t, sentences(diffAmplified(small.repo(t))))
	created := change{now: map[string]string{"a.json": big}}
	want(t, sentences(diffAmplified(created.repo(t))))
	declared := change{base: map[string]string{"a.json": big}, now: map[string]string{"a.json": strings.ReplaceAll(big, "    ", "  ")},
		messages: []string{"Re-indent the data\n\nFormat-only: one indent for every data file\n"}}
	want(t, sentences(diffAmplified(declared.repo(t))))
}

func TestAChangeMostlyReindentingIsFound(t *testing.T) {
	code := table(30, func(i int) string { return fmt.Sprintf("    call(%d);", i) })
	wrapped := "if (on) {\n" + strings.ReplaceAll(code, "    call", "      call") + "}\n"
	c := change{base: map[string]string{"web/a.js": code}, now: map[string]string{"web/a.js": wrapped}}
	want(t, sentences(whitespaceOnlyChange(c.repo(t))), `^web/a\.js `)
}

func TestAReindentThatIsSmallOrOutweighedOrDeclaredIsLeft(t *testing.T) {
	few := table(9, func(i int) string { return fmt.Sprintf("    call(%d);", i) })
	small := change{base: map[string]string{"web/a.js": few}, now: map[string]string{"web/a.js": strings.ReplaceAll(few, "    ", "  ")}}
	want(t, sentences(whitespaceOnlyChange(small.repo(t))))
	code := table(20, func(i int) string { return fmt.Sprintf("    call(%d);", i) })
	rewritten := strings.ReplaceAll(code, "    ", "  ") + table(60, func(i int) string { return fmt.Sprintf("other(%d);", i) })
	outweighed := change{base: map[string]string{"web/a.js": code}, now: map[string]string{"web/a.js": rewritten}}
	want(t, sentences(whitespaceOnlyChange(outweighed.repo(t))))
	declared := change{base: map[string]string{"web/a.js": code}, now: map[string]string{"web/a.js": strings.ReplaceAll(code, "    ", "  ")},
		messages: []string{"Indent\n\nFormat-only: two spaces\n"}}
	want(t, sentences(whitespaceOnlyChange(declared.repo(t))))
}

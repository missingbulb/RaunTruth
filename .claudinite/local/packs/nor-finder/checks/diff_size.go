package checks

import (
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"claudinite.com/checksdk"
)

// A pull request's diff costs its reader the bytes of every line it shows, and a line changed costs as much as it is
// long. These checks keep that cost near the size of what the change means: a line added past its limit is one every
// later edit shows whole; a diff many times the bytes it really edits is a reorder, a renumbering or a re-measured
// number; a change that mostly re-indents shows lines that say nothing new.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "long-line-added",
		Tags:   []string{"work"},
		OnFail: "block",
		Since:  "2026-12-20",
		Why:    "a long line is shown whole each time a word of it changes, so every later edit of it costs its whole length",
		Run:    longLineAdded,
	})
	checksdk.Register(checksdk.Check{
		ID:     "diff-amplified",
		Tags:   []string{"work"},
		OnFail: "block",
		Since:  "2026-12-20",
		Why:    "a diff many times larger than what it edits buries the change its reader came for",
		Run:    diffAmplified,
	})
	checksdk.Register(checksdk.Check{
		ID:     "whitespace-only-change",
		Tags:   []string{"work"},
		OnFail: "block",
		Since:  "2026-12-20",
		Why:    "re-indented lines fill a diff with lines that say nothing new, and hide the ones that do",
		Run:    whitespaceOnlyChange,
	})
}

const (
	maxLine         = 1000
	maxProseLine    = 120
	amplifiedShown  = 20000
	amplifiedRatio  = 5
	reindentAtLeast = 20
)

// a list in a folder names, relative to it, files under it that may keep a long line, each with why
const longLinesAllowed = "long-lines-allowed.txt"

// files the engine or a canon writes, which no change here shapes
var notOurs = regexp.MustCompile(`^\.claudinite/(shared|cache|temp)/`)

// a commit of the change saying it only formats, and why
var formatOnly = regexp.MustCompile(`(?m)^Format-only: \S`)

// where a Markdown line's words start: past its indent, a list or quote mark
var proseStart = regexp.MustCompile(`^\s*(?:(?:[-*+]|\d+\.|>)\s+)*`)

func longLineAdded(repo checksdk.Repo) []checksdk.Finding {
	allowed := map[string]bool{}
	var out []checksdk.Finding
	byPath := map[string][]checksdk.Line{}
	for _, l := range repo.AddedLines(nil) {
		byPath[l.Path] = append(byPath[l.Path], l)
	}
	for _, p := range sortedKeys(byPath) {
		if notOurs.MatchString(p) || listed(repo, p, allowed) || binary(repo, p) {
			continue
		}
		prose := strings.HasSuffix(p, ".md")
		var fenced map[int]bool
		if prose {
			fenced = fencedLines(repo, p)
		}
		for _, l := range byPath[p] {
			limit := maxLine
			if prose {
				limit = maxProseLine
				if fenced[l.Line] || strings.HasPrefix(strings.TrimSpace(l.Text), "|") || !breakable(l.Text) {
					continue
				}
			}
			if n := len(l.Text); n > limit {
				fix := "break it where its parts meet: between elements or attributes, between a list's items, between a path's commands; a value no break shortens is named, with why, in a long-lines-allowed.txt in its folder or one above"
				if prose {
					fix = "wrap it at " + strconv.Itoa(maxProseLine) + " bytes, a clause to a line where you can: a Markdown paragraph or bullet continues on the next line and renders the same"
				}
				out = append(out, checksdk.Finding{
					Sentence: p + ":" + strconv.Itoa(l.Line) + " adds a line of " + strconv.Itoa(n) + " bytes, past the " + strconv.Itoa(limit) + " every later edit of it would show whole",
					Fix:      fix,
				})
			}
		}
	}
	return out
}

// a Markdown line with a space between its first word and its limit can be wrapped there
func breakable(text string) bool {
	start := len(proseStart.FindString(text))
	if start >= maxProseLine {
		return false
	}
	return strings.Contains(text[start:min(len(text), maxProseLine+1)], " ")
}

// the lines of a Markdown file inside a ``` or ~~~ fence, where a line is code and keeps its length
func fencedLines(repo checksdk.Repo, p string) map[int]bool {
	text, _ := repo.Read(p)
	out := map[int]bool{}
	in := false
	for i, l := range strings.Split(text, "\n") {
		t := strings.TrimSpace(l)
		if strings.HasPrefix(t, "```") || strings.HasPrefix(t, "~~~") {
			in = !in
			continue
		}
		if in {
			out[i+1] = true
		}
	}
	return out
}

func listed(repo checksdk.Repo, p string, read map[string]bool) bool {
	for dir := path.Dir(p); ; dir = path.Dir(dir) {
		list := path.Join(dir, longLinesAllowed)
		if _, done := read[list]; !done {
			read[list] = true
			text, _ := repo.Read(list)
			for _, l := range strings.Split(text, "\n") {
				if l = strings.TrimSpace(l); l == "" || strings.HasPrefix(l, "#") {
					continue
				}
				if name, why, ok := strings.Cut(l, ":"); ok && strings.TrimSpace(why) != "" {
					read[path.Join(dir, name)] = true
				}
			}
		}
		if read[p] {
			return true
		}
		if dir == "." || dir == "/" {
			return false
		}
	}
}

func binary(repo checksdk.Repo, p string) bool {
	b, err := repo.ReadFile(p)
	return err == nil && strings.IndexByte(string(b[:min(len(b), 8000)]), 0) >= 0
}

// a modified file's removed and added lines, files the change created or deleted left out
type edited struct{ gone, came []string }

func editedFiles(repo checksdk.Repo) map[string]*edited {
	out := map[string]*edited{}
	get := func(p string) *edited {
		if out[p] == nil {
			out[p] = &edited{}
		}
		return out[p]
	}
	for _, l := range repo.RemovedLines(nil) {
		get(l.Path).gone = append(get(l.Path).gone, l.Text)
	}
	for _, l := range repo.AddedLines(nil) {
		get(l.Path).came = append(get(l.Path).came, l.Text)
	}
	for p, e := range out {
		if len(e.gone) == 0 || len(e.came) == 0 || notOurs.MatchString(p) || binary(repo, p) {
			delete(out, p)
			continue
		}
		if _, inBase := repo.ReadBase(p); !inBase {
			delete(out, p)
		}
	}
	return out
}

func declaredFormatOnly(repo checksdk.Repo) bool {
	for _, m := range repo.CommitMessages() {
		if formatOnly.MatchString(m) {
			return true
		}
	}
	return false
}

var token = regexp.MustCompile(`\w+|[^\w\s]`)

// bytes of the tokens one side holds beyond the other's, both ways: what a word diff would mark
func editedBytes(gone, came []string) int {
	count := map[string]int{}
	for _, l := range gone {
		for _, t := range token.FindAllString(l, -1) {
			count[t]++
		}
	}
	for _, l := range came {
		for _, t := range token.FindAllString(l, -1) {
			count[t]--
		}
	}
	n := 0
	for t, c := range count {
		if c < 0 {
			c = -c
		}
		n += c * len(t)
	}
	return n
}

func shownBytes(lines []string) int {
	n := 0
	for _, l := range lines {
		n += len(l) + 1
	}
	return n
}

func diffAmplified(repo checksdk.Repo) []checksdk.Finding {
	if declaredFormatOnly(repo) {
		return nil
	}
	files := editedFiles(repo)
	var out []checksdk.Finding
	for _, p := range sortedKeys(files) {
		e := files[p]
		shown, real := shownBytes(e.gone)+shownBytes(e.came), editedBytes(e.gone, e.came)
		if shown > amplifiedShown && shown > amplifiedRatio*max(real, 1) {
			out = append(out, checksdk.Finding{
				Sentence: p + " shows " + strconv.Itoa(shown/1000) + " KB of changed lines for " + strconv.Itoa(real) + " bytes it really edits",
				Fix:      "write the file so the change moves only its own lines: keep its order stable, name items rather than number them, store a measured value only when it moves past its noise, and keep lines short; a commit that only formats says so in a \"Format-only: <why>\" line",
			})
		}
	}
	return out
}

func whitespaceOnlyChange(repo checksdk.Repo) []checksdk.Finding {
	if declaredFormatOnly(repo) {
		return nil
	}
	files := editedFiles(repo)
	var out []checksdk.Finding
	squash := func(l string) string { return strings.Join(strings.Fields(l), "") }
	for _, p := range sortedKeys(files) {
		e := files[p]
		changed := len(e.gone) + len(e.came)
		if changed < reindentAtLeast {
			continue
		}
		left := map[string]int{}
		for _, l := range e.gone {
			left[squash(l)]++
		}
		same := 0
		for _, l := range e.came {
			if k := squash(l); left[k] > 0 {
				left[k]--
				same += 2
			}
		}
		if 2*same > changed {
			out = append(out, checksdk.Finding{
				Sentence: p + " has " + strconv.Itoa(same) + " of its " + strconv.Itoa(changed) + " changed lines differ only in their spacing",
				Fix:      "leave the lines the change does not mean as they were; a re-indent the change needs goes in a commit of its own saying \"Format-only: <why>\"",
			})
		}
	}
	return out
}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

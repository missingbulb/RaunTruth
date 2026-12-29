package checks

import (
	"encoding/json"
	"regexp"
	"sort"
	"strings"
	"unicode"

	"claudinite.com/checksdk"
)

// A study is removable: only its own folder names it. A pack's provenance is history, quoting decisions as they were
// made. The default study, the one the page opens on, is the shell's and exempt. The files still naming a study while
// they are made study-agnostic are listed in the pack's study-reference-holdouts.txt; a listed file that names none is
// a finding too, so the list only shrinks.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "studies-stay-home",
		Tags:   []string{"world"},
		OnFail: "block",
		Since:  "2026-12-16",
		Why:    "a study leaves the repo by deleting its folder, so nothing else may name it",
		Run:    studiesStayHome,
	})
}

const shHoldouts = ".claudinite/local/packs/nor-finder/study-reference-holdouts.txt"

// where the page names the study it opens on
const shDefaultFrom = "web/study/shell.js"

var (
	shStudyJSON = regexp.MustCompile(`^studies/([^/]+)/study\.json$`)
	shDefault   = regexp.MustCompile(`\bDEFAULT_STUDY\s*=\s*["']([^"']+)["']`)
	// vendored, generated or session-temporary: not the repo's own text
	shNotOwn = regexp.MustCompile(`^\.claudinite/(shared|cache|temp)/|/provenance/`)
)

type shStudy struct {
	id      string
	matcher *regexp.Regexp
	// in another study's folder, where its vocabulary may hold this one's id or short name as a word
	inStudy *regexp.Regexp
	// plain words, one of which stands in every line a matcher finds: a cheap look before the costly one
	words []string
}

// shWords: every name shNames makes holds the id, or the title's first word, or the id capitalized, whole
func shWords(id, title string) []string {
	r := []rune(id)
	out := []string{id, string(unicode.ToUpper(r[0])) + string(r[1:])}
	if f := strings.Fields(title); len(f) > 0 {
		out = append(out, f[0])
	}
	return out
}

func (s shStudy) maybeIn(text string) bool {
	for _, w := range s.words {
		if strings.Contains(text, w) {
			return true
		}
	}
	return false
}

// shNames is how text names a study: its path, its requirement ids, its id as a quoted string, its title, and its
// short name - the title's first word, whole where it is coined (ZeT), only as a possessive where it is an ordinary
// word or an acronym that biology uses too (Retina's, QXR's) - and the id capitalized the same way. In another study's
// folder the id as a quoted string does not count: there it is as likely that study's own word for a tissue.
func shNames(id, title string, inStudy bool) *regexp.Regexp {
	q := regexp.QuoteMeta(id)
	alts := []string{`studies/` + q + `\b`, `req/` + q + `/`}
	if !inStudy {
		alts = append(alts, "[\"'`]"+q+"[\"'`/]")
	}
	if title != "" {
		alts = append(alts, regexp.QuoteMeta(title))
	}
	short := map[string]bool{}
	if f := strings.Fields(title); len(f) > 0 {
		short[f[0]] = true
	}
	if id != "" {
		r := []rune(id)
		short[string(unicode.ToUpper(r[0]))+string(r[1:])] = true
	}
	for w := range short {
		if w == "" {
			continue
		}
		if shCoined(w) {
			alts = append(alts, `\b`+regexp.QuoteMeta(w)+`\b`)
		} else {
			alts = append(alts, `\b`+regexp.QuoteMeta(w)+`'s\b`)
		}
	}
	sort.Strings(alts)
	return regexp.MustCompile(strings.Join(alts, "|"))
}

// shCoined: a capital past the first letter, and not all capitals, which is an acronym the field shares
func shCoined(w string) bool {
	inner, lower := false, false
	for i, r := range []rune(w) {
		inner = inner || i > 0 && unicode.IsUpper(r)
		lower = lower || unicode.IsLower(r)
	}
	return inner && lower
}

func shStudies(repo checksdk.Repo, tracked []string) []shStudy {
	def := ""
	if text, ok := repo.Read(shDefaultFrom); ok {
		if m := shDefault.FindStringSubmatch(text); m != nil {
			def = m[1]
		}
	}
	var out []shStudy
	for _, rel := range tracked {
		m := shStudyJSON.FindStringSubmatch(rel)
		if m == nil || m[1] == def {
			continue
		}
		var meta struct {
			Title string `json:"title"`
		}
		if text, ok := repo.Read(rel); ok {
			_ = json.Unmarshal([]byte(text), &meta)
		}
		out = append(out, shStudy{m[1], shNames(m[1], meta.Title, false), shNames(m[1], meta.Title, true), shWords(m[1], meta.Title)})
	}
	return out
}

func studiesStayHome(repo checksdk.Repo) []checksdk.Finding {
	held, line := map[string]int{}, 0
	if text, ok := repo.Read(shHoldouts); ok {
		for _, l := range strings.Split(text, "\n") {
			line++
			if l = strings.TrimSpace(l); l != "" && !strings.HasPrefix(l, "#") {
				held[l] = line
			}
		}
	}
	tracked := repo.Tracked()
	studies := shStudies(repo, tracked)
	var out []checksdk.Finding
	names := map[string]bool{}
	for _, rel := range tracked {
		if rel == shHoldouts || shNotOwn.MatchString(rel) {
			continue
		}
		text, ok := repo.Read(rel)
		if !ok || strings.ContainsRune(text, 0) {
			continue
		}
		for _, s := range studies {
			if strings.HasPrefix(rel, "studies/"+s.id+"/") || !s.maybeIn(text) {
				continue
			}
			matcher := s.matcher
			if strings.HasPrefix(rel, "studies/") {
				matcher = s.inStudy
			}
			for n, l := range strings.Split(text, "\n") {
				if !s.maybeIn(l) {
					continue
				}
				m := matcher.FindString(l)
				if m == "" {
					continue
				}
				names[rel] = true
				if _, ok := held[rel]; ok {
					break
				}
				out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
					Sentence: rel + " names the study " + s.id + " (" + m + "), which only studies/" + s.id + "/ may do",
					Fix:      "say it of any study, or of a made-up one, or move it into the study's own folder; never add the file to " + shHoldouts})
			}
		}
	}
	for rel, n := range held {
		if !names[rel] {
			out = append(out, checksdk.Finding{Path: shHoldouts, Line: n,
				Sentence: "the listed file " + rel + " no longer names a study",
				Fix:      "take its line out of " + shHoldouts})
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Path != out[j].Path {
			return out[i].Path < out[j].Path
		}
		return out[i].Line < out[j].Line
	})
	return out
}

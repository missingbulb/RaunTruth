package checks

import (
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"claudinite.com/checksdk"
)

// A study's web/ (req/shell/study/layers) holds its logic at the top (logic.js), one folder per panel, model/ for its
// pure code and services/ for what reaches an engine, all of which runs in the sandbox (req/shell/study/sandbox); any other
// folder holds data. A panel imports only its own folder and model/, model/ only itself, services/ only itself and model/,
// and the logic only model/ and services/, touching no page. The crossings kept while a study is brought over are listed in
// the pack's study-layer-crossings.txt; a listed crossing the code no longer makes is a finding too, so the list only
// shrinks.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "study-layers-apart",
		Tags:   []string{"world"},
		OnFail: "block",
		Since:  "2026-12-11",
		Why:    "a study's panels and its logic meet only through the page's watched state and the model folder, so each can be read, changed and timed alone",
		Run:    studyLayersApart,
	})
}

const slCrossings = ".claudinite/local/packs/nor-finder/study-layer-crossings.txt"

// the folders of a study's panels, kept equal to the layout's by TestThePanelFoldersAreTheLayouts
var slPanels = []string{"ground-truth-tasks", "summary-box", "image-browser"}

var (
	slScript   = regexp.MustCompile(`^((?:studies|web-tests/studies)/[^/]+/web/)(.*\.m?js)$`)
	slLog      = regexp.MustCompile(`\bgt\.on\s*\(`)
	slImpure   = regexp.MustCompile(`\b(?:document|window|navigator)\.|\blocalStorage\b|\bfetch\s*\(|\bsetTimeout\b|\bsetInterval\b|\brequestAnimationFrame\b|\bqueueMicrotask\b|\bnew\s+Worker\b|\bimport\s*\(`)
	slPageUse  = regexp.MustCompile(`\b(?:document|window|parent|top)\.|\b(?:localStorage|sessionStorage|indexedDB)\b`)
	slDynamic  = regexp.MustCompile(`\bimport\s*\(\s*[^'"\s]`)
	slQuoted   = regexp.MustCompile(`'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|` + "`(?:[^`\\\\]|\\\\.)*`")
	slRuleWord = map[string]string{
		"listens-to-log": "only the logic listens to the log (gt.on); a panel watches the page's state",
		"impure":         "model/ is plain calculation, touching no page, timer or network",
		"touches-page":   "the logic runs in the sandbox, which has no page, storage or address of it",
		"dynamic-import": "an import the check can follow names its file as a string",
		"misplaced":      "a study's script is its logic.js or sits in a panel's folder, model/ or services/; any other folder holds data",
	}
)

// slPlace is where a path under a study's web/ sits: a panel's folder, "model", "services", "logic" for the logic
// module, or "" anywhere else.
func slPlace(under string) string {
	first, rest, nested := strings.Cut(under, "/")
	switch {
	case !nested:
		if under == "logic.js" {
			return "logic"
		}
		return ""
	case first == "model" || first == "services":
		return first
	}
	for _, p := range slPanels {
		if first == p && rest != "" {
			return p
		}
	}
	return ""
}

func slMay(from, to string) bool {
	switch from {
	case "model":
		return to == "model"
	case "services":
		return to == "services" || to == "model"
	case "logic":
		return to == "model" || to == "services"
	}
	return to == from || to == "model"
}

func slWhy(from string) string {
	switch from {
	case "model":
		return "model/ imports only model/"
	case "services":
		return "services/ imports only services/ and model/"
	case "logic":
		return "the logic imports only model/ and services/"
	}
	return "a panel imports only its own folder and model/"
}

func slLine(text string, at int) int { return strings.Count(text[:at], "\n") + 1 }

// slBlank blanks every string literal's content, keeping its length and newlines, so a name inside one is not a use.
func slBlank(text string) string {
	return slQuoted.ReplaceAllStringFunc(text, func(s string) string {
		return s[:1] + strings.Map(func(r rune) rune {
			if r == '\n' {
				return r
			}
			return ' '
		}, s[1:len(s)-1]) + s[len(s)-1:]
	})
}

type slHit struct {
	line int
	key  string
	text string
	fix  string
}

func slFile(rel, root, place, text string) []slHit {
	code := checksdk.StripComments(text)
	var hits []slHit
	if place == "" {
		return []slHit{{1, rel + " : misplaced", rel + " is a script outside logic.js, a panel's folder, model/ and services/: " + slRuleWord["misplaced"],
			"move it into the folder of the panel or layer it belongs to"}}
	}
	panel := place != "model" && place != "services" && place != "logic"
	for n, l := range strings.Split(code, "\n") {
		for _, m := range pfImport.FindAllStringSubmatch(l, -1) {
			to := path.Join(path.Dir(rel), m[1])
			into := ""
			if strings.HasPrefix(to, root) {
				into = slPlace(strings.TrimPrefix(to, root))
			}
			if into != "" && slMay(place, into) {
				continue
			}
			hits = append(hits, slHit{n + 1, rel + " -> " + to, rel + " imports " + m[1] + ": " + slWhy(place),
				"move what both need into model/, or let the page's watched state carry it; never add the crossing to " + slCrossings})
		}
	}
	seen := map[string]bool{}
	rule := func(at int, word, said string) {
		once := strconv.Itoa(slLine(code, at)) + " " + said
		if seen[once] {
			return
		}
		seen[once] = true
		hits = append(hits, slHit{slLine(code, at), rel + " : " + word, rel + " " + said + ": " + slRuleWord[word],
			"never add it to " + slCrossings})
	}
	blank := slBlank(code)
	if place != "logic" {
		for _, at := range slLog.FindAllStringIndex(blank, -1) {
			rule(at[0], "listens-to-log", "listens to the log")
		}
	}
	if place == "logic" {
		for _, at := range slPageUse.FindAllStringIndex(blank, -1) {
			rule(at[0], "touches-page", "reaches "+strings.TrimSpace(blank[at[0]:at[1]]))
		}
	}
	if place == "model" {
		for _, at := range slImpure.FindAllStringIndex(blank, -1) {
			rule(at[0], "impure", "reaches "+strings.TrimSpace(blank[at[0]:at[1]]))
		}
	} else if panel {
		for _, at := range slDynamic.FindAllStringIndex(code, -1) {
			rule(at[0], "dynamic-import", "imports a file it names only at run time")
		}
	}
	return hits
}

func studyLayersApart(repo checksdk.Repo) []checksdk.Finding {
	allowed, line := map[string]int{}, 0
	if text, ok := repo.Read(slCrossings); ok {
		for _, l := range strings.Split(text, "\n") {
			line++
			if l = strings.TrimSpace(l); l != "" && !strings.HasPrefix(l, "#") {
				allowed[strings.Join(strings.Fields(l), " ")] = line
			}
		}
	}
	var out []checksdk.Finding
	made := map[string]bool{}
	for _, rel := range repo.Tracked() {
		m := slScript.FindStringSubmatch(rel)
		if m == nil {
			continue
		}
		text, ok := repo.Read(rel)
		if !ok {
			continue
		}
		for _, h := range slFile(rel, m[1], slPlace(m[2]), text) {
			made[h.key] = true
			if _, ok := allowed[h.key]; !ok {
				out = append(out, checksdk.Finding{Path: rel, Line: h.line, Sentence: h.text, Fix: h.fix})
			}
		}
	}
	for key, n := range allowed {
		if !made[key] {
			out = append(out, checksdk.Finding{Path: slCrossings, Line: n,
				Sentence: "the listed crossing " + key + " is no longer made",
				Fix:      "take its line out of " + slCrossings})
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

package checks

import (
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"claudinite.com/checksdk"
)

// A study's web/ (req/shell/study/layers) holds its page module at the top, one folder per part of the page, model/
// for its pure code and services/ for what reaches an engine or the network, and may hold logic.js at the top, the logic
// that runs in the sandbox (req/shell/study/sandbox/state); any other folder holds data. A part
// imports only its own folder and model/, model/ only itself, services/ only itself and model/, the logic
// only model/ and services/, touching no page, and the page module
// uses a part only by listing it in its parts. The crossings kept while a study is brought over are listed in the
// pack's study-layer-crossings.txt; a listed crossing the code no longer makes is a finding too, so the list only
// shrinks.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "study-layers-apart",
		Tags:   []string{"world"},
		OnFail: "block",
		Since:  "2026-12-11",
		Why:    "a study's parts meet only through the shell's watched state and the model folder, so each can be read, changed and timed alone",
		Run:    studyLayersApart,
	})
}

const slCrossings = ".claudinite/local/packs/nor-finder/study-layer-crossings.txt"

// the folders of the shell's PARTS and of a study's panels, kept equal to them by TestThePartSlotsAreTheShells
var slParts = []string{"model-view-layer", "model-edit-layer", "ground-truth-tasks", "context-menu", "summary-box", "image-browser"}

var (
	slScript   = regexp.MustCompile(`^((?:studies|web-tests/studies)/([^/]+)/web/)(.*\.m?js)$`)
	slStmt     = regexp.MustCompile(`\bimport\s+([^'";]*?)\s*\bfrom\s*['"](\.{1,2}/[^'"]+)['"]`)
	slParts0   = regexp.MustCompile(`\bexport\s+const\s+parts\s*=\s*\{`)
	slLog      = regexp.MustCompile(`\bgt\.on\s*\(`)
	slImpure   = regexp.MustCompile(`\b(?:document|window|navigator)\.|\blocalStorage\b|\bfetch\s*\(|\bsetTimeout\b|\bsetInterval\b|\brequestAnimationFrame\b|\bqueueMicrotask\b|\bnew\s+Worker\b|\bimport\s*\(`)
	slPageUse  = regexp.MustCompile(`\b(?:document|window|parent|top)\.|\b(?:localStorage|sessionStorage|indexedDB)\b`)
	slDynamic  = regexp.MustCompile(`\bimport\s*\(\s*[^'"\s]`)
	slMount    = regexp.MustCompile(`\bexport\s+(?:async\s+)?function\s+mount\s*\(\s*[\w$]+\s*,\s*([\w$]+)|\bexport\s+const\s+mount\s*=\s*(?:async\s*)?\(\s*[\w$]+\s*,\s*([\w$]+)`)
	slBinding  = regexp.MustCompile(`[A-Za-z_$][\w$]*`)
	slQuoted   = regexp.MustCompile(`'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|` + "`(?:[^`\\\\]|\\\\.)*`")
	slRuleWord = map[string]string{
		"listens-to-log":   "only the page module and the logic listen to the log (gt.on); a part watches the shell's state",
		"writes-shared":    "shared is the page module's, frozen before the parts mount; a part keeps its own state or sets the shell's watched state",
		"uses-part-inside": "the page module uses a part only by listing it in parts; what both need goes in model/",
		"impure":           "model/ is plain calculation, touching no page, timer or network",
		"touches-page":     "the logic runs in the sandbox, which has no page, storage or address of it",
		"dynamic-import":   "an import the check can follow names its file as a string",
		"misplaced":        "a study's script sits in its page module, its logic.js, a part's folder, model/ or services/; any other folder holds data",
	}
)

// slPlace is where a path under a study's web/ sits: a part's slot name, "model", "services", "page" for the page
// module, "logic" for the logic module, or "" anywhere else.
func slPlace(id, under string) string {
	first, rest, nested := strings.Cut(under, "/")
	switch {
	case !nested:
		if under == id+".js" {
			return "page"
		}
		if under == "logic.js" {
			return "logic"
		}
		return ""
	case first == "model" || first == "services":
		return first
	}
	for _, p := range slParts {
		if first == p && rest != "" {
			return p
		}
	}
	return ""
}

func slMay(from, to, fromPart string) bool {
	switch from {
	case "model":
		return to == "model"
	case "services":
		return to == "services" || to == "model"
	case "page":
		return to != "" && to != "page" && to != "logic"
	case "logic":
		return to == "model" || to == "services"
	}
	return to == fromPart || to == "model"
}

func slWhy(from string) string {
	switch from {
	case "model":
		return "model/ imports only model/"
	case "services":
		return "services/ imports only services/ and model/"
	case "logic":
		return "the logic imports only model/ and services/"
	case "page":
		return "the page module imports model/, services/ and the parts it lists"
	}
	return "a part imports only its own folder and model/"
}

// slKey says whether the name at [from, to) is a key of an object literal rather than a use of the binding.
func slKey(text string, from, to int) bool {
	after := strings.TrimLeft(text[to:], " \t\n")
	before := strings.TrimRight(text[:from], " \t\n")
	return strings.HasPrefix(after, ":") && (strings.HasSuffix(before, "{") || strings.HasSuffix(before, ","))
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

// slBraceEnd is the offset just past the brace matching the one at open, or the text's end.
func slBraceEnd(text string, open int) int {
	depth := 0
	for i := open; i < len(text); i++ {
		switch text[i] {
		case '{':
			depth++
		case '}':
			if depth--; depth == 0 {
				return i + 1
			}
		}
	}
	return len(text)
}

type slHit struct {
	line int
	key  string
	text string
	fix  string
}

func slFile(rel, root, id, place, text string) []slHit {
	code := checksdk.StripComments(text)
	var hits []slHit
	if place == "" {
		return []slHit{{1, rel + " : misplaced", rel + " is a script outside the page module, logic.js, a part's folder, model/ and services/: " + slRuleWord["misplaced"],
			"move it into the folder of the part or layer it belongs to"}}
	}
	part := ""
	if place != "model" && place != "services" && place != "page" && place != "logic" {
		part = place
	}
	for n, l := range strings.Split(code, "\n") {
		for _, m := range pfImport.FindAllStringSubmatch(l, -1) {
			to := path.Join(path.Dir(rel), m[1])
			into := ""
			if strings.HasPrefix(to, root) {
				into = slPlace(id, strings.TrimPrefix(to, root))
			}
			if into != "" && slMay(place, into, part) {
				continue
			}
			hits = append(hits, slHit{n + 1, rel + " -> " + to, rel + " imports " + m[1] + ": " + slWhy(place),
				"move what both need into model/, or let the shell's watched state carry it; never add the crossing to " + slCrossings})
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
	if place != "page" && place != "logic" {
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
	} else if part != "" {
		for _, at := range slDynamic.FindAllStringIndex(code, -1) {
			rule(at[0], "dynamic-import", "imports a file it names only at run time")
		}
	}
	if part != "" {
		if m := slMount.FindStringSubmatch(blank); m != nil {
			x := regexp.QuoteMeta(m[1] + m[2])
			writes := regexp.MustCompile(`(?:^|[^.\w$])(?:Object\.assign\(\s*` + x + `\b|` + x + `(?:\.[\w$]+|\[[^\]\n]*\])+\s*[-+*/%|&^]?=(?:[^=>]|$)|delete\s+` + x + `[.\[])`)
			for _, at := range writes.FindAllStringIndex(blank, -1) {
				rule(at[0], "writes-shared", "writes to shared ("+m[1]+m[2]+")")
			}
		}
	}
	if place == "page" {
		var spans [][2]int
		names := map[string]bool{}
		for _, m := range slStmt.FindAllStringSubmatchIndex(code, -1) {
			spans = append(spans, [2]int{m[0], m[1]})
			to := path.Join(path.Dir(rel), code[m[4]:m[5]])
			if !strings.HasPrefix(to, root) {
				continue
			}
			if p := slPlace(id, strings.TrimPrefix(to, root)); p == "" || p == "model" || p == "services" || p == "page" {
				continue
			}
			for _, b := range strings.Split(strings.NewReplacer("{", ",", "}", ",", "*", ",").Replace(code[m[2]:m[3]]), ",") {
				if f := strings.Fields(b); len(f) > 0 && slBinding.MatchString(f[len(f)-1]) {
					names[f[len(f)-1]] = true
				}
			}
		}
		if at := slParts0.FindStringIndex(code); at != nil {
			spans = append(spans, [2]int{at[0], slBraceEnd(code, at[1]-1)})
		}
		if len(names) > 0 {
			var list []string
			for n := range names {
				list = append(list, regexp.QuoteMeta(n))
			}
			sort.Strings(list)
			uses := regexp.MustCompile(`(?:^|[^.\w$])(` + strings.Join(list, "|") + `)(?:[^\w$]|$)`)
		next:
			for _, m := range uses.FindAllStringSubmatchIndex(blank, -1) {
				for _, s := range spans {
					if m[2] >= s[0] && m[2] < s[1] {
						continue next
					}
				}
				if slKey(blank, m[2], m[3]) {
					continue
				}
				rule(m[2], "uses-part-inside", "uses the part's "+blank[m[2]:m[3]]+" other than by listing it")
			}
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
		for _, h := range slFile(rel, m[1], m[2], slPlace(m[2], m[3]), text) {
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

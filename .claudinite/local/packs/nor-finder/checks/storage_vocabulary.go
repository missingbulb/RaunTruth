package checks

import (
	"encoding/json"
	"path"
	"regexp"
	"sort"
	"strings"

	"claudinite.com/checksdk"
)

// Each storage system the page reaches, and the settings that follow a user, has a home: the few files that know how it
// is spoken to. storage-vocabularies/<id>.json names each one's home and its idioms, the addresses, fields, queries and
// phrases that are its alone; an idiom in any other file of the page is a finding, comments included, since a comment
// explaining a system's ways outside its home is the same leak. A new system is held to its home by a file of its own
// here. The idioms still to be moved home are listed, one "path : idiom" a line, in storage-vocabulary-crossings.txt; a
// listed one no longer there is a finding too, so the list only shrinks. Left out: the site's own pages (web/www/), which
// must name the companies people's data reaches, the version history, and the vendored libraries.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "storage-vocabulary-in-its-home",
		Tags:   []string{"world"},
		OnFail: "block",
		Since:  "2026-12-30",
		Why:    "a storage system's addresses, fields and phrases stay in its own files, so another system can stand in its place and a user's settings are never taken for a study's files",
		Run:    storageVocabulary,
	})
}

const (
	svDir       = ".claudinite/local/packs/nor-finder/storage-vocabularies/"
	svCrossings = ".claudinite/local/packs/nor-finder/storage-vocabulary-crossings.txt"
)

var (
	svScanned = regexp.MustCompile(`^(web|studies/[^/]+/web)/.*\.(m?js|ts|html|css|json|svg|webmanifest)$`)
	svLeftOut = regexp.MustCompile(`^web/(www|vendor)/`)
)

type svVocabulary struct {
	Home   []string `json:"home"`
	Idioms []string `json:"idioms"`
}

func storageVocabulary(repo checksdk.Repo) []checksdk.Finding {
	var out []checksdk.Finding
	allowed := map[string]int{}
	if text, ok := repo.Read(svCrossings); ok {
		for n, l := range strings.Split(text, "\n") {
			if l = strings.TrimSpace(l); l != "" && !strings.HasPrefix(l, "#") {
				allowed[l] = n + 1
			}
		}
	}
	made := map[string]bool{}
	for _, file := range repo.Tracked() {
		if !strings.HasPrefix(file, svDir) || !strings.HasSuffix(file, ".json") {
			continue
		}
		text, _ := repo.Read(file)
		var v svVocabulary
		if err := json.Unmarshal([]byte(text), &v); err != nil || len(v.Home) == 0 || len(v.Idioms) == 0 {
			out = append(out, checksdk.Finding{Path: file, Sentence: file + " names no home or no idioms, or is no JSON",
				Fix: "give it a home, the files that know the system, and its idioms, as the other vocabularies do"})
			continue
		}
		id := strings.TrimSuffix(path.Base(file), ".json")
		home := map[string]bool{}
		for _, h := range v.Home {
			home[h] = true
		}
		for _, idiom := range v.Idioms {
			re, err := regexp.Compile(idiom)
			if err != nil {
				out = append(out, checksdk.Finding{Path: file, Sentence: "the idiom " + idiom + " is no regular expression", Fix: "write it as one"})
				continue
			}
			for _, rel := range repo.Tracked() {
				if home[rel] || !svScanned.MatchString(rel) || svLeftOut.MatchString(rel) {
					continue
				}
				body, ok := repo.Read(rel)
				if !ok {
					continue
				}
				for n, l := range strings.Split(body, "\n") {
					m := re.FindString(l)
					if m == "" {
						continue
					}
					key := rel + " : " + idiom
					made[key] = true
					if _, ok := allowed[key]; !ok {
						out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
							Sentence: rel + " says \"" + m + "\", which is " + id + "'s alone",
							Fix:      "move what needs it into " + strings.Join(v.Home, " or ") + " and ask that file in the page's own terms; never add it to " + svCrossings})
					}
				}
			}
		}
	}
	stale := []string{}
	for key := range allowed {
		if !made[key] {
			stale = append(stale, key)
		}
	}
	sort.Strings(stale)
	for _, key := range stale {
		out = append(out, checksdk.Finding{Path: svCrossings, Line: allowed[key], Sentence: "the listed crossing " + key + " is no longer made",
			Fix: "take its line out of " + svCrossings})
	}
	return out
}

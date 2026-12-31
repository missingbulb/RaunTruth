package checks

import (
	"path"
	"regexp"
	"strings"

	"claudinite.com/checksdk"
)

// web/'s scripts sit in folders by layer, and each folder imports only from the folders below it: base/ and formats/
// from nothing, storage/ from base/ and formats/, models/ from formats/, sandbox/ (the frame a study's code runs in) from
// base/ and models/, shell/ from base/, formats/, storage/ and models/, and the two pages, the study page (web/study/) and Study Management
// (web/study-management/), from all six but never from each other, since
// an import between the pages ties them together where neither can change alone. The site's own pages (web/www/) stand
// apart from the app and import none of it. The files at web/'s top are the app's entry points and may import any
// folder. A script in a folder under web/ the layering does not name is a finding, so a new folder is placed in it
// before it holds code. The page crossings still to be untangled are listed, one "from -> to" a line, in the pack's
// page-folder-crossings.txt; a listed crossing the code no longer makes is a finding too, so the list only shrinks.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "page-folders-apart",
		Tags:   []string{"world"},
		OnFail: "block",
		Since:  "2026-12-08",
		Why:    "web/'s folders import one way, from a page down to the shell, storage, models, formats and base, so each layer can change without the ones beneath it",
		Run:    pageFoldersApart,
	})
}

const pfCrossings = ".claudinite/local/packs/nor-finder/page-folder-crossings.txt"

var (
	pfShared = []string{"web/base/", "web/formats/", "web/storage/", "web/models/", "web/shell/", "web/sandbox/"}
	pfPages  = []string{"web/study/", "web/study-management/"}
	// each folder, the folders below it it may import from
	pfReaches = map[string][]string{
		"web/base/":             nil,
		"web/formats/":          nil,
		"web/storage/":          {"web/base/", "web/formats/"},
		"web/models/":           {"web/formats/"},
		"web/sandbox/":          {"web/base/", "web/models/"},
		"web/www/":              nil,
		"web/shell/":            {"web/base/", "web/formats/", "web/models/", "web/storage/"},
		"web/study/":            pfShared,
		"web/study-management/": pfShared,
	}
	pfImport = regexp.MustCompile(`(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"](\.{1,2}/[^'"]+)['"]`)
)

// pfFolder is the layer folder rel sits in, "web/" for web/'s top, or "" anywhere else.
func pfFolder(rel string) string {
	for f := range pfReaches {
		if strings.HasPrefix(rel, f) {
			return f
		}
	}
	if strings.HasPrefix(rel, "web/") && !strings.Contains(rel[len("web/"):], "/") {
		return "web/"
	}
	return ""
}

func pfIsPage(f string) bool {
	for _, p := range pfPages {
		if f == p {
			return true
		}
	}
	return false
}

func pfMayReach(from, into string) bool {
	if from == "web/" || into == from {
		return true
	}
	for _, f := range pfReaches[from] {
		if f == into {
			return true
		}
	}
	return false
}

func pageFoldersApart(repo checksdk.Repo) []checksdk.Finding {
	allowed, line := map[string]int{}, 0
	if text, ok := repo.Read(pfCrossings); ok {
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
		if !strings.HasPrefix(rel, "web/") || !strings.HasSuffix(rel, ".js") {
			continue
		}
		from := pfFolder(rel)
		if from == "" {
			out = append(out, checksdk.Finding{Path: rel,
				Sentence: rel + " sits in a folder under web/ the layering does not name",
				Fix:      "move it into the layer folder its imports and importers put it in, or give its folder a place in the layering"})
			continue
		}
		text, ok := repo.Read(rel)
		if !ok {
			continue
		}
		for n, l := range strings.Split(checksdk.StripComments(text), "\n") {
			for _, m := range pfImport.FindAllStringSubmatch(l, -1) {
				to := path.Join(path.Dir(rel), m[1])
				into := pfFolder(to)
				if pfMayReach(from, into) {
					continue
				}
				if pfIsPage(from) && pfIsPage(into) {
					key := rel + " -> " + to
					made[key] = true
					if _, ok := allowed[key]; !ok {
						out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
							Sentence: rel + " imports " + to + " across the study page and Study Management",
							Fix:      "move what both need into the shared folder of its layer, or import it there; never add the crossing to " + pfCrossings})
					}
					continue
				}
				where := into
				if where == "" {
					where = "outside web/'s layer folders"
				}
				out = append(out, checksdk.Finding{Path: rel, Line: n + 1,
					Sentence: rel + " imports " + to + " (" + where + "), which " + from + " may not reach",
					Fix:      "move the code both need down into a layer " + from + " reaches, or the importer up; a lower folder never imports a higher one"})
			}
		}
	}
	for key, n := range allowed {
		if !made[key] {
			out = append(out, checksdk.Finding{Path: pfCrossings, Line: n,
				Sentence: "the listed crossing " + key + " is no longer made",
				Fix:      "take its line out of " + pfCrossings})
		}
	}
	return out
}

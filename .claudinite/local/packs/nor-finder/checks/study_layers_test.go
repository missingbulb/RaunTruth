package checks

import (
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"testing"

	"claudinite.com/checksdk"
)

func studyLayerFindings(t *testing.T, files map[string]string) []string {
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
	for _, f := range studyLayersApart((&checksdk.Fake{Tracked: tracked}).Repo(root)) {
		out = append(out, f.Path+":"+strconv.Itoa(f.Line)+" "+f.Sentence)
	}
	sort.Strings(out)
	return out
}

// a layered study: its panels and its logic reach the model and nothing of each other
func cleanStudy(dir string) map[string]string {
	return map[string]string{
		dir + "logic.js":                    "import * as G from \"./model/gt_actions.js\";\nimport { go } from \"./services/engine.js\";\nexport const truth = G;\nexport function mount(shell) { shell.gt.on(() => go()); }\n",
		dir + "model/gt_actions.js":         "import { area } from \"./geometry.js\";\nexport function document(m) { return m; }\nexport const blank = () => ({ items: [] });\n",
		dir + "model/geometry.js":           "export const area = (b) => b.w * b.h;\n",
		dir + "services/engine.js":          "import { blank } from \"../model/gt_actions.js\";\nexport const go = () => import(\"https://cdn.example/engine.js\");\n",
		dir + "summary-box/summary.js":      "import { area } from \"../model/geometry.js\";\nimport { look } from \"./look.js\";\nexport function mount(shell) { look(area({ w: 1, h: 1 })); }\n",
		dir + "summary-box/look.js":         "export const look = () => {};\n",
		dir + "ground-truth-tasks/tasks.js": "import * as G from \"../model/gt_actions.js\";\nexport const mount = (shell) => ({ step: () => shell.gt.act(G.blank()) });\n",
		dir + "words/list.txt":              "a\nb\n",
		dir + "algorithms.json":             "{}\n",
	}
}

func with(files map[string]string, more map[string]string) map[string]string {
	for k, v := range more {
		files[k] = v
	}
	return files
}

func TestACleanLayeredStudyIsSilent(t *testing.T) {
	want(t, studyLayerFindings(t, cleanStudy("studies/x/web/")))
}

func TestAPanelImportingAnotherOrServicesOrTheLogicIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/image-browser/browser.js": "import * as S from \"../summary-box/summary.js\";\nimport { go } from \"../services/engine.js\";\nimport { truth } from \"../logic.js\";\nexport function mount(shell) {}\n",
	}))
	want(t, got,
		`^studies/x/web/image-browser/browser\.js:1 studies/x/web/image-browser/browser\.js imports \.\./summary-box/summary\.js: a panel imports only its own folder and model/$`,
		`^studies/x/web/image-browser/browser\.js:2 .*imports \.\./services/engine\.js: a panel imports only`,
		`^studies/x/web/image-browser/browser\.js:3 .*imports \.\./logic\.js: a panel imports only`,
	)
}

func TestModelImportingAPartOrReachingThePageIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/model/geometry.js": "import { look } from \"../summary-box/look.js\";\nexport const area = (b) => document.body.clientWidth;\nconst later = setTimeout;\n",
	}))
	want(t, got,
		`^studies/x/web/model/geometry\.js:1 .*imports \.\./summary-box/look\.js: model/ imports only model/$`,
		`^studies/x/web/model/geometry\.js:2 .*reaches document\.: model/ is plain calculation`,
		`^studies/x/web/model/geometry\.js:3 .*reaches setTimeout: model/`,
	)
}

func TestAnImportLeavingTheStudysWebIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/summary-box/look.js": "import { s } from \"../../../../web/storage/files.js\";\nexport const look = 1;\n",
	}))
	want(t, got, `^studies/x/web/summary-box/look\.js:1 .*imports \.\./\.\./\.\./\.\./web/storage/files\.js`)
}

func TestAScriptInAnUnknownFolderOrBesideTheLogicIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/helpers/y.js": "export const y = 1;\n",
		"studies/x/web/extra.js":     "export const z = 1;\n",
		"studies/x/web/x.js":         "export function mount(shell) {}\n",
	}))
	want(t, got,
		`^studies/x/web/extra\.js:1 .*outside logic\.js.*: a study's script is its logic\.js`,
		`^studies/x/web/helpers/y\.js:1 .*outside logic\.js`,
		`^studies/x/web/x\.js:1 .*outside logic\.js`,
	)
}

func TestAPanelListeningToTheLogIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/summary-box/summary.js": "export function mount(shell) {\n  shell.gt.on(() => {});\n  const { gt } = shell;\n  gt.on(() => {});\n}\n",
	}))
	want(t, got,
		`^studies/x/web/summary-box/summary\.js:2 .*listens to the log: only the logic`,
		`^studies/x/web/summary-box/summary\.js:4 .*listens to the log`,
	)
}

func TestAPanelsDynamicImportOfANameIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/summary-box/summary.js": "const where = \"./a.js\";\nexport function mount(shell) { return import(where); }\n",
	}))
	want(t, got, `^studies/x/web/summary-box/summary\.js:2 .*imports a file it names only at run time`)
}

func TestAnImportOrACallInACommentOrAStringIsNot(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/summary-box/summary.js": "// import { a } from \"../ground-truth-tasks/tasks.js\";\n/* shell.gt.on(() => {}) */\nexport function mount(shell) {}\n",
		"studies/x/web/model/geometry.js":      "// never document.body here, nor setTimeout\nexport const area = (b) => \"window.x\".length;\n",
	}))
	want(t, got)
}

func TestAListedLayerCrossingPassesAndOneNoLongerMadeIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		slCrossings:                              "# kept while the study is brought over\nstudies/x/web/image-browser/browser.js -> studies/x/web/ground-truth-tasks/tasks.js\nstudies/x/web/image-browser/browser.js : dynamic-import\nstudies/x/web/image-browser/browser.js : listens-to-log\nstudies/x/web/gone/y.js : misplaced\n",
		"studies/x/web/image-browser/browser.js": "import * as T from \"../ground-truth-tasks/tasks.js\";\nexport const mount = (shell) => import(T.at);\n",
	}))
	want(t, got,
		`^\.claudinite/local/packs/nor-finder/study-layer-crossings\.txt:4 .*browser\.js : listens-to-log is no longer made`,
		`^\.claudinite/local/packs/nor-finder/study-layer-crossings\.txt:5 .*gone/y\.js : misplaced is no longer made`,
	)
}

func TestTheTestStudyIsHeldToTheSameLayers(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("web-tests/studies/teststudy/web/"), map[string]string{
		"web-tests/studies/teststudy/web/page.js":                    "export const mount = () => {};\n",
		"web-tests/studies/teststudy/web/summary-box/summary.js":     "import { a } from \"../ground-truth-tasks/tasks.js\";\nexport function mount(shell) {}\n",
		"web-tests/studies/teststudy/web/ground-truth-tasks/rows.js": "export const blank = () => ({});\n",
	}))
	want(t, got,
		`^web-tests/studies/teststudy/web/page\.js:1 .*outside logic\.js`,
		`^web-tests/studies/teststudy/web/summary-box/summary\.js:1 .*imports \.\./ground-truth-tasks/tasks\.js`,
	)
}

func slRepoRoot(t *testing.T) string {
	t.Helper()
	_, file, _, _ := runtime.Caller(0)
	if real, err := filepath.EvalSymlinks(file); err == nil {
		file = real
	}
	top, err := exec.Command("git", "-C", filepath.Dir(file), "rev-parse", "--show-toplevel").Output()
	if err != nil {
		t.Skip("not inside the repository's checkout")
	}
	return strings.TrimSpace(string(top))
}

func TestTheLogicHasTheLogAndTheModelAndNoPanelAndNoPage(t *testing.T) {
	got := studyLayerFindings(t, map[string]string{
		"studies/x/web/logic.js":               "import * as G from \"./model/gt.js\";\nimport * as S from \"./summary-box/summary.js\";\nexport function mount(shell) { shell.gt.on(() => G.a); document.title = \"x\"; }\n",
		"studies/x/web/model/gt.js":            "export const a = 1;\n",
		"studies/x/web/summary-box/summary.js": "export function mount() {}\n",
	})
	want(t, got,
		`^studies/x/web/logic\.js:2 .*the logic imports only model/ and services/`,
		`^studies/x/web/logic\.js:3 .*reaches document\..*no page`,
	)
}

func TestThePanelFoldersAreTheLayouts(t *testing.T) {
	layout, err := os.ReadFile(filepath.Join(slRepoRoot(t), "web", "storage", "study_layout.json"))
	if err != nil {
		t.Skip("web/storage/study_layout.json is not in this checkout")
	}
	var names []string
	for _, m := range regexp.MustCompile(`"module":\s*"web/([a-z-]+)/`).FindAllSubmatch(layout, -1) {
		names = append(names, string(m[1]))
	}
	if strings.Join(names, " ") != strings.Join(slPanels, " ") {
		t.Fatalf("the layout's panel folders are %q, the check's slPanels %q", names, slPanels)
	}
}

func TestTheRepositoryWithItsCrossingsListIsSilent(t *testing.T) {
	root := slRepoRoot(t)
	ls, err := exec.Command("git", "-C", root, "ls-files").Output()
	if err != nil {
		t.Fatal(err)
	}
	tracked, scripts := strings.Split(strings.TrimSpace(string(ls)), "\n"), 0
	for _, f := range tracked {
		if slScript.MatchString(f) {
			scripts++
		}
	}
	if scripts < 50 {
		t.Fatalf("only %d study scripts are tracked; the sweep has lost the studies", scripts)
	}
	var out []string
	for _, f := range studyLayersApart((&checksdk.Fake{Tracked: tracked}).Repo(root)) {
		out = append(out, f.Path+":"+strconv.Itoa(f.Line)+" "+f.Sentence)
	}
	want(t, out)
}

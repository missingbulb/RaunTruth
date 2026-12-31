package checks

import (
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"slices"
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

// a layered study: the page module lists its parts, which reach the model and nothing of each other
func cleanStudy(dir string) map[string]string {
	return map[string]string{
		dir + "x.js":                        "import * as G from \"./model/gt_actions.js\";\nimport { go } from \"./services/engine.js\";\nimport * as layer from \"./model-view-layer/layer.js\";\nimport * as tasks from \"./ground-truth-tasks/tasks.js\";\nexport const parts = {\n  \"model-view-layer\": layer,\n  \"ground-truth-tasks\": tasks,\n};\nexport const shared = { blank: G.blank, says: \"tasks and layer\", tasks: 1 };\nexport function mount(shell) { shell.gt.on(() => go()); }\n",
		dir + "model/gt_actions.js":         "import { area } from \"./geometry.js\";\nexport function document(m) { return m; }\nexport const blank = () => ({ items: [] });\n",
		dir + "model/geometry.js":           "export const area = (b) => b.w * b.h;\n",
		dir + "services/engine.js":          "import { blank } from \"../model/gt_actions.js\";\nexport const go = () => import(\"https://cdn.example/engine.js\");\n",
		dir + "model-view-layer/layer.js":   "import { area } from \"../model/geometry.js\";\nimport { look } from \"./look.js\";\nexport function mount(shell, x) { const own = {}; own.drawn = 1; if (x.seen === 1) look(); }\n",
		dir + "model-view-layer/look.js":    "export const look = () => {};\n",
		dir + "ground-truth-tasks/tasks.js": "import * as G from \"../model/gt_actions.js\";\nexport const mount = (shell, x) => ({ step: () => shell.gt.act(G.blank()) });\n",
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

func TestAPartImportingAnotherPartOrServicesIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/model-edit-layer/edit.js": "import * as MV from \"../model-view-layer/layer.js\";\nimport { go } from \"../services/engine.js\";\nexport function mount(shell, x) {}\n",
	}))
	want(t, got,
		`^studies/x/web/model-edit-layer/edit\.js:1 studies/x/web/model-edit-layer/edit\.js imports \.\./model-view-layer/layer\.js: a part imports only its own folder and model/$`,
		`^studies/x/web/model-edit-layer/edit\.js:2 .*imports \.\./services/engine\.js: a part imports only`,
	)
}

func TestModelImportingAPartOrReachingThePageIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/model/geometry.js": "import { look } from \"../model-view-layer/look.js\";\nexport const area = (b) => document.body.clientWidth;\nconst later = setTimeout;\n",
	}))
	want(t, got,
		`^studies/x/web/model/geometry\.js:1 .*imports \.\./model-view-layer/look\.js: model/ imports only model/$`,
		`^studies/x/web/model/geometry\.js:2 .*reaches document\.: model/ is plain calculation`,
		`^studies/x/web/model/geometry\.js:3 .*reaches setTimeout: model/`,
	)
}

func TestAnImportLeavingTheStudysWebIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/model-view-layer/look.js": "import { s } from \"../../../../web/storage/files.js\";\nexport const look = 1;\n",
	}))
	want(t, got, `^studies/x/web/model-view-layer/look\.js:1 .*imports \.\./\.\./\.\./\.\./web/storage/files\.js`)
}

func TestAScriptInAnUnknownFolderOrBesideThePageModuleIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/helpers/y.js": "export const y = 1;\n",
		"studies/x/web/extra.js":     "export const z = 1;\n",
	}))
	want(t, got,
		`^studies/x/web/extra\.js:1 .*outside the page module.*: a study's script sits`,
		`^studies/x/web/helpers/y\.js:1 .*outside the page module`,
	)
}

func TestThePageModuleCallingIntoAPartIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/x.js": "import * as layer from \"./model-view-layer/layer.js\";\nimport { look as seen } from \"./model-view-layer/look.js\";\nexport const parts = { \"model-view-layer\": layer };\nexport function mount() {\n  layer.redraw();\n  seen();\n}\n",
	}))
	want(t, got,
		`^studies/x/web/x\.js:5 .*uses the part's layer other than by listing it`,
		`^studies/x/web/x\.js:6 .*uses the part's seen other than by listing it`,
	)
}

func TestAPartListeningToTheLogIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/summary-box/summary.js": "export function mount(shell, x) {\n  shell.gt.on(() => {});\n  const { gt } = shell;\n  gt.on(() => {});\n}\n",
	}))
	want(t, got,
		`^studies/x/web/summary-box/summary\.js:2 .*listens to the log: only the page module`,
		`^studies/x/web/summary-box/summary\.js:4 .*listens to the log`,
	)
}

func TestAPartWritingSharedIsFoundUnderWhateverNameItTakesIt(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/summary-box/summary.js": "export function mount(shell, mg) {\n  Object.assign(mg, { list });\n  if (mg.list === 1) mg.count += 1;\n  mg[\"k\"] = 2;\n  delete mg.list;\n  const f = (y) => mg.x;\n}\n",
		"studies/x/web/context-menu/menu.js":   "export function mount(shell, bs) {\n  bs.menuAt = () => {};\n  const other = {}; other.bs = 1;\n}\n",
	}))
	want(t, got,
		`^studies/x/web/context-menu/menu\.js:2 .*writes to shared \(bs\)`,
		`^studies/x/web/summary-box/summary\.js:2 .*writes to shared \(mg\)`,
		`^studies/x/web/summary-box/summary\.js:3 .*writes to shared \(mg\)`,
		`^studies/x/web/summary-box/summary\.js:4 .*writes to shared \(mg\)`,
		`^studies/x/web/summary-box/summary\.js:5 .*writes to shared \(mg\)`,
	)
}

func TestAPartsDynamicImportOfANameIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/summary-box/summary.js": "const where = \"./a.js\";\nexport function mount(shell, x) { return import(where); }\n",
	}))
	want(t, got, `^studies/x/web/summary-box/summary\.js:2 .*imports a file it names only at run time`)
}

func TestAnImportOrACallInACommentOrAStringIsNot(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		"studies/x/web/summary-box/summary.js": "// import { a } from \"../model-view-layer/layer.js\";\n/* shell.gt.on(() => {}) */\nexport function mount(shell, x) {}\n",
		"studies/x/web/model/geometry.js":      "// never document.body here, nor setTimeout\nexport const area = (b) => \"window.x\".length;\n",
	}))
	want(t, got)
}

func TestAListedLayerCrossingPassesAndOneNoLongerMadeIsFound(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("studies/x/web/"), map[string]string{
		slCrossings:                              "# kept while the study is brought over\nstudies/x/web/model-edit-layer/edit.js -> studies/x/web/model-view-layer/layer.js\nstudies/x/web/model-edit-layer/edit.js : writes-shared\nstudies/x/web/model-edit-layer/edit.js : listens-to-log\nstudies/x/web/gone/y.js : misplaced\n",
		"studies/x/web/model-edit-layer/edit.js": "import * as MV from \"../model-view-layer/layer.js\";\nexport function mount(shell, x) { x.a = 1; x.b = 2; }\n",
	}))
	want(t, got,
		`^\.claudinite/local/packs/nor-finder/study-layer-crossings\.txt:4 .*edit\.js : listens-to-log is no longer made`,
		`^\.claudinite/local/packs/nor-finder/study-layer-crossings\.txt:5 .*gone/y\.js : misplaced is no longer made`,
	)
}

func TestTheTestStudyIsHeldToTheSameLayers(t *testing.T) {
	got := studyLayerFindings(t, with(cleanStudy("web-tests/studies/teststudy/web/"), map[string]string{
		"web-tests/studies/teststudy/web/teststudy.js":               "export const parts = {};\n",
		"web-tests/studies/teststudy/web/summary-box/summary.js":     "import { a } from \"../ground-truth-tasks/tasks.js\";\nexport function mount(shell, fx) {}\n",
		"web-tests/studies/teststudy/web/ground-truth-tasks/rows.js": "export const blank = () => ({});\n",
	}))
	want(t, got,
		`^web-tests/studies/teststudy/web/summary-box/summary\.js:1 .*imports \.\./ground-truth-tasks/tasks\.js`,
		`^web-tests/studies/teststudy/web/x\.js:1 .*outside the page module`,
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

func TestALogicModuleHasTheLogAndTheModelAndNoPart(t *testing.T) {
	got := studyLayerFindings(t, map[string]string{
		"studies/x/web/logic.js":                  "import * as G from \"./model/gt.js\";\nimport * as layer from \"./model-view-layer/layer.js\";\nimport { page } from \"./x.js\";\nexport function mount(shell) { shell.gt.on(() => G.a); document.title = \"x\"; }\n",
		"studies/x/web/x.js":                      "import * as logic from \"./logic.js\";\nexport function mount() {}\n",
		"studies/x/web/model/gt.js":               "export const a = 1;\n",
		"studies/x/web/model-view-layer/layer.js": "import { l } from \"../logic.js\";\n",
	})
	want(t, got,
		`^studies/x/web/logic\.js:2 .*the logic imports only model/ and services/`,
		`^studies/x/web/logic\.js:3 .*the logic imports only model/ and services/`,
		`^studies/x/web/logic\.js:4 .*reaches document\..*no page`,
		`^studies/x/web/model-view-layer/layer\.js:1 .*a part imports only`,
		`^studies/x/web/x\.js:1 .*the page module imports`,
	)
}

func TestThePartSlotsAreTheShells(t *testing.T) {
	text, err := os.ReadFile(filepath.Join(slRepoRoot(t), "web", "study", "shell.js"))
	if err != nil {
		t.Skip("web/study/shell.js is not in this checkout")
	}
	block := regexp.MustCompile(`(?s)\nconst PARTS = \{(.*?)\n\};`).FindSubmatch(text)
	if block == nil {
		t.Fatal("web/study/shell.js has no PARTS literal")
	}
	var names []string
	for _, m := range regexp.MustCompile(`(?m)^\s*"([a-z-]+)":`).FindAllSubmatch(block[1], -1) {
		names = append(names, string(m[1]))
	}
	layout, err := os.ReadFile(filepath.Join(slRepoRoot(t), "web", "storage", "study_layout.json"))
	if err != nil {
		t.Fatal(err)
	}
	for _, m := range regexp.MustCompile(`"module":\s*"web/([a-z-]+)/`).FindAllSubmatch(layout, -1) {
		if name := string(m[1]); !slices.Contains(names, name) {
			names = append(names, name)
		}
	}
	if strings.Join(names, " ") != strings.Join(slParts, " ") {
		t.Fatalf("the shell's part and panel folders are %q, the check's slParts %q", names, slParts)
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

package checks

import (
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"

	"claudinite.com/checksdk"
)

// a world module defining a few intents, and handing out its context as well
const aaaWorldFixture = `export { until, idle } from "./page_until.mjs";
export const look = (page, fn, arg) => page.evaluate(fn, arg);
export const act = (page, fn, arg) => page.evaluate(fn, arg);
export async function testWorld() {
  const device = {
    signedInAs(user) { return device; },
    opens: (study) => device.visits("/web/" + study),
    async visits(address) { return (await device.context()).newPage(); },
    async context() { return ctx; },
  };
  return { device: () => device, user: (email) => ({ email }) };
}
`

// the check's findings over files written under a fresh root, as path: sentence, and the census it holds the files to
func aaaRun(t *testing.T, files map[string]string) []string {
	t.Helper()
	root := t.TempDir()
	all := map[string]string{"web-tests/world.mjs": aaaWorldFixture, "web-tests/page_until.mjs": "export const until = () => 1;\n"}
	for rel, text := range files {
		all[rel] = text
	}
	var tracked []string
	for rel, text := range all {
		p := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
		tracked = append(tracked, rel)
	}
	out := []string{}
	for _, f := range testsAAAOrExplained((&checksdk.Fake{Tracked: tracked}).Repo(root)) {
		out = append(out, f.Path+": "+f.Sentence)
	}
	sort.Strings(out)
	return out
}

func aaaAbout(found []string, path string) []string {
	var out []string
	for _, f := range found {
		if strings.HasPrefix(f, path+": ") {
			out = append(out, f)
		}
	}
	return out
}

const aaaPlainDriver = `// Drives a page: Ada opens TestStudy and runs it.
import { testWorld, look, act, until } from "./world.mjs";
import fs from "node:fs";
const [answers] = process.argv.slice(2);
const w = await testWorld({ answers: JSON.parse(fs.readFileSync(answers, "utf8")) });
const page = await w.device().signedInAs(w.user("ada@acme.example")).opens("teststudy");
const again = await w.device().opens("teststudy");
await page.click("#run");
await act(page, () => { document.querySelector("#list").scrollTo(0, 99); document.querySelector("#n").value = "3"; });
await until(page, () => document.querySelector("#status").textContent.startsWith("Done"));
const shown = await look(page, () => [...document.querySelectorAll(".row")].map((r) => r.textContent.trim()));
console.log(JSON.stringify({ shown, kept: await look(page, () => localStorage.getItem("acme")) }));
`

func TestAPlainDriverAndItsTestAreAAAWithTheirDevicesAndLoadsCounted(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"web-tests/plain_driver.mjs": aaaPlainDriver,
		"web-tests/test_plain_page.py": "\"\"\"Ada runs TestStudy (plain_driver.mjs).\"\"\"\nimport json\nimport numpy as np\n" +
			"from drivers import run_driver\n\ndef test_it(tmp_path):\n    run_driver('plain_driver.mjs', tmp_path)\n",
		"dev/tools/build/drivers.py": "import subprocess\n",
	})
	if len(found) != 2 || !strings.Contains(found[1], "lacks the line web-tests/test_plain_page.py: playwright-aaa, 2 devices, 2 page loads") {
		t.Fatalf("got %q", found)
	}
}

func TestRawPageCallsWritesInAReadAndRawFakesAreFound(t *testing.T) {
	code := aaaBlankLiterals(`const page = await w.device().opens("teststudy");
const ctx = await w.device().context();
await page.evaluate(() => 1);
await look(page, () => localStorage.setItem("k", "v"));
await look(page, () => { window.acme = 1; });
await act(page, () => { el.value = "3"; el.style.color = "red"; });
w.drive.hold = () => null;
const { writes } = w;
const t0 = performance.now(); setTimeout(() => 1, 5);
`)
	got := aaaPageCode(code, map[string]bool{"device": true, "opens": true})
	want := []string{"calls .setItem() in the page", "sets .acme in the page", "sets .color in the page", "calls .context()",
		"calls .evaluate()", "calls .now()", "sets .hold", "reaches the raw drive", "takes the raw writes", "calls setTimeout()"}
	if strings.Join(got, "|") != strings.Join(want, "|") {
		t.Fatalf("got  %q\nwant %q", got, want)
	}
}

func TestEveryReasonAFileGivesIsCountedOnceAndItsDriverIsAMechanism(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"web-tests/raw_driver.mjs":   "import { pw, launch } from \"./harness.mjs\";\nimport cp from \"node:child_process\";\nconst b = await launch(pw);\nawait b.newContext();\n",
		"web-tests/harness.mjs":      "import { chromium } from \"playwright\";\nexport const pw = chromium;\n",
		"web-tests/test_raw_page.py": "from drivers import run_driver\n\ndef test_it():\n    run_driver('raw_driver.mjs')\n",
	})
	got := aaaAbout(found, "web-tests/raw_driver.mjs")
	if len(got) != 1 || !strings.Contains(got[0], "imports web-tests/harness.mjs (imports playwright); imports node:child_process; calls .newContext()") {
		t.Fatalf("got %q", got)
	}
	if !strings.Contains(strings.Join(found, "\n"), "lacks the line web-tests/test_raw_page.py: playwright-other, 0 devices, 0 page loads") {
		t.Fatalf("the census does not call the test playwright-other: %q", found)
	}
}

func TestAMechanismSayingHowItWorksOrUsingAnInstrumentThatDoesIsNotFound(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"web-tests/said_driver.mjs":        "// How it works: reads the heap over CDP after each round.\nimport { testWorld } from \"./world.mjs\";\nconst w = await testWorld();\nconst p = await w.device().opens();\nawait p.evaluate(() => 1);\n",
		"web-tests/counted_driver.mjs":     "import { counts } from \"./instruments/counts.mjs\";\nimport { testWorld } from \"./world.mjs\";\n",
		"web-tests/unsaid_driver.mjs":      "import { pixels } from \"./instruments/pixels.mjs\";\nimport { testWorld } from \"./world.mjs\";\n",
		"web-tests/instruments/counts.mjs": "// How it works: wraps the canvas's drawing calls before the page's scripts run, and counts them.\nexport const counts = () => 1;\n",
		"web-tests/instruments/pixels.mjs": "// Reads a canvas's pixels.\nexport const pixels = () => 1;\n",
	})
	var drivers []string
	for _, f := range found {
		if strings.Contains(f, "_driver.mjs: ") {
			drivers = append(drivers, f)
		}
	}
	if len(drivers) != 1 || !strings.Contains(drivers[0], "web-tests/unsaid_driver.mjs: ") || !strings.Contains(drivers[0], "uses the instrument web-tests/instruments/pixels.mjs") {
		t.Fatalf("got %q", drivers)
	}
}

func TestAPythonTestIsCategorisedByWhatItImportsAndNeverJudged(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"lab/tests/test_unit.py":            "import numpy as np\nfrom acme import measure\n",
		"lab/acme.py":                       "import json\n",
		"lab/tests/test_spawning_unit.py":   "from tool import measure\n",
		"lab/tool.py":                       "import subprocess\n",
		"lab/tests/fixture.py":              "import subprocess\n",
		"lab/tests/test_through_fixture.py": "from fixture import run_check\n",
		"lab/tests/test_globs.py":           "import pathlib\nfiles = pathlib.Path('.').rglob('*.py')\n",
		"dev/tools/live-site/test_live.py":  "import subprocess\n",
	})
	got := strings.Join(found, "\n")
	for _, want := range []string{"lacks the line lab/tests/test_unit.py: python-unit",
		"lacks the line lab/tests/test_spawning_unit.py: process", "lacks the line lab/tests/test_through_fixture.py: process",
		"lacks the line lab/tests/test_globs.py: repo-scan", "lacks the line dev/tools/live-site/test_live.py: process"} {
		if !strings.Contains(got, want) {
			t.Errorf("no %q in\n%s", want, got)
		}
	}
	if strings.Contains(got, "is not plain") {
		t.Errorf("a Python test judged:\n%s", got)
	}
}

func TestACensusSayingATestAsItIsNotIsFoundLineByLine(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"lab/tests/test_unit.py":                        "import json\n",
		"dev/tools/test-image/test_kinds.GENERATED.txt": aaaCensusHeader + "\nlab/tests/test_gone.py: aaa\nlab/tests/test_unit.py: python-unit\n",
		"studies/acme/algorithm-tests/test_acme.py":     "import json\n",
	})
	want := []string{
		"dev/tools/test-image/test_kinds.GENERATED.txt: dev/tools/test-image/test_kinds.GENERATED.txt says a test's kind as it no longer is: lab/tests/test_gone.py: aaa",
		"studies/acme/test-records/test_kinds.GENERATED.txt: studies/acme/test-records/test_kinds.GENERATED.txt lacks the line " + aaaCensusHeader,
		"studies/acme/test-records/test_kinds.GENERATED.txt: studies/acme/test-records/test_kinds.GENERATED.txt lacks the line studies/acme/algorithm-tests/test_acme.py: python-unit",
	}
	if strings.Join(found, "\n") != strings.Join(want, "\n") {
		t.Fatalf("got\n%s\nwant\n%s", strings.Join(found, "\n"), strings.Join(want, "\n"))
	}
}

func TestAnAnswerHeldThroughTheWorldIsReleasedAsAnIntent(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"web-tests/world.mjs": aaaWorldFixture + "export { held } from \"./held.mjs\";\n",
		"web-tests/held.mjs": "export function held() {\n  let go;\n  const free = new Promise((ok) => { go = ok; });\n" +
			"  return { hold() { return free; }, release() { go(); } };\n}\n",
		"web-tests/held_driver.mjs": "import { testWorld, held } from \"./world.mjs\";\nconst w = await testWorld();\n" +
			"const page = await w.device().opens(\"teststudy\");\nconst h = held();\nawait page.click(\"#run\");\nh.release();\n",
	})
	if got := aaaAbout(found, "web-tests/held_driver.mjs"); len(got) != 0 {
		t.Fatalf("got %q", got)
	}
}

func TestAnImageDrawnThroughTheWorldIsAnIntent(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"web-tests/world.mjs":  aaaWorldFixture + "export { image } from \"./images.mjs\";\n",
		"web-tests/images.mjs": "export const image = {\n  png: (name, { width = 8 } = {}) => ({ name, width }),\n};\n",
		"web-tests/drawn_driver.mjs": "import { testWorld, image } from \"./world.mjs\";\nconst w = await testWorld();\n" +
			"const page = await w.device().opens(\"teststudy\");\nawait page.setInputFiles(\"#file\", image.png(\"a.png\"));\n",
	})
	if got := aaaAbout(found, "web-tests/drawn_driver.mjs"); len(got) != 0 {
		t.Fatalf("got %q", got)
	}
}

func TestAStudysStandInArrangingThroughTheWorldIsAKitItsDriversMayImport(t *testing.T) {
	kit := "import { testWorld } from \"../../../web-tests/world.mjs\";\nimport http from \"node:http\";\n" +
		"export async function acmeWorld() { const w = await testWorld(); return Object.assign(w, { answering(m) { return w; } }); }\n"
	driver := "// Drives Acme's page.\nimport { acmeWorld } from \"./stand_in.mjs\";\nconst w = await acmeWorld();\nw.answering(1);\n"
	found := aaaRun(t, map[string]string{
		"studies/acme/web-tests/stand_in.mjs":      kit,
		"studies/acme/web-tests/acme_driver.mjs":   driver,
		"studies/beta/web-tests/stand_in.mjs":      "import { chromium } from \"playwright\";\nexport async function betaWorld() { return { answering() {} }; }\n",
		"studies/beta/web-tests/beta_driver.mjs":   strings.ReplaceAll(strings.ReplaceAll(driver, "acme", "beta"), "Acme", "Beta"),
		"studies/gamma/web-tests/helper.mjs":       strings.ReplaceAll(kit, "acme", "gamma"),
		"studies/gamma/web-tests/gamma_driver.mjs": "import { gammaWorld } from \"./helper.mjs\";\nconst w = await gammaWorld();\n",
	})
	var drivers []string
	for _, f := range found {
		if strings.Contains(f, "_driver.mjs: ") {
			drivers = append(drivers, f)
		}
	}
	if len(drivers) != 2 || !strings.Contains(drivers[0], "beta_driver.mjs: ") || !strings.Contains(drivers[0], "(imports playwright)") ||
		!strings.Contains(drivers[1], "gamma_driver.mjs: ") {
		t.Fatalf("got %q", drivers)
	}
}

// the reasons a page driver's own code gives, through the check's whole run: the driver imports the world and a page
func aaaDriverWhy(t *testing.T, files map[string]string, body string) []string {
	t.Helper()
	all := map[string]string{"web-tests/acme_driver.mjs": "import { testWorld, look, act, until } from \"./world.mjs\";\n" +
		"const w = await testWorld();\nconst page = await w.device().opens(\"teststudy\");\n" + body}
	for k, v := range files {
		all[k] = v
	}
	return aaaAbout(aaaRun(t, all), "web-tests/acme_driver.mjs")
}

func TestAModulesNamesCountAlikeCalledThroughItsNamespaceOrTakenApart(t *testing.T) {
	kit := map[string]string{"web-tests/acme_steps.mjs": "export async function step(page) { return page; }\n"}
	if got := aaaDriverWhy(t, kit, "import * as K from \"./acme_steps.mjs\";\nawait K.step(page);\n"); len(got) != 0 {
		t.Errorf("a helper's name called through its namespace: %q", got)
	}
	got := aaaDriverWhy(t, nil, "const { evaluate: run } = page;\nawait run(() => 1);\n")
	if len(got) != 1 || !strings.Contains(got[0], "calls .evaluate()") {
		t.Errorf("a raw call taken apart: %q", got)
	}
}

func TestAnOptionalCallIsACall(t *testing.T) {
	got := aaaDriverWhy(t, nil, "await page.evaluate?.(() => 1);\nawait look?.(page, () => { window.acme = 1; });\n")
	if len(got) != 1 || !strings.Contains(got[0], "calls .evaluate()") || !strings.Contains(got[0], "sets .acme in the page") {
		t.Errorf("got %q", got)
	}
}

func TestASpreadOrAFreshObjectAssignedReadsAndAnAssignOntoThePageWrites(t *testing.T) {
	if got := aaaDriverWhy(t, nil, "const rows = () => [1];\nconst all = [...rows()];\n"+
		"const s = await look(page, () => Object.assign({}, { ...document.body.dataset }));\n"); len(got) != 0 {
		t.Errorf("reads: %q", got)
	}
	got := aaaDriverWhy(t, nil, "await act(page, () => Object.assign(document.body.style, { color: \"red\" }));\n")
	if len(got) != 1 || !strings.Contains(got[0], "sets through Object.assign in the page") {
		t.Errorf("a write: %q", got)
	}
}

func TestOnlyTheFunctionGivenToLookRunsInThePage(t *testing.T) {
	got := aaaDriverWhy(t, nil, "const n = await look(page, (k) => document.title + k, w.drive.files());\n")
	if len(got) != 1 || !strings.Contains(got[0], "reaches the raw drive") || strings.Contains(got[0], "in the page") {
		t.Errorf("got %q", got)
	}
}

func TestPlainLibraryAndDateMethodsArePlain(t *testing.T) {
	if got := aaaDriverWhy(t, nil, "const y = new Date(0).getUTCFullYear() + new Date(0).getMonth() + Math.sin(1);\n"+
		"const same = Buffer.compare(Buffer.from(\"a\"), Buffer.from(\"a\"));\nconst m = new Map(); m.set(1, 2);\n"); len(got) != 0 {
		t.Errorf("got %q", got)
	}
}

func TestAnIntentWhoseParametersHoldParenthesesIsAnIntent(t *testing.T) {
	world := aaaWorldFixture + "export const kit = {\n  ready(page, { within = limit(2) } = {}) { return page; },\n" +
		"  settles: async (page, at = when(1)) => page,\n};\n"
	got := aaaDriverWhy(t, map[string]string{"web-tests/world.mjs": world}, "await kit.ready(page);\nawait kit.settles(page);\n")
	if len(got) != 0 {
		t.Errorf("got %q", got)
	}
}

func TestAFindingSaysEveryReason(t *testing.T) {
	got := aaaDriverWhy(t, nil, "await page.evaluate(() => 1);\nawait page.route(\"x\");\nawait page.addInitScript(\"x\");\n"+
		"await page.exposeFunction(\"x\");\nawait page.screenshot();\nawait page.waitForTimeout(1);\n")
	if len(got) != 1 || strings.Contains(got[0], "more") || !strings.Contains(got[0], "calls .waitForTimeout()") {
		t.Errorf("got %q", got)
	}
}

func TestAHelperAPageDriverImportsIsJudgedAsTheDriver(t *testing.T) {
	seed := map[string]string{
		"web-tests/acme_seed.mjs": "export async function seed(page) { await page.addInitScript(() => 1); }\n",
		"web-tests/test_acme_unit.mjs": "import { seed } from \"./acme_seed.mjs\";\nimport assert from \"node:assert/strict\";\n" +
			"assert.equal(typeof seed, \"function\");\n",
	}
	found := aaaRun(t, map[string]string{"web-tests/acme_driver.mjs": "import { testWorld } from \"./world.mjs\";\n" +
		"import { seed } from \"./acme_seed.mjs\";\nconst w = await testWorld();\nawait seed(await w.device().opens(\"teststudy\"));\n",
		"web-tests/acme_seed.mjs": seed["web-tests/acme_seed.mjs"], "web-tests/test_acme_unit.mjs": seed["web-tests/test_acme_unit.mjs"]})
	got := aaaAbout(found, "web-tests/acme_driver.mjs")
	if len(got) != 1 || !strings.Contains(got[0], "imports web-tests/acme_seed.mjs (calls .addInitScript())") {
		t.Errorf("the driver: %q", got)
	}
	if got := aaaAbout(found, "web-tests/test_acme_unit.mjs"); len(got) != 0 {
		t.Errorf("a unit test is not judged: %q", got)
	}
}

func TestEachTestFileHasOneCategoryAndOnlyPlaywrightOnesAreJudged(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"web-tests/plain_driver.mjs":   aaaPlainDriver,
		"web-tests/test_plain_page.py": "from drivers import run_driver\n\ndef test_it():\n    run_driver('plain_driver.mjs')\n",
		"web-tests/raw_driver.mjs":     "import { testWorld } from \"./world.mjs\";\nconst w = await testWorld();\nawait (await w.device().opens()).evaluate(() => 1);\n",
		"web-tests/test_raw_page.py":   "from drivers import run_driver\nimport subprocess\n\ndef test_it():\n    run_driver('raw_driver.mjs')\n",
		"lab/tests/test_spawns.py":     "import subprocess\nimport os\nfor d in os.walk('.'):\n    pass\n",
		"lab/tests/test_walks.py":      "import os\nfor d in os.walk('.'):\n    pass\n",
		"web-tests/py_driver.mjs": "import \"./cdn_from_node_modules.mjs\";\nimport fs from \"node:fs\";\n" +
			"const entry = require.resolve(\"pyodide/pyodide.mjs\");\nfor (const s of fs.readdirSync(\"studies\")) console.log(s);\n",
		"web-tests/cdn_from_node_modules.mjs": "export const x = 1;\n",
		"web-tests/test_py_runs.py":           "from drivers import run_driver\nimport os\n\ndef test_it():\n    run_driver('py_driver.mjs')\n",
		"web-tests/test_names.mjs":            "import fs from \"node:fs\";\nimport assert from \"node:assert/strict\";\nassert.ok(fs.existsSync(\"web\"));\n",
		"web-tests/test_names.py":             "from drivers import run_driver\n\ndef test_it():\n    run_driver('test_names.mjs')\n",
		"web-tests/test_tree.mjs":             "import fs from \"node:fs\";\nfs.readdirSync(\"web\");\n",
		"web-tests/test_tree.py":              "from drivers import run_driver\n\ndef test_it():\n    run_driver('test_tree.mjs')\n",
		"web-tests/test_inline.py":            "from drivers import run_driver\nrun_driver(None, node_args=['-e', 'x'])\n",
		"lab/tests/test_unit.py":              "import json\n",
	})
	got := strings.Join(found, "\n")
	for _, want := range []string{
		"lacks the line web-tests/test_plain_page.py: playwright-aaa, 2 devices, 2 page loads",
		"lacks the line web-tests/test_raw_page.py: playwright-other, 1 devices, 1 page loads",
		"lacks the line lab/tests/test_spawns.py: process", "lacks the line lab/tests/test_walks.py: repo-scan",
		"lacks the line web-tests/test_py_runs.py: node-pyodide", "lacks the line web-tests/test_names.py: node-unit",
		"lacks the line web-tests/test_tree.py: repo-scan", "lacks the line web-tests/test_inline.py: node-unit",
		"lacks the line lab/tests/test_unit.py: python-unit",
		"web-tests/raw_driver.mjs: web-tests/raw_driver.mjs is not plain arrange-act-assert (calls .evaluate())"} {
		if !strings.Contains(got, want) {
			t.Errorf("no %q in\n%s", want, got)
		}
	}
	if n := strings.Count(got, "is not plain"); n != 1 {
		t.Errorf("%d files judged, not the one playwright driver:\n%s", n, got)
	}
}

func TestTheEngineARunNamesIsReadLikeItsArguments(t *testing.T) {
	got := aaaDriverWhy(t, nil, "const engine = process.env.PW_ENGINE || \"chromium\";\nconst home = process.env.HOME;\n")
	if len(got) != 1 || !strings.Contains(got[0], "(reads process.env.HOME)") {
		t.Errorf("got %q", got)
	}
}

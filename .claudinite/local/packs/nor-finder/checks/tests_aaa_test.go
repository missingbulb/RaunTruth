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
	if len(found) != 2 || !strings.Contains(found[1], "lacks the line web-tests/test_plain_page.py: aaa, 2 devices, 2 page loads") {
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
	if !strings.Contains(strings.Join(found, "\n"), "lacks the line web-tests/test_raw_page.py: mechanism, 0 devices, 0 page loads") {
		t.Fatalf("the census does not call the test a mechanism: %q", found)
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

func TestPythonTestsByWhatTheyImportAndRun(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"lab/tests/test_unit.py":            "\"\"\"A unit.\"\"\"\nimport numpy as np\nfrom acme import measure\n",
		"lab/acme.py":                       "import json\n",
		"lab/tests/test_spawning_unit.py":   "from tool import measure\n",
		"lab/tool.py":                       "import subprocess\n",
		"lab/tests/test_spawns.py":          "import subprocess\n",
		"lab/tests/test_walks.py":           "import os\nfor d in os.walk('.'):\n    pass\n",
		"lab/tests/test_said.py":            "\"\"\"How it works: runs the tool as a process on a drawn tree.\"\"\"\nimport subprocess\n",
		"lab/tests/fixture.py":              "\"\"\"How it works: a repo in tmp_path, the check run on it as a process.\"\"\"\nimport subprocess\n",
		"lab/tests/test_through_fixture.py": "from fixture import run_check\n",
		"lab/tests/test_inline.py":          "from drivers import run_driver\nrun_driver(None, node_args=['-e', 'x'])\n",
		"web-tests/test_study_runs.py":      "import subprocess\n",
		"web-tests/test_acme_page.py":       "from test_study_runs import answers, run\n",
	})
	got := strings.Join(found, "\n")
	for _, want := range []string{"lab/tests/test_spawns.py: lab/tests/test_spawns.py is not plain arrange-act-assert (imports subprocess)",
		"lab/tests/test_walks.py: lab/tests/test_walks.py is not plain arrange-act-assert (runs or scans: os.walk)",
		"lab/tests/test_inline.py: lab/tests/test_inline.py is not plain arrange-act-assert (runs or scans: run_driver(None; runs or scans: node_args=)",
		"lab/tests/test_spawning_unit.py is not plain arrange-act-assert (imports lab/tool.py (imports subprocess))",
		"lab/tests/test_spawning_unit.py is not plain arrange-act-assert (imports lab/tool.py (imports subprocess))",
		"lacks the line lab/tests/test_unit.py: aaa", "lacks the line lab/tests/test_said.py: mechanism"} {
		if !strings.Contains(got, want) {
			t.Errorf("no %q in\n%s", want, got)
		}
	}
	for _, not := range []string{"test_unit.py is not", "test_said.py is not", "test_through_fixture.py is not", "test_acme_page.py is not"} {
		if strings.Contains(got, not) {
			t.Errorf("%q in\n%s", not, got)
		}
	}
}

func TestACensusSayingATestAsItIsNotIsFoundLineByLine(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"lab/tests/test_unit.py":                        "import json\n",
		"dev/tools/test-image/test_kinds.GENERATED.txt": aaaCensusHeader + "\nlab/tests/test_gone.py: aaa\nlab/tests/test_unit.py: aaa\n",
		"studies/acme/algorithm-tests/test_acme.py":     "import json\n",
	})
	want := []string{
		"dev/tools/test-image/test_kinds.GENERATED.txt: dev/tools/test-image/test_kinds.GENERATED.txt says a test's kind as it no longer is: lab/tests/test_gone.py: aaa",
		"studies/acme/test-records/test_kinds.GENERATED.txt: studies/acme/test-records/test_kinds.GENERATED.txt lacks the line " + aaaCensusHeader,
		"studies/acme/test-records/test_kinds.GENERATED.txt: studies/acme/test-records/test_kinds.GENERATED.txt lacks the line studies/acme/algorithm-tests/test_acme.py: aaa",
	}
	if strings.Join(found, "\n") != strings.Join(want, "\n") {
		t.Fatalf("got\n%s\nwant\n%s", strings.Join(found, "\n"), strings.Join(want, "\n"))
	}
}

func TestANodeUnitTestIsPlainUntilItTimesOrScans(t *testing.T) {
	found := aaaRun(t, map[string]string{
		"web/formats/names.js":             "export const name = (s) => s;\n",
		"web-tests/test_names.mjs":         "import { name } from \"../web/formats/names.js\";\nimport assert from \"node:assert/strict\";\nassert.equal(name(\"a\"), \"a\");\nconst o = {}; o.k = 1;\n",
		"web-tests/test_names_timed.mjs":   "import { name } from \"../web/formats/names.js\";\nconst t = performance.now();\n",
		"web-tests/test_names_scanned.mjs": "import fs from \"node:fs\";\nfs.readdirSync(\"web\");\n",
	})
	var js []string
	for _, f := range found {
		if strings.Contains(f, ".mjs: ") {
			js = append(js, f)
		}
	}
	if len(js) != 2 || !strings.Contains(js[0], "test_names_scanned.mjs") || !strings.Contains(js[1], "test_names_timed.mjs") {
		t.Fatalf("got %q", js)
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
		"studies/beta/web-tests/stand_in.mjs":      "import http from \"node:http\";\nexport async function betaWorld() { return { answering() {} }; }\n",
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
	if len(drivers) != 2 || !strings.Contains(drivers[0], "beta_driver.mjs: ") || !strings.Contains(drivers[0], "imports node:http") ||
		!strings.Contains(drivers[1], "gamma_driver.mjs: ") {
		t.Fatalf("got %q", drivers)
	}
}

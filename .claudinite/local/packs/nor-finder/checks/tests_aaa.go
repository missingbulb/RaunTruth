package checks

import (
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"claudinite.com/checksdk"
)

// Each test file pytest runs has one category, derived from what it imports and runs, and written with it to the
// tests' generated census. The first that holds names it:
//
//	playwright-aaa / playwright-other  it runs a Node driver that reaches a browser (Playwright, the world, an instrument)
//	node-pyodide                       it runs Node code that loads Pyodide, Python run under Node
//	process                            it, or what it imports or runs, starts a process (subprocess, child_process)
//	repo-scan                          it, or what it imports or runs, walks the repo's files
//	node-unit                          it runs Node code
//	python-unit                        none of these
//
// The runtime the code under test runs in comes first, a browser, then Pyodide; then what reaches past the test's own
// process, a process started, then the tree walked; then where its own code runs, Node or Python.
//
// Only the playwright tests are judged. A page driver is plain arrange-act-assert, and its test playwright-aaa, when what
// it runs reaches only what may arrange, act and read: it arranges through the world (web-tests/world.mjs, what that
// module hands on, and a study's kit on it), acts with a person's verbs on the page, and reads the page through look(),
// a wait or a world inspector, the function run in the page reading and never writing. A module of the repo's it imports
// is judged as the driver is, its code counting against every driver that imports it, and the names it defines are its
// importer's to call however it reaches them. Everything is decided from the source, from imports and calls named on an
// allow-list, never from a run: a module, a call or a global that is not on a list makes the test playwright-other, and
// such a driver says how it works in a "How it works:" block at its head, or uses only instruments that do. The census
// also counts a playwright test's devices and page loads by call site, as pointers for a rethink.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "tests-aaa-or-explained",
		Tags:   []string{"world"},
		OnFail: "block",
		Why:    "a page test that only arranges a world, acts as a person would and reads what shows needs no explaining, and one that does more hides how it works unless it says so where a reader opens it",
		Run:    testsAAAOrExplained,
	})
}

const (
	aaaWorld        = "web-tests/world.mjs"
	aaaInstruments  = "web-tests/instruments/"
	aaaShellCensus  = "dev/tools/test-image/test_kinds.GENERATED.txt"
	aaaStudyCensus  = "test-records/test_kinds.GENERATED.txt"
	aaaBlock        = "How it works:"
	aaaCensusHeader = "# each test file: playwright-aaa, playwright-other (with its devices and page loads by call site), node-pyodide, process, repo-scan, node-unit or python-unit (tests-aaa-or-explained)"
)

var (
	aaaPyRoots  = regexp.MustCompile(`^(web-tests|studies|lab|dev/tools/test-image|dev/tools/live-site|\.claudinite/local/packs/nor-finder/tests)/(.*/)?test_[^/]+\.py$`)
	aaaJSTests  = regexp.MustCompile(`^(web-tests|studies/[^/]+/(web|algorithm)-tests)/([^/]+_driver|test_[^/]+)\.mjs$`)
	aaaStudyOf  = regexp.MustCompile(`^studies/([^/]+)/`)
	aaaJSImport = regexp.MustCompile(`(?m)(?:^|[;\s])(?:import|export)\s+(?:[\w$*{}\s,]+?\s+from\s+)?["']([^"']+)["']`)
	aaaJSDyn    = regexp.MustCompile(`\bimport\s*\(`)

	aaaMemberCall = regexp.MustCompile(`(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)\s*(?:\?\.\s*)?\(`)
	aaaMemberSet  = regexp.MustCompile(`[\w$\])]\s*(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)\s*(?:=[^=>]|\+=|-=|\*=|/=|%=|\|\|=|&&=|\?\?=|\+\+|--)`)
	aaaIndexSet   = regexp.MustCompile(`\]\s*(?:=[^=>]|\+=|-=|\*=|/=|\|\|=|&&=|\?\?=|\+\+|--)`)
	aaaAssign     = regexp.MustCompile(`\bObject\s*\.\s*assign\s*(?:\?\.\s*)?\(\s*(.)`)
	aaaRawHandle  = regexp.MustCompile(`(?:\?\.|\.)\s*(drive|google|browser)\b`)
	aaaDestruct   = regexp.MustCompile(`\{([^{}]*)\}\s*=[^=>]`)
	aaaLetApart   = regexp.MustCompile(`\b(?:const|let|var)\s*\{([^{}]*)\}\s*=[^=>]`)
	aaaRawNames   = map[string]bool{"drive": true, "google": true, "browser": true, "FILES": true, "python": true, "writers": true, "writes": true, "keptForever": true, "viewOnly": true, "sharedOut": true, "thumbs": true, "hidden": true}
	aaaBareCall   = regexp.MustCompile(`(?:^|[^\w$.])(fetch|setTimeout|setInterval|setImmediate|eval|require|Function)\s*(?:\?\.\s*)?\(`)
	aaaProcess    = regexp.MustCompile(`\bprocess\s*\.\s*([\w$]+)(?:\s*\.\s*([\w$]+))?`)
	aaaInPage     = regexp.MustCompile(`(?:(?:^|[^\w$.])(look|act|until)|\.(waitForFunction))\s*(?:\?\.\s*)?\(`)
	aaaJSScan     = regexp.MustCompile(`\.readdirSync\s*\(|\.opendirSync\s*\(|\.readdir\s*\(|\bglobSync\s*\(|\.glob\s*\(`)
	aaaJSPyodide  = regexp.MustCompile(`\bloadPyodide\b|pyodide/pyodide\.mjs`)
	aaaDevice     = regexp.MustCompile(`\.device\s*\(|(?:^|[^\w$.])open\s*\(`)
	aaaLoad       = regexp.MustCompile(`\.(?:opens|opensSetup|visits|reload|goto)\s*\(|(?:^|[^\w$.])(?:open|visitedAgain)\s*\(`)
	aaaArrowArgs  = regexp.MustCompile(`^(?:async\s*)?(?:[A-Za-z_$][\w$]*\s*=>|function\b)`)
	aaaMethodHead = regexp.MustCompile(`(?:^|[,{;\s])(?:async\s+)?(?:get\s+|set\s+)?\*?\s*([A-Za-z_$][\w$]*)\s*\(`)
	aaaPropHead   = regexp.MustCompile(`([A-Za-z_$][\w$]*)\s*:\s*(?:async\s*)?(\(|[A-Za-z_$][\w$]*\s*=>|function\b|[A-Za-z_$][\w$]*\s*[,}])`)
	aaaExported   = []*regexp.Regexp{
		regexp.MustCompile(`\bexport\s+(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)`),
		regexp.MustCompile(`\bexport\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)`),
		regexp.MustCompile(`\bexport\s*\{([^}]*)\}`),
	}
	aaaOwnDefined = regexp.MustCompile(`\b(?:(?:async\s+)?function\s*\*?\s*|const\s+|let\s+|var\s+|class\s+)([A-Za-z_$][\w$]*)`)

	aaaPyImport    = regexp.MustCompile(`(?m)^[ \t]*import[ \t]+([\w., \t]+)`)
	aaaPyFrom      = regexp.MustCompile(`(?m)^[ \t]*from[ \t]+(\.*[\w.]*)[ \t]+import\b`)
	aaaPyString    = regexp.MustCompile(`(?s)""".*?"""|'''.*?'''`)
	aaaPyLine      = regexp.MustCompile(`'[^'\n]*'|"[^"\n]*"`)
	aaaPyProcess   = regexp.MustCompile(`\bos\s*\.\s*(system|popen|fork|exec\w*|spawn\w*)\b`)
	aaaPyScan      = regexp.MustCompile(`\bos\s*\.\s*(walk|scandir|listdir)\b|\.(rglob|glob|iterdir)\s*\(`)
	aaaPyNode      = regexp.MustCompile(`\brun_driver\s*\(`)
	aaaPyDriver    = regexp.MustCompile(`["']([\w./-]+\.mjs)["']`)
	aaaKeywordCall = map[string]bool{"if": true, "for": true, "while": true, "switch": true, "catch": true, "function": true, "return": true, "typeof": true, "await": true, "new": true, "async": true, "get": true, "set": true}
)

// a person's verbs on the page, Playwright's reads of it, and plain JavaScript on values: what a test's own Node code
// may call
var aaaPageVerbs = aaaSet(`click dblclick fill press type hover focus check uncheck setChecked selectOption setInputFiles
tap dragTo dragAndDrop insertText down up move wheel clear setViewportSize dispatchEvent close
textContent innerText innerHTML inputValue getAttribute isVisible isHidden isChecked isDisabled isEnabled isEditable
count title url waitForSelector waitForFunction waitForURL waitForLoadState locator getByRole getByText getByLabel
getByTestId getByTitle getByPlaceholder first last nth all allTextContents allInnerTexts boundingBox waitFor isClosed`)

var aaaPlainJS = aaaSet(`map filter find findIndex findLast findLastIndex some every includes indexOf lastIndexOf join slice
concat flat flatMap reduce reduceRight sort toSorted toReversed toSpliced with fill reverse keys values entries from of
isArray fromEntries freeze isFrozen getOwnPropertyNames getPrototypeOf is parse stringify raw
startsWith endsWith trim trimStart trimEnd split replace replaceAll match matchAll test exec search at
toLowerCase toUpperCase padStart padEnd repeat toFixed toString toPrecision toLocaleString localeCompare normalize
charCodeAt codePointAt fromCharCode fromCodePoint substring charAt
round floor ceil abs min max sqrt cbrt hypot pow sign trunc log log2 log10 log1p exp expm1 sin cos tan asin acos atan
atan2 sinh cosh tanh random clz32 imul fround
isInteger isSafeInteger isFinite isNaN parseFloat parseInt
allSettled race any resolve then catch finally
toISOString toJSON getTime valueOf UTC getFullYear getMonth getDate getDay getHours getMinutes getSeconds
getMilliseconds getTimezoneOffset getUTCFullYear getUTCMonth getUTCDate getUTCDay getUTCHours getUTCMinutes
getUTCSeconds getUTCMilliseconds toDateString toTimeString toLocaleDateString toLocaleTimeString toUTCString
has get forEach union intersection difference symmetricDifference isSubsetOf isSupersetOf isDisjointFrom
push pop hasOwn hasOwnProperty next subarray encode decode
compare byteLength isBuffer readInt8 readInt16LE readInt16BE readInt32LE readInt32BE readFloatLE readFloatBE
readDoubleLE readDoubleBE readBigUInt64LE readBigUInt64BE`)

// what Node code, and only it, may call besides: its own collections changed, the test's files read, printing
var aaaNodeOnly = aaaSet(`shift unshift splice set add delete clear assign error warn exit readFileSync existsSync statSync
isDirectory isFile join resolve dirname basename extname relative fileURLToPath pathToFileURL createHash update digest
readUInt8 readUInt16LE readUInt32LE readUInt16BE readUInt32BE equals alloc`)

// reading the page from inside it
var aaaPageReads = aaaSet(`querySelector querySelectorAll getElementById getElementsByClassName getElementsByTagName
getElementsByName closest matches contains getAttribute hasAttribute getAttributeNames getBoundingClientRect
getClientRects getComputedStyle getPropertyValue checkVisibility item getItem key elementFromPoint elementsFromPoint
getRootNode compareDocumentPosition hasFocus getAnimations getComputedTiming`)

// the Python side of the world: the fixtures a page test's wrapper takes its site's answers and images from, through
// which it arranges as a driver does through world.mjs, and the runner of its Node code
var aaaPyWorld = aaaSet(`web-tests/test_study_runs.py`)

// a person's act made from inside the page, where no verb of Playwright's makes it
var aaaPageActs = aaaSet(`click focus blur scrollTo scrollBy scrollIntoView dispatchEvent select setSelectionRange requestSubmit
showModal show close`)
var aaaActSets = aaaSet(`value checked scrollTop scrollLeft selectedIndex`)

// what world.mjs hands out that is not an intent: the raw browser context and its handles
var aaaNotIntents = aaaSet(`context on newPage newContext evaluate evaluateHandle addInitScript route goto reload screenshot
exposeFunction exposeBinding waitForTimeout newCDPSession`)

// the kits world.mjs hands on whole: a world set up for a kind of test, or a surface's verbs, whose every name is an
// intent. Kept by hand: a module joins only once the owner approves it as world API.
var aaaKits = aaaSet(`web-tests/stand_in_drive.mjs web-tests/images.mjs web-tests/drive_open.mjs web-tests/annotating.mjs
web-tests/setup_images_page.mjs web-tests/held.mjs web-tests/gt_history_kit.mjs`)

// a study's own kit, its world built on world.mjs's: its drivers import it beside world.mjs, which cannot hand on a
// study's module
var aaaStudyKit = regexp.MustCompile(`^studies/[^/]+/web-tests/stand_in\.mjs$`)

// what a run says a driver through its environment, as it does through its arguments: where to put its pictures, and
// the browser engine under test
var aaaRunsArgs = aaaSet(`SHOTS PW_ENGINE`)

var aaaNodeModules = aaaSet(`path url fs crypto assert assert/strict buffer util zlib`)

// Python modules that start a process, and those that walk the tree
var aaaPyProcessMods = aaaSet(`subprocess multiprocessing`)
var aaaPyScanMods = aaaSet(`glob`)

var aaaPyTestSide = regexp.MustCompile(`(^|/)(web-tests|[^/]+-tests|tests)/|(^|/)(test_|conftest)[^/]*\.py$`)

func aaaSet(words string) map[string]bool {
	m := map[string]bool{}
	for _, w := range strings.Fields(words) {
		m[w] = true
	}
	return m
}

type aaaVerdict struct {
	page, process, scan, pyodide, node bool
	why                                []string
	devices, load                      int
	defines                            map[string]bool
}

type aaaJudge struct {
	repo    checksdk.Repo
	tracked map[string]bool
	pyNamed map[string][]string
	js, py  map[string]*aaaVerdict
	busy    map[string]bool
	intents map[string]bool
	trusted map[string]bool
}

func testsAAAOrExplained(repo checksdk.Repo) []checksdk.Finding {
	j := &aaaJudge{repo: repo, tracked: map[string]bool{}, pyNamed: map[string][]string{}, js: map[string]*aaaVerdict{},
		py: map[string]*aaaVerdict{}, busy: map[string]bool{}, intents: map[string]bool{}, trusted: map[string]bool{}}
	tracked := repo.Tracked()
	for _, f := range tracked {
		j.tracked[f] = true
		if strings.HasSuffix(f, ".py") {
			b := strings.TrimSuffix(path.Base(f), ".py")
			j.pyNamed[b] = append(j.pyNamed[b], f)
		}
	}
	j.worldAPI()
	var out []checksdk.Finding
	census := map[string][]string{}
	for _, f := range tracked {
		switch {
		case aaaJSTests.MatchString(f):
			v := j.jsVerdict(f)
			if !v.page || len(v.why) == 0 {
				continue
			}
			if !j.explained(f) && !j.delegated(v.why) {
				out = append(out, aaaFinding(f, v.why))
			}
		case aaaPyRoots.MatchString(f):
			at := aaaShellCensus
			if m := aaaStudyOf.FindStringSubmatch(f); m != nil {
				at = "studies/" + m[1] + "/" + aaaStudyCensus
			}
			census[at] = append(census[at], f+": "+j.category(f))
		}
	}
	return append(out, aaaWriteCensus(repo, census)...)
}

// a Python test file's category, with a playwright one's devices and page loads
func (j *aaaJudge) category(f string) string {
	own, drivers := j.pyTest(f)
	var page, other, process, scan, pyodide bool
	node := own.node || len(drivers) > 0
	devices, loads := 0, 0
	process, scan = own.process, own.scan
	for _, d := range drivers {
		v := j.jsVerdict(d)
		process, scan, pyodide = process || v.process, scan || v.scan, pyodide || v.pyodide
		if v.page {
			page = true
			other = other || len(v.why) > 0
			devices += v.devices
			loads += v.load
		}
	}
	switch {
	case page && other:
		return "playwright-other, " + strconv.Itoa(devices) + " devices, " + strconv.Itoa(loads) + " page loads"
	case page:
		return "playwright-aaa, " + strconv.Itoa(devices) + " devices, " + strconv.Itoa(loads) + " page loads"
	case pyodide:
		return "node-pyodide"
	case process:
		return "process"
	case scan:
		return "repo-scan"
	case node:
		return "node-unit"
	}
	return "python-unit"
}

func aaaFinding(f string, why []string) checksdk.Finding {
	return checksdk.Finding{Path: f,
		Sentence: f + " is not plain arrange-act-assert (" + strings.Join(why, "; ") + ") and says nowhere how it works",
		Fix: "arrange through web-tests/world.mjs, act with the page's verbs and read with look(), a wait or a world inspector; " +
			"or, where it measures or reaches past the world on purpose, open its header with `// How it works:` saying what it " +
			"measures or records, with what, against what, and what its cost is"}
}

// whether f says how it works in the comments it opens with
func (j *aaaJudge) explained(f string) bool {
	text, ok := j.repo.Read(f)
	return ok && strings.Contains(aaaHeader(text), aaaBlock)
}

// whether every reason is an instrument used that says how it works itself: a driver whose only mechanism is an
// instrument's points at it, and says no more
func (j *aaaJudge) delegated(why []string) bool {
	for _, w := range why {
		rest, ok := strings.CutPrefix(w, "uses the instrument ")
		if !ok || !j.explained(rest) {
			return false
		}
	}
	return len(why) > 0
}

// the census files as the tests are now: a line of a test the file lacks or says otherwise, and a line it holds of no
// test, each a finding naming the line to write or take out
func aaaWriteCensus(repo checksdk.Repo, census map[string][]string) []checksdk.Finding {
	var out []checksdk.Finding
	if _, ok := census[aaaShellCensus]; !ok {
		census[aaaShellCensus] = nil
	}
	var files []string
	for f := range census {
		files = append(files, f)
	}
	sort.Strings(files)
	for _, f := range files {
		want := map[string]bool{aaaCensusHeader: true}
		for _, l := range census[f] {
			want[l] = true
		}
		had, _ := repo.Read(f)
		have := map[string]bool{}
		for n, l := range strings.Split(had, "\n") {
			if l == "" {
				continue
			}
			have[l] = true
			if !want[l] {
				out = append(out, checksdk.Finding{Path: f, Line: n + 1, Sentence: f + " says a test's kind as it no longer is: " + l,
					Fix: "take the line out; the line the test has now, if any, is its own finding"})
			}
		}
		lines := append([]string{aaaCensusHeader}, census[f]...)
		sort.Strings(lines[1:])
		for _, l := range lines {
			if !have[l] {
				out = append(out, checksdk.Finding{Path: f, Sentence: f + " lacks the line " + l,
					Fix: "add it, in the file's sorted order after its first line: " + l})
			}
		}
	}
	return out
}

// the world's API: world.mjs alone is imported, or a study's kit that imports it, and every name they define or hand
// on, the fakes' knobs world.mjs hands out define and its kits define is an intent a test may call, but the raw handles
func (j *aaaJudge) worldAPI() {
	j.trusted[aaaWorld] = true
	named := []string{aaaWorld}
	for f := range j.tracked {
		text, ok := j.repo.Read(f)
		if !ok || !aaaStudyKit.MatchString(f) {
			continue
		}
		for _, m := range aaaJSImport.FindAllStringSubmatch(checksdk.StripComments(text), -1) {
			if path.Join(path.Dir(f), m[1]) == aaaWorld {
				j.trusted[f] = true
				named = append(named, f)
				break
			}
		}
	}
	if text, ok := j.repo.Read(aaaWorld); ok {
		for _, m := range aaaJSImport.FindAllStringSubmatch(checksdk.StripComments(text), -1) {
			to := path.Join(path.Dir(aaaWorld), m[1])
			if strings.HasPrefix(m[1], ".") && (strings.HasPrefix(to, "web-tests/fakes/") || aaaKits[to]) {
				named = append(named, to)
			}
		}
	}
	for _, f := range named {
		if text, ok := j.repo.Read(f); ok {
			for name := range aaaDefines(aaaBlankLiterals(checksdk.StripComments(text)), true) {
				j.intents[name] = true
			}
		}
	}
}

// the names code defines as callable: its methods, its functions held in properties, and what it exports, with own
// also its every top-level binding; never a raw handle's name
func aaaDefines(bare string, own bool) map[string]bool {
	names := map[string]bool{}
	add := func(name string) {
		name = strings.TrimSpace(name)
		if i := strings.LastIndex(name, " as "); i >= 0 {
			name = strings.TrimSpace(name[i+4:])
		}
		if name != "" && !aaaKeywordCall[name] && !aaaNotIntents[name] {
			names[name] = true
		}
	}
	for _, m := range aaaMethodHead.FindAllStringSubmatchIndex(bare, -1) {
		open := m[1] - 1
		if close := aaaClosing(bare, open); close > 0 && strings.HasPrefix(strings.TrimLeft(bare[close+1:], " \t\n"), "{") {
			add(bare[m[2]:m[3]])
		}
	}
	for _, m := range aaaPropHead.FindAllStringSubmatchIndex(bare, -1) {
		if bare[m[4]:m[5]] == "(" {
			close := aaaClosing(bare, m[4])
			if close < 0 || !strings.HasPrefix(strings.TrimLeft(bare[close+1:], " \t\n"), "=>") {
				continue
			}
		}
		add(bare[m[2]:m[3]])
	}
	for _, re := range aaaExported {
		for _, m := range re.FindAllStringSubmatch(bare, -1) {
			for _, name := range strings.Split(m[1], ",") {
				add(name)
			}
		}
	}
	if own {
		for _, m := range aaaOwnDefined.FindAllStringSubmatch(bare, -1) {
			add(m[1])
		}
	}
	return names
}

func (j *aaaJudge) jsVerdict(f string) *aaaVerdict {
	if v, ok := j.js[f]; ok {
		return v
	}
	if j.busy[f] {
		return &aaaVerdict{}
	}
	j.busy[f] = true
	v := j.judgeJS(f)
	delete(j.busy, f)
	j.js[f] = v
	return v
}

var aaaStudyWeb = regexp.MustCompile(`^(web-tests/)?studies/[^/]+/web/`)

func aaaProduction(f string) bool { return strings.HasPrefix(f, "web/") || aaaStudyWeb.MatchString(f) }

// a Node module's verdict: whether it reaches a browser, starts a process, walks the tree or loads Pyodide, through
// what it imports too, and the reasons it is not plain arrange-act-assert, judged as page code whether or not it
// reaches the page itself, so a helper's code counts against the page drivers that import it
func (j *aaaJudge) judgeJS(f string) *aaaVerdict {
	v := &aaaVerdict{}
	if j.trusted[f] {
		v.page = true
		return v
	}
	text, ok := j.repo.Read(f)
	if !ok {
		return v
	}
	why := map[string]bool{}
	var order []string
	say := func(s string) {
		if !why[s] {
			why[s] = true
			order = append(order, s)
		}
	}
	code := checksdk.StripComments(text)
	bare := aaaBlankLiterals(code)
	v.defines = aaaDefines(bare, true)
	allowed := map[string]bool{}
	for n := range j.intents {
		allowed[n] = true
	}
	for n := range v.defines {
		allowed[n] = true
	}
	if aaaJSDyn.MatchString(bare) {
		say("imports a module as it runs")
	}
	v.pyodide = aaaJSPyodide.MatchString(code)
	v.scan = aaaJSScan.MatchString(bare)
	for _, m := range aaaJSImport.FindAllStringSubmatch(code, -1) {
		spec := m[1]
		switch {
		case strings.HasPrefix(spec, "."):
			to := path.Join(path.Dir(f), spec)
			switch {
			case j.trusted[to]:
				v.page = true
			case strings.HasPrefix(to, aaaInstruments):
				v.page = true
				say("uses the instrument " + to)
			case !j.tracked[to]:
				say("imports " + to + ", which is not in the repo")
			case aaaProduction(to):
				if t, ok := j.repo.Read(to); ok {
					for n := range aaaDefines(aaaBlankLiterals(checksdk.StripComments(t)), false) {
						allowed[n] = true
					}
				}
			default:
				sub := j.jsVerdict(to)
				v.page = v.page || sub.page
				v.process, v.scan, v.pyodide = v.process || sub.process, v.scan || sub.scan, v.pyodide || sub.pyodide
				for n := range sub.defines {
					allowed[n] = true
				}
				if len(sub.why) > 0 {
					say("imports " + to + " (" + sub.why[0] + ")")
				}
			}
		case aaaNodeModules[strings.TrimPrefix(spec, "node:")]:
		case spec == "playwright":
			v.page = true
			say("imports playwright")
		default:
			if strings.TrimPrefix(spec, "node:") == "child_process" {
				v.process = true
			}
			if strings.HasPrefix(spec, "pyodide") {
				v.pyodide = true
			}
			say("imports " + spec)
		}
	}
	for _, s := range aaaPageCode(bare, allowed) {
		say(s)
	}
	v.devices = len(aaaDevice.FindAllString(bare, -1))
	v.load = len(aaaLoad.FindAllString(bare, -1))
	v.why = order
	return v
}

// what page-test code does past arranging, acting and reading: the function run in the page held to reading (to a
// person's act in act()), the rest to the names allowed it (the world's intents, what it and its imports define), the
// page's verbs and plain JavaScript
func aaaPageCode(bare string, allowed map[string]bool) []string {
	var out []string
	node := []byte(bare)
	for _, m := range aaaInPage.FindAllStringSubmatchIndex(bare, -1) {
		open := m[1] - 1
		close := aaaClosing(bare, open)
		if close < 0 {
			continue
		}
		verb := ""
		if m[2] >= 0 {
			verb = bare[m[2]:m[3]]
		}
		for _, a := range aaaArgs(bare, open, close) {
			arg := strings.TrimSpace(bare[a[0]:a[1]])
			if !aaaFunctionArg(arg) {
				continue
			}
			out = append(out, aaaInPageCode(arg, verb == "act")...)
			for i := a[0]; i < a[1]; i++ {
				if node[i] != '\n' {
					node[i] = ' '
				}
			}
		}
	}
	rest := string(node)
	judge := func(n string) {
		if !aaaPageVerbs[n] && !aaaPlainJS[n] && !aaaNodeOnly[n] && !allowed[n] {
			out = append(out, "calls ."+n+"()")
		}
	}
	for _, m := range aaaMemberCall.FindAllStringSubmatchIndex(rest, -1) {
		if !aaaSpread(rest, m[0]) {
			judge(rest[m[2]:m[3]])
		}
	}
	for _, m := range aaaLetApart.FindAllStringSubmatch(rest, -1) {
		for _, part := range strings.Split(m[1], ",") {
			key, local, _ := strings.Cut(strings.SplitN(part, "=", 2)[0], ":")
			key = strings.TrimSpace(key)
			if local = strings.TrimSpace(local); local == "" {
				local = key
			}
			if key == "" || strings.HasPrefix(key, "...") {
				continue
			}
			if regexp.MustCompile(`(?:^|[^\w$.])` + regexp.QuoteMeta(local) + `\s*(?:\?\.\s*)?\(`).MatchString(rest) {
				judge(key)
			}
		}
	}
	for _, m := range aaaMemberSet.FindAllStringSubmatch(rest, -1) {
		out = append(out, "sets ."+m[1])
	}
	for _, m := range aaaRawHandle.FindAllStringSubmatch(rest, -1) {
		out = append(out, "reaches the raw "+m[1])
	}
	for _, m := range aaaDestruct.FindAllStringSubmatch(rest, -1) {
		for _, name := range strings.Split(m[1], ",") {
			name = strings.TrimSpace(strings.SplitN(strings.SplitN(name, ":", 2)[0], "=", 2)[0])
			if aaaRawNames[name] {
				out = append(out, "takes the raw "+name)
			}
		}
	}
	out = append(out, aaaGlobals(rest)...)
	for _, m := range aaaProcess.FindAllStringSubmatch(rest, -1) {
		if m[1] != "argv" && m[1] != "exit" && !(m[1] == "env" && aaaRunsArgs[m[2]]) {
			out = append(out, "reads process."+strings.TrimSuffix(m[1]+"."+m[2], "."))
		}
	}
	return out
}

// whether the member reference at i is a spread's dots, ...x(), rather than a member's
func aaaSpread(code string, i int) bool {
	return i >= 2 && code[i-1] == '.' && code[i-2] == '.'
}

// the spans of the top-level arguments between the parentheses at open and close
func aaaArgs(code string, open, close int) [][2]int {
	var out [][2]int
	depth, from := 0, open+1
	for i := open + 1; i < close; i++ {
		switch code[i] {
		case '(', '[', '{':
			depth++
		case ')', ']', '}':
			depth--
		case ',':
			if depth == 0 {
				out = append(out, [2]int{from, i})
				from = i + 1
			}
		}
	}
	return append(out, [2]int{from, close})
}

// whether an argument is a function written in place, which Playwright runs in the page
func aaaFunctionArg(arg string) bool {
	if aaaArrowArgs.MatchString(arg) {
		return true
	}
	rest := strings.TrimSpace(strings.TrimPrefix(arg, "async"))
	if !strings.HasPrefix(rest, "(") {
		return false
	}
	close := aaaClosing(rest, 0)
	return close > 0 && strings.HasPrefix(strings.TrimSpace(rest[close+1:]), "=>")
}

func aaaGlobals(code string) []string {
	var out []string
	for _, m := range aaaBareCall.FindAllStringSubmatch(code, -1) {
		out = append(out, "calls "+m[1]+"()")
	}
	return out
}

func aaaInPageCode(span string, acts bool) []string {
	var out []string
	for _, m := range aaaMemberCall.FindAllStringSubmatchIndex(span, -1) {
		n := span[m[2]:m[3]]
		if aaaSpread(span, m[0]) || n == "assign" || aaaPlainJS[n] || aaaPageReads[n] || (acts && aaaPageActs[n]) {
			continue
		}
		out = append(out, "calls ."+n+"() in the page")
	}
	for _, m := range aaaAssign.FindAllStringSubmatch(span, -1) {
		if m[1] != "{" && m[1] != "[" {
			out = append(out, "sets through Object.assign in the page")
		}
	}
	for _, m := range aaaMemberSet.FindAllStringSubmatch(span, -1) {
		if !(acts && aaaActSets[m[1]]) {
			out = append(out, "sets ."+m[1]+" in the page")
		}
	}
	if aaaIndexSet.MatchString(span) {
		out = append(out, "sets an entry in the page")
	}
	for _, s := range aaaGlobals(span) {
		out = append(out, s+" in the page")
	}
	return out
}

// the index of the parenthesis closing the one at open, or -1
func aaaClosing(code string, open int) int {
	depth := 0
	for i := open; i < len(code); i++ {
		switch code[i] {
		case '(', '[', '{':
			depth++
		case ')', ']', '}':
			depth--
			if depth == 0 {
				return i
			}
		}
	}
	return -1
}

// code with its comments already stripped, every string, template and regex literal's text blanked (a template's
// ${} kept as code), newlines kept, so a call or a bracket inside one is not read as code
func aaaBlankLiterals(code string) string {
	src := []rune(code)
	out := make([]rune, 0, len(src))
	state := "code"
	var holes []int
	blank := func(c rune) rune {
		if c == '\n' {
			return c
		}
		return ' '
	}
	for i := 0; i < len(src); i++ {
		c := src[i]
		var c2 rune = -1
		if i+1 < len(src) {
			c2 = src[i+1]
		}
		switch state {
		case "code":
			switch {
			case c == '/' && aaaOpensRegex(out):
				state = "re"
			case c == '\'':
				state = "sq"
			case c == '"':
				state = "dq"
			case c == '`':
				state = "tpl"
			case len(holes) > 0 && c == '{':
				holes[len(holes)-1]++
			case len(holes) > 0 && c == '}':
				if holes[len(holes)-1] == 0 {
					holes = holes[:len(holes)-1]
					state = "tpl"
				} else {
					holes[len(holes)-1]--
				}
			}
			out = append(out, c)
		case "re", "reClass":
			switch {
			case c == '\\':
				out = append(out, ' ')
				if c2 >= 0 {
					out = append(out, blank(c2))
				}
				i++
				continue
			case c == '\n':
				state = "code"
				out = append(out, c)
				continue
			case state == "re" && c == '[':
				state = "reClass"
			case state == "reClass" && c == ']':
				state = "re"
			case state == "re" && c == '/':
				state = "code"
				out = append(out, c)
				continue
			}
			out = append(out, blank(c))
		default:
			switch {
			case c == '\\':
				out = append(out, ' ')
				if c2 >= 0 {
					out = append(out, blank(c2))
				}
				i++
			case state == "tpl" && c == '$' && c2 == '{':
				out = append(out, c, c2)
				i++
				holes = append(holes, 0)
				state = "code"
			case (state == "sq" && c == '\'') || (state == "dq" && c == '"') || (state == "tpl" && c == '`'):
				state = "code"
				out = append(out, c)
			default:
				out = append(out, blank(c))
			}
		}
	}
	return string(out)
}

func aaaOpensRegex(code []rune) bool {
	end := len(code)
	for end > 0 && checksdk.IsJSSpace(code[end-1]) {
		end--
	}
	if end == 0 {
		return true
	}
	last := code[end-1]
	word := func(r rune) bool {
		return r == '_' || r == '$' || r >= '0' && r <= '9' || r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z'
	}
	if !word(last) && last != ')' && last != ']' {
		return true
	}
	for _, kw := range []string{"return", "typeof", "in", "of", "new", "case", "else", "yield", "await"} {
		n := len(kw)
		if end >= n && string(code[end-n:end]) == kw && (end == n || !word(code[end-n-1])) {
			return true
		}
	}
	return false
}

// the comment lines a module opens with
func aaaHeader(text string) string {
	var head []string
	for _, l := range strings.Split(text, "\n") {
		t := strings.TrimSpace(l)
		if strings.HasPrefix(t, "//") || strings.HasPrefix(t, "#!") || strings.HasPrefix(t, "/*") || strings.HasPrefix(t, "*") {
			head = append(head, t)
			continue
		}
		if t == "" && len(head) == 0 {
			continue
		}
		break
	}
	return strings.Join(head, "\n")
}

// a Python test file's own verdict, and the Node drivers and tests it runs
func (j *aaaJudge) pyTest(f string) (*aaaVerdict, []string) {
	v := j.pyVerdict(f)
	text, _ := j.repo.Read(f)
	seen := map[string]bool{}
	var drivers []string
	add := func(from, text string) {
		for _, m := range aaaPyDriver.FindAllStringSubmatch(text, -1) {
			if d := j.driverAt(from, m[1]); d != "" && !seen[d] {
				seen[d] = true
				drivers = append(drivers, d)
			}
		}
	}
	add(f, text)
	for _, mod := range j.pyLocalImports(f, text) {
		if !aaaPyRoots.MatchString(mod) {
			if t, ok := j.repo.Read(mod); ok {
				add(mod, t)
			}
		}
	}
	return v, drivers
}

func (j *aaaJudge) driverAt(from, name string) string {
	base := path.Base(name)
	if !strings.HasSuffix(base, "_driver.mjs") && !strings.HasPrefix(base, "test_") {
		return ""
	}
	for _, dir := range []string{path.Dir(from), "web-tests"} {
		if p := path.Join(dir, name); j.tracked[p] {
			return p
		}
	}
	return ""
}

// a Python module's verdict: whether it starts a process, walks the tree or runs Node code, by its own code and, for a
// module on the tests' side, by the repo's modules it imports; the runner of a test's Node code and the page tests'
// fixtures start Node, which the drivers they run say more of
func (j *aaaJudge) pyVerdict(f string) *aaaVerdict {
	if v, ok := j.py[f]; ok {
		return v
	}
	if j.busy[f] {
		return &aaaVerdict{}
	}
	j.busy[f] = true
	defer delete(j.busy, f)
	v := &aaaVerdict{}
	j.py[f] = v
	text, ok := j.repo.Read(f)
	if !ok {
		return v
	}
	code := aaaPyCode(text)
	for _, name := range aaaPyModules(code) {
		first := strings.SplitN(name, ".", 2)[0]
		v.process = v.process || aaaPyProcessMods[first]
		v.scan = v.scan || aaaPyScanMods[first]
	}
	v.process = v.process || aaaPyProcess.MatchString(code)
	v.scan = v.scan || aaaPyScan.MatchString(code)
	v.node = aaaPyNode.MatchString(code)
	if aaaPyTestSide.MatchString(f) {
		for _, mod := range j.pyLocalImports(f, text) {
			if path.Base(mod) == "drivers.py" || aaaPyWorld[mod] {
				v.node = true
				continue
			}
			sub := j.pyVerdict(mod)
			v.process, v.scan, v.node = v.process || sub.process, v.scan || sub.scan, v.node || sub.node
		}
	}
	return v
}

// Python code with its strings blanked and its comments gone
func aaaPyCode(text string) string {
	nl := func(s string) string { return strings.Repeat("\n", strings.Count(s, "\n")) }
	code := aaaPyString.ReplaceAllStringFunc(text, nl)
	var lines []string
	for _, l := range strings.Split(code, "\n") {
		l = aaaPyLine.ReplaceAllString(l, "''")
		if i := strings.Index(l, "#"); i >= 0 {
			l = l[:i]
		}
		lines = append(lines, l)
	}
	return strings.Join(lines, "\n")
}

func aaaPyModules(code string) []string {
	var out []string
	for _, m := range aaaPyImport.FindAllStringSubmatch(code, -1) {
		for _, part := range strings.Split(m[1], ",") {
			if fs := strings.Fields(part); len(fs) > 0 {
				out = append(out, fs[0])
			}
		}
	}
	for _, m := range aaaPyFrom.FindAllStringSubmatch(code, -1) {
		if !strings.HasPrefix(m[1], ".") {
			out = append(out, m[1])
		}
	}
	return out
}

func (j *aaaJudge) pyLocalImports(f, text string) []string {
	var out []string
	for _, name := range aaaPyModules(aaaPyCode(text)) {
		if p := j.pyResolve(f, name); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// the repo's file a module name names from f, or ""
func (j *aaaJudge) pyResolve(f, name string) string {
	rel := strings.ReplaceAll(name, ".", "/") + ".py"
	for _, dir := range []string{path.Dir(f), "."} {
		if p := path.Join(dir, rel); j.tracked[p] {
			return p
		}
	}
	if strings.Contains(name, ".") {
		return ""
	}
	for _, dir := range []string{"dev/tools/build", "web-tests", "dev/tools/test-image", "lab"} {
		if p := path.Join(dir, rel); j.tracked[p] {
			return p
		}
	}
	if named := j.pyNamed[name]; len(named) == 1 {
		return named[0]
	}
	return ""
}

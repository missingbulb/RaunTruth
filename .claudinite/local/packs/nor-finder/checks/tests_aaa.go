package checks

import (
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"claudinite.com/checksdk"
)

// A test is plain arrange-act-assert when what it runs reaches only what may arrange, act and read: it arranges
// through the world (web-tests/world.mjs, and what that module hands on, its kits and tools), acts with a person's
// verbs on the page, any number of them, and reads the page through look(), a wait, or a world inspector, code run in
// the page reading and never writing. A unit test, with no browser, is plain when it imports no browser, starts no
// process and scans no tree. Everything here is decided from the source, from imports and calls named on an allow-list,
// never from a run: a module, a call or a global that is not on a list makes a test a mechanism, which says how it
// works in a "How it works:" block at its driver's head, or, for a Python test that is a mechanism by its own code, in
// its module docstring. The check also writes each test file's kind, with its devices and page loads counted by call
// site as pointers for a rethink, to the tests' generated records.

func init() {
	checksdk.Register(checksdk.Check{
		ID:     "tests-aaa-or-explained",
		Tags:   []string{"world"},
		OnFail: "block",
		Since:  "2026-12-22",
		Why:    "a test that only arranges a world, acts as a person would and reads what shows needs no explaining, and one that does more hides how it works unless it says so where a reader opens it",
		Run:    testsAAAOrExplained,
	})
}

const (
	aaaWorld        = "web-tests/world.mjs"
	aaaInstruments  = "web-tests/instruments/"
	aaaShellCensus  = "dev/tools/test-image/test_kinds.GENERATED.txt"
	aaaStudyCensus  = "test-records/test_kinds.GENERATED.txt"
	aaaBlock        = "How it works:"
	aaaCensusHeader = "# each test file: aaa or mechanism, its devices and page loads by call site (tests-aaa-or-explained)"
)

var (
	aaaPyRoots  = regexp.MustCompile(`^(web-tests|studies|lab|dev/tools/test-image|\.claudinite/local/packs/nor-finder/tests)/(.*/)?test_[^/]+\.py$`)
	aaaJSTests  = regexp.MustCompile(`^(web-tests|studies/[^/]+/(web|algorithm)-tests)/([^/]+_driver|test_[^/]+)\.mjs$`)
	aaaStudyOf  = regexp.MustCompile(`^studies/([^/]+)/`)
	aaaJSImport = regexp.MustCompile(`(?m)(?:^|[;\s])(?:import|export)\s+(?:[\w$*{}\s,]+?\s+from\s+)?["']([^"']+)["']`)
	aaaJSDyn    = regexp.MustCompile(`\bimport\s*\(`)

	aaaMemberCall = regexp.MustCompile(`(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)\s*\(`)
	aaaMemberSet  = regexp.MustCompile(`[\w$\])]\s*(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)\s*(?:=[^=>]|\+=|-=|\*=|/=|%=|\|\|=|&&=|\?\?=|\+\+|--)`)
	aaaIndexSet   = regexp.MustCompile(`\]\s*(?:=[^=>]|\+=|-=|\*=|/=|\|\|=|&&=|\?\?=|\+\+|--)`)
	aaaRawHandle  = regexp.MustCompile(`(?:\?\.|\.)\s*(drive|google|browser)\b`)
	aaaDestruct   = regexp.MustCompile(`\{([^{}]*)\}\s*=[^=>]`)
	aaaRawNames   = map[string]bool{"drive": true, "google": true, "browser": true, "FILES": true, "python": true, "writers": true, "writes": true, "keptForever": true, "viewOnly": true, "sharedOut": true, "thumbs": true, "hidden": true}
	aaaBareCall   = regexp.MustCompile(`(?:^|[^\w$.])(fetch|setTimeout|setInterval|setImmediate|eval|require|Function)\s*\(`)
	aaaProcess    = regexp.MustCompile(`\bprocess\s*\.\s*([\w$]+)(?:\s*\.\s*([\w$]+))?`)
	aaaInPage     = regexp.MustCompile(`(?:(?:^|[^\w$.])(look|act|until)|\.(waitForFunction))\s*\(`)
	aaaTimed      = regexp.MustCompile(`\bperformance\s*\.|\bprocess\s*\.\s*hrtime\b|\.readdirSync\s*\(|\.opendirSync\s*\(|\bglobSync\s*\(`)
	aaaDevice     = regexp.MustCompile(`\.device\s*\(|(?:^|[^\w$.])open\s*\(`)
	aaaLoad       = regexp.MustCompile(`\.(?:opens|opensSetup|visits|reload|goto)\s*\(|(?:^|[^\w$.])(?:open|visitedAgain)\s*\(`)
	aaaDefined    = []*regexp.Regexp{
		regexp.MustCompile(`(?:^|[,{;\s])(?:async\s+)?(?:get\s+)?([A-Za-z_$][\w$]*)\s*\([^()]*\)\s*\{`),
		regexp.MustCompile(`([A-Za-z_$][\w$]*)\s*:\s*(?:async\s*)?(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>`),
		regexp.MustCompile(`\bexport\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)`),
		regexp.MustCompile(`\bexport\s+const\s+([A-Za-z_$][\w$]*)`),
		regexp.MustCompile(`\bexport\s*\{([^}]*)\}`),
	}

	aaaPyImport    = regexp.MustCompile(`(?m)^[ \t]*import[ \t]+([\w., \t]+)`)
	aaaPyFrom      = regexp.MustCompile(`(?m)^[ \t]*from[ \t]+(\.*[\w.]*)[ \t]+import\b`)
	aaaPyString    = regexp.MustCompile(`(?s)""".*?"""|'''.*?'''`)
	aaaPyLine      = regexp.MustCompile(`'[^'\n]*'|"[^"\n]*"`)
	aaaPyDoc       = regexp.MustCompile(`(?s)^(?:\s*#[^\n]*\n|\s*\n)*\s*[rRbBuU]?("""|''')(.*?)("""|''')`)
	aaaPyScan      = regexp.MustCompile(`\bos\s*\.\s*(walk|scandir|listdir|system|popen|fork|exec\w*)\b|\.(rglob|glob|iterdir)\s*\(|\brun_driver\s*\(\s*None\b|\bnode_args\s*=`)
	aaaPyDriver    = regexp.MustCompile(`["']([\w./-]+\.mjs)["']`)
	aaaKeywordCall = map[string]bool{"if": true, "for": true, "while": true, "switch": true, "catch": true, "function": true, "return": true, "typeof": true, "await": true, "new": true}
)

// a person's verbs on the page, Playwright's reads of it, and plain JavaScript on values: what a test's own Node code
// may call
var aaaPageVerbs = aaaSet(`click dblclick fill press type hover focus check uncheck setChecked selectOption setInputFiles
tap dragTo dragAndDrop insertText down up move wheel clear setViewportSize dispatchEvent close
textContent innerText innerHTML inputValue getAttribute isVisible isHidden isChecked isDisabled isEnabled isEditable
count title url waitForSelector waitForFunction waitForURL waitForLoadState locator getByRole getByText getByLabel
getByTestId getByTitle getByPlaceholder first last nth all allTextContents allInnerTexts boundingBox waitFor isClosed`)

var aaaPlainJS = aaaSet(`map filter find findIndex findLast findLastIndex some every includes indexOf lastIndexOf join slice
concat flat flatMap reduce reduceRight sort toSorted reverse keys values entries from of isArray fromEntries freeze parse
stringify startsWith endsWith trim trimStart trimEnd split replace replaceAll match matchAll test exec search
toLowerCase toUpperCase padStart padEnd repeat toFixed toString toPrecision toLocaleString round floor ceil abs min max
sqrt hypot pow sign trunc log2 log10 has get at charCodeAt codePointAt fromCharCode localeCompare normalize isInteger
isFinite isNaN parseFloat parseInt allSettled race any resolve then catch finally toISOString getTime valueOf forEach
push pop substring charAt hasOwn hasOwnProperty next subarray`)

// what Node code, and only it, may call besides: its own collections changed, the test's files read, printing
var aaaNodeOnly = aaaSet(`shift unshift splice set add delete assign log error exit readFileSync existsSync statSync
isDirectory isFile join resolve dirname basename extname relative fileURLToPath pathToFileURL createHash update digest
readUInt8 readUInt16LE readUInt32LE readUInt16BE readUInt32BE equals alloc`)

// reading the page from inside it
var aaaPageReads = aaaSet(`querySelector querySelectorAll getElementById getElementsByClassName getElementsByTagName
getElementsByName closest matches contains getAttribute hasAttribute getAttributeNames getBoundingClientRect
getClientRects getComputedStyle getPropertyValue checkVisibility item getItem key elementFromPoint elementsFromPoint
getRootNode compareDocumentPosition hasFocus getAnimations getComputedTiming`)

// the Python side of the world: the fixtures a page test's wrapper takes its site's answers and images from, through
// which it arranges as a driver does through world.mjs
var aaaPyWorld = aaaSet(`web-tests/test_study_runs.py`)

// a person's act made from inside the page, where no verb of Playwright's makes it
var aaaPageActs = aaaSet(`click focus blur scrollTo scrollBy scrollIntoView dispatchEvent select setSelectionRange requestSubmit
showModal show close`)
var aaaActSets = aaaSet(`value checked scrollTop scrollLeft selectedIndex`)

// what world.mjs hands out that is not an intent: the raw browser context and its handles
var aaaNotIntents = aaaSet(`context on newPage newContext evaluate evaluateHandle addInitScript route goto reload screenshot
exposeFunction exposeBinding waitForTimeout newCDPSession`)

// the kits world.mjs hands on whole: a world set up for a kind of test, or a surface's verbs, whose every name is an
// intent
var aaaKits = aaaSet(`web-tests/stand_in_drive.mjs web-tests/images.mjs web-tests/drive_open.mjs web-tests/annotating.mjs
web-tests/setup_images_page.mjs web-tests/held.mjs web-tests/gt_history_kit.mjs`)

// a study's own kit, its world built on world.mjs's: its drivers import it beside world.mjs, which cannot hand on a
// study's module
var aaaStudyKit = regexp.MustCompile(`^studies/[^/]+/web-tests/stand_in\.mjs$`)

var aaaNodeModules = aaaSet(`path url fs crypto assert assert/strict buffer util zlib`)

var aaaPyStd = aaaSet(`os os.path json re math base64 hashlib io struct itertools functools collections dataclasses typing
random zlib gzip pathlib tempfile string textwrap datetime copy enum fractions statistics bisect heapq array operator
contextlib warnings sys csv uuid html urllib urllib.parse decimal types abc numbers unicodedata codecs binascii
ast importlib importlib.util inspect pprint difflib fnmatch shlex traceback tokenize keyword secrets pickle textwrap
xml xml.etree xml.etree.ElementTree colorsys graphlib
pytest numpy scipy PIL skimage tifffile jsonschema yaml pillow_heif onnxruntime matplotlib drivers __future__`)

// what code under test may not import, whatever else it does: a process, a browser, the network, a walk of the tree
var aaaPyNever = aaaSet(`subprocess multiprocessing socket http http.server urllib.request asyncio playwright glob shutil
concurrent concurrent.futures threading`)

var aaaPyTestSide = regexp.MustCompile(`(^|/)(web-tests|[^/]+-tests|tests)/|(^|/)(test_|conftest)[^/]*\.py$`)

func aaaSet(words string) map[string]bool {
	m := map[string]bool{}
	for _, w := range strings.Fields(words) {
		m[w] = true
	}
	return m
}

type aaaVerdict struct {
	page          bool
	why           []string
	devices, load int
}

type aaaJudge struct {
	repo    checksdk.Repo
	tracked map[string]bool
	pyNamed map[string][]string
	js, py  map[string]*aaaVerdict
	busy    map[string]bool
	pyDirs  map[string]bool
	intents map[string]bool
	trusted map[string]bool
}

func testsAAAOrExplained(repo checksdk.Repo) []checksdk.Finding {
	j := &aaaJudge{repo: repo, tracked: map[string]bool{}, pyNamed: map[string][]string{}, js: map[string]*aaaVerdict{},
		py: map[string]*aaaVerdict{}, busy: map[string]bool{}, pyDirs: map[string]bool{}, intents: map[string]bool{}, trusted: map[string]bool{}}
	tracked := repo.Tracked()
	for _, f := range tracked {
		j.tracked[f] = true
		if strings.HasSuffix(f, ".py") {
			b := strings.TrimSuffix(path.Base(f), ".py")
			j.pyNamed[b] = append(j.pyNamed[b], f)
			for d := path.Dir(f); d != "." && d != "/"; d = path.Dir(d) {
				j.pyDirs[d] = true
			}
		}
	}
	j.worldAPI()
	var out []checksdk.Finding
	census := map[string][]string{}
	for _, f := range tracked {
		switch {
		case aaaJSTests.MatchString(f):
			v := j.jsVerdict(f)
			if len(v.why) == 0 {
				continue
			}
			if !j.explained(f) && !j.delegated(v.why, "uses the instrument ") {
				out = append(out, aaaFinding(f, v.why, "open its header with `// How it works:`"))
			}
		case aaaPyRoots.MatchString(f):
			own, drivers := j.pyTest(f)
			kind, devices, loads := "aaa", 0, 0
			if len(own.why) > 0 {
				kind = "mechanism"
				if !j.explained(f) && !j.delegated(own.why, "imports ") {
					out = append(out, aaaFinding(f, own.why, "open its module docstring with `How it works:`"))
				}
			}
			for _, d := range drivers {
				v := j.jsVerdict(d)
				if len(v.why) > 0 {
					kind = "mechanism"
				}
				devices += v.devices
				loads += v.load
			}
			line := f + ": " + kind
			if len(drivers) > 0 {
				line += ", " + strconv.Itoa(devices) + " devices, " + strconv.Itoa(loads) + " page loads"
			}
			at := aaaShellCensus
			if m := aaaStudyOf.FindStringSubmatch(f); m != nil {
				at = "studies/" + m[1] + "/" + aaaStudyCensus
			}
			census[at] = append(census[at], line)
		}
	}
	return append(out, aaaWriteCensus(repo, census)...)
}

func aaaFinding(f string, why []string, where string) checksdk.Finding {
	said := why
	more := ""
	if len(said) > 4 {
		more = "; and " + strconv.Itoa(len(said)-4) + " more"
		said = said[:4]
	}
	return checksdk.Finding{Path: f,
		Sentence: f + " is not plain arrange-act-assert (" + strings.Join(said, "; ") + more + ") and says nowhere how it works",
		Fix: "arrange through web-tests/world.mjs, act with the page's verbs and read with look(), a wait or a world inspector; " +
			"or, where it measures or reaches past the world on purpose, " + where + " saying what it measures or records, with what, against what, and what its cost is"}
}

// whether f says how it works: a Python module in its docstring, a Node one in the comments it opens with
func (j *aaaJudge) explained(f string) bool {
	text, ok := j.repo.Read(f)
	if !ok {
		return false
	}
	if strings.HasSuffix(f, ".py") {
		return strings.Contains(aaaDocstring(text), aaaBlock)
	}
	return strings.Contains(aaaHeader(text), aaaBlock)
}

// whether every reason is a module used, by the lead given, that says how it works itself: a test whose only mechanism
// is an instrument's (or, in Python, a module's of its own) points at it, and says no more
func (j *aaaJudge) delegated(why []string, lead string) bool {
	for _, w := range why {
		rest, ok := strings.CutPrefix(w, lead)
		if !ok {
			return false
		}
		if !j.explained(strings.SplitN(rest, " (", 2)[0]) {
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
		text, ok := j.repo.Read(f)
		if !ok {
			continue
		}
		bare := aaaBlankLiterals(checksdk.StripComments(text))
		for _, re := range aaaDefined {
			for _, m := range re.FindAllStringSubmatch(bare, -1) {
				for _, name := range strings.Split(m[1], ",") {
					name = strings.TrimSpace(name)
					if i := strings.LastIndex(name, " as "); i >= 0 {
						name = strings.TrimSpace(name[i+4:])
					}
					if name != "" && !aaaKeywordCall[name] && !aaaNotIntents[name] {
						j.intents[name] = true
					}
				}
			}
		}
	}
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
	if aaaJSDyn.MatchString(aaaBlankLiterals(code)) {
		say("imports a module as it runs")
	}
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
			case aaaProduction(to):
			case !j.tracked[to]:
				say("imports " + to + ", which is not in the repo")
			default:
				sub := j.jsVerdict(to)
				v.page = v.page || sub.page
				if len(sub.why) > 0 {
					say("imports " + to + " (" + sub.why[0] + ")")
				}
			}
		case aaaNodeModules[strings.TrimPrefix(spec, "node:")]:
		case spec == "playwright":
			v.page = true
			say("imports playwright")
		default:
			say("imports " + spec)
		}
	}
	bare := aaaBlankLiterals(code)
	if v.page {
		for _, s := range aaaPageCode(bare, j.intents) {
			say(s)
		}
		v.devices = len(aaaDevice.FindAllString(bare, -1))
		v.load = len(aaaLoad.FindAllString(bare, -1))
	} else {
		for _, m := range aaaTimed.FindAllString(bare, -1) {
			say("times or scans the tree: " + strings.TrimSpace(m))
		}
	}
	v.why = order
	return v
}

// what page-test code does past arranging, acting and reading: the code run in the page held to reading (to a
// person's act in act()), the rest to the world's intents, the page's verbs and plain JavaScript
func aaaPageCode(bare string, intents map[string]bool) []string {
	var out []string
	node := []rune(bare)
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
		span := bare[open+1 : close]
		out = append(out, aaaInPageCode(span, verb == "act")...)
		for i := len([]rune(bare[:open+1])); i < len([]rune(bare[:close])); i++ {
			if node[i] != '\n' {
				node[i] = ' '
			}
		}
	}
	rest := string(node)
	for _, m := range aaaMemberCall.FindAllStringSubmatch(rest, -1) {
		if n := m[1]; !aaaPageVerbs[n] && !aaaPlainJS[n] && !aaaNodeOnly[n] && !intents[n] {
			out = append(out, "calls ."+n+"()")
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
		if m[1] != "argv" && m[1] != "exit" && !(m[1] == "env" && m[2] == "SHOTS") {
			out = append(out, "reads process."+strings.TrimSuffix(m[1]+"."+m[2], "."))
		}
	}
	return out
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
	for _, m := range aaaMemberCall.FindAllStringSubmatch(span, -1) {
		n := m[1]
		if aaaPlainJS[n] || aaaPageReads[n] || (acts && aaaPageActs[n]) {
			continue
		}
		out = append(out, "calls ."+n+"() in the page")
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

func aaaDocstring(text string) string {
	if m := aaaPyDoc.FindStringSubmatch(text); m != nil {
		return m[2]
	}
	return ""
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
	seen := map[string]bool{}
	say := func(s string) {
		if !seen[s] {
			seen[s] = true
			v.why = append(v.why, s)
		}
	}
	if !aaaPyTestSide.MatchString(f) {
		for _, name := range aaaPyModules(code) {
			if aaaPyNever[name] || aaaPyNever[strings.SplitN(name, ".", 2)[0]] {
				say("imports " + name)
			}
		}
	} else {
		for _, mod := range j.pyLocalImports(f, text) {
			if path.Base(mod) == "drivers.py" || aaaPyWorld[mod] {
				continue
			}
			if sub := j.pyVerdict(mod); len(sub.why) > 0 {
				say("imports " + mod + " (" + sub.why[0] + ")")
			}
		}
		for _, name := range aaaPyModules(code) {
			if aaaPyStd[name] || aaaPyStd[strings.SplitN(name, ".", 2)[0]] || j.pyResolve(f, name) != "" || j.pyPackage(f, name) {
				continue
			}
			say("imports " + name)
		}
	}
	for _, m := range aaaPyScan.FindAllString(code, -1) {
		say("runs or scans: " + strings.TrimSpace(m))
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

// whether name is a package of the repo's, a folder beside f or at the top or in f's study
func (j *aaaJudge) pyPackage(f, name string) bool {
	first := strings.SplitN(name, ".", 2)[0]
	dirs := []string{path.Dir(f), "."}
	if m := aaaStudyOf.FindStringSubmatch(f); m != nil {
		dirs = append(dirs, "studies/"+m[1])
	}
	for _, d := range dirs {
		if j.pyDirs[path.Join(d, first)] {
			return true
		}
	}
	return false
}

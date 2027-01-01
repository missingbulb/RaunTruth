"""req/shell/image/tips: each key the page or a study declares is named by a tip that retires on it, so a key added
later comes with its tip; and the tips' numbers are unique, the page's under 101 and each study's from 101 up. The
page's tips are read from the addTips([...]) beside each feature, a literal array each.

How it works: the page's tips are read by a Node script (an inline script run through run_driver(None,
node_args=...)); the keys are read from the page's and the studies' scripts, globbed, as text.
"""
import glob
import json
import os
import re

import pytest
from drivers import run_driver

# it runs Node to read the page's tips
pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
# a key the page declares: keys.add / actions.add with its id, or truth_history's spec("id", ...)
DECLARED = re.compile(r'(?:keys|actions)\.add\(\{\s*id:\s*"([\w-]+)"|keys\.add\(spec\("([\w-]+)"')
STUDIES = sorted(glob.glob(os.path.join(ROOT, 'studies', '*', 'study.json')))


# every addTips([...]) opening a line of the page's modules, its array read as the literal it is (a name in it, such as REPO, reads as
# a placeholder)
READ_TIPS = r"""
const fs = require("fs"), path = require("path"), out = [];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p); else if (p.endsWith(".js")) found(fs.readFileSync(p, "utf8"));
});
function found(src) {
  for (const m of src.matchAll(/^addTips\(\[/gm)) {
    const i = m.index;
    let depth = 0, q = null, j = i + 8;
    for (; j < src.length; j++) {
      const c = src[j];
      if (q) { if (c === "\\") j++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") q = c;
      else if (c === "[" || c === "{") depth++;
      else if (c === "]" || c === "}") { depth--; if (!depth) break; }
    }
    const scope = new Proxy({}, { has: (_, k) => k !== "Symbol", get: (_, k) => (k === Symbol.unscopables ? undefined : "x") });
    out.push(...new Function("scope", "with (scope) return " + src.slice(i + 8, j + 1))(scope));
  }
}
walk(process.argv[1]);
console.log(JSON.stringify(out));
"""


def page_tips():
    out = run_driver(None, os.path.join(ROOT, 'web'), node_args=['-e', READ_TIPS])
    return json.loads(out.stdout)


def page_keys():
    found = set()
    for path in glob.glob(os.path.join(ROOT, 'web', '**', '*.js'), recursive=True):
        for m in DECLARED.finditer(open(path, encoding='utf8').read()):
            found.add(m.group(1) or m.group(2))
    return found


def retired(tips):
    return {k for t in tips for k in t.get('retires', {}).get('keys', [])}


def test_every_key_of_the_page_has_its_tip():
    keys = page_keys()
    # the page's view keys, 3D's pan and reset, Undo and Redo: fewer means the pattern no longer reads them
    assert len(keys) >= 8, keys
    keys |= {f'channel-key-{n}' for n in range(1, 10)}
    # Esc shows only while there is something to cancel, saying so itself
    missing = sorted(keys - {'esc-key'} - retired(page_tips()))
    assert not missing, f'keys of the page that no addTips beside them retires on: {missing}'


def test_every_key_of_a_study_has_its_tip():
    with_keys = [p for p in STUDIES if json.load(open(p)).get('actions')]
    assert len(with_keys) >= 4, with_keys
    missing = {}
    for path in with_keys:
        m = json.load(open(path))
        lack = sorted({a['id'] for a in m['actions']} - retired(m.get('tips', [])))
        if lack:
            missing[os.path.basename(os.path.dirname(path))] = lack
    assert not missing, f"keys of a study that no tip in its study.json's tips retires on: {missing}"


def test_tip_numbers_are_unique():
    tips = page_tips()
    # the 33 the owner approved on 2026-12-19, less 32 and 33 retired on 2026-12-20 and 27 on 2026-12-30: fewer
    # means the reader no longer finds them all
    assert len(tips) >= 30, len(tips)
    nums = [t['n'] for t in tips]
    assert len(nums) == len(set(nums)) and all(0 < n < 101 for n in nums), nums
    for path in STUDIES:
        own = [t['n'] for t in json.load(open(path)).get('tips', [])]
        assert len(own) == len(set(own)) and all(n >= 101 for n in own), (path, own)


def test_a_tip_for_one_role_names_a_role_the_card_knows():
    tips = page_tips() + [t for p in STUDIES for t in json.load(open(p)).get('tips', [])]
    said = [(t['n'], t['for']) for t in tips if 'for' in t]
    assert len(said) >= 12, said
    unknown = [(n, who) for n, who in said if who not in ('taggers', 'owners')]
    assert not unknown, f'tips for a role the card has no mark for: {unknown}'

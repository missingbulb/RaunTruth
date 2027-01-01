"""Builds the site the release uploads: the shell decides what of the repo is published, from the
studies' standard layout (req/shell/site/published-files), and assembles it under dev/build/site/, the tree
wrangler.json publishes: the site's own pages (web/www/) at its top, the shell's page under app/ and the
studies under studies/ (req/shell/site/app-address). The release runs this through wrangler.json's build command;
so does a local preview:

  python3 dev/tools/build/build.py
  python3 dev/tools/build/serve.py        then open http://localhost:8000/

It also fetches the third-party wheels the studies install into Pyodide (packages Pyodide does not
ship, each study's python.wheels) into web/vendor/, so the page never depends on PyPI at run time;
writes the version history the page shows (version_history.py) and the Study Directory its header offers
(studies.json), each study's name, stage and description as its study.json says them, the page reading each study's own settings
file and keeping what they say on the device (req/shell/study/directory); publishes the page again as app/<id>.html for each of them, which Cloudflare serves at
/app/<id>, carrying the study's own icon and poster (req/shell/site/icons); lists the supported browsers on the landing
page (req/shell/site/landing, which lists no study); links, in the head of each page of the app, every module its script imports (preloads.py, req/shell/site/preload); writes sitemap.xml and robots.txt (req/shell/site/crawlers) and the headers Cloudflare adds (_headers); and writes the deployment's
settings into the published web/config.js from the repository variables: GOOGLE_API_KEY turns on
loading from Google Drive, GOOGLE_CLIENT_ID signing in with Google.
"""
import glob, hashlib, json, os, re, shutil, subprocess, sys, tempfile, urllib.parse
from html import escape

import preloads
import version_history

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'lab'))
import study_layout  # noqa: E402  (the lab's, which the build shares)

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
# the tests' own studies, which the shell's tests open and the site never publishes
TEST_STUDIES = os.path.join(ROOT, 'web-tests/studies')


def study_dirs():
    """Every study's folder, the real ones' and the tests' own, by id."""
    found = glob.glob(os.path.join(ROOT, 'studies', '*', 'study.json')) + glob.glob(os.path.join(TEST_STUDIES, '*', 'study.json'))
    return sorted((os.path.dirname(p) for p in found), key=os.path.basename)


def web_files(d, kind):
    """A study's web files of one kind, 'panels' (its HTML) or 'style' (its CSS), its page module's and its parts', each
    relative to the study's folder d (req/shell/study/parts)."""
    ext = {'panels': '.html', 'style': '.css'}[kind]
    return sorted(os.path.relpath(p, d).replace(os.sep, '/') for p in glob.glob(os.path.join(d, 'web', '**', '*' + ext), recursive=True))


# the address a shared link's preview and the sitemap name the site by
SITE_URL = 'https://www.rauntruth.com'
APP = 'app'
# the site's own pages the sitemap lists: every page at the top but the landing page's file
PAGES_NOT_LISTED = {'index.html', 'connected.html'}
WEB = os.path.join(ROOT, 'web')
# the site's own pages, published at its top rather than under app/
WWW = 'web/www/'
# the page an organization's administrator approves the site from (req/shell/onedrive/approval), published where Microsoft is on, and what
# Microsoft is asked there to approve: what its sign-in asks for
APPROVAL = 'microsoft-approval.html'
APPROVED = 'openid profile email offline_access https://graph.microsoft.com/Files.ReadWrite'
OUT = os.path.join(WEB, 'vendor')
SITE = os.path.join(ROOT, 'dev', 'build', 'site')
# what the build writes into web/ and the page reads, published under app/
GENERATED = ('vendor', 'version_history.json', 'studies.json', 'literature.json')
# the list of the app's files, the studies' included, the page keeps a copy of to open offline (req/shell/offline/default)
OFFLINE = 'offline.json'
OFFLINE_TREES = (APP, 'studies')
# the files at the site's top the app's pages load, kept with them
OFFLINE_FILES = ('analytics.js',)
# what only Study Setup (req/setup/page) loads, which works online only: left out of that list
OFFLINE_NOT = ('setup.html', 'study-management/setup.js', 'study-management/setup.css', 'study-management/data_mode.js', 'study-management/previews_writer.js')
# the app's own addresses, which no study may take
RESERVED = ('setup',)
# what only Study Setup's sharing check loads (req/setup/sharing-check): left out of that list too
OFFLINE_NOT += ('study-management/setup_stage.js', 'study-management/setup_sharing.js', 'storage/systems/drive-sharing/link.svg',
                'storage/systems/drive-sharing/named.svg', 'storage/systems/drive-sharing/editor.svg')
# what only Study Setup's Literature loads (req/setup/literature)
OFFLINE_NOT += ('study-management/setup_literature.js', 'literature.json')
# what only Study Setup's sections load: a module and a stylesheet most panels have, under study-management/panels, and its rail
PANELS = ('study', 'view_defaults', 'tagging', 'looks', 'algorithm', 'sources', 'permissions', 'images')
OFFLINE_NOT += tuple(f'study-management/panels/{n}.{ext}' for n in PANELS for ext in ('js', 'css'))
OFFLINE_NOT += ('study-management/panels/article.js', 'study-management/section_rail.js')
# what Study Settings' sub-tabs share (req/setup/settings)
OFFLINE_NOT += ('study-management/settings_rows.js',)
# the pictures of the looks Study Setup sets (req/setup/settings/looks): the shell's, and the folder of them in each study,
# but the view's, which the study page's Model menu shows (req/shell/image/model-preview)
OFFLINE_NOT += ('study-management/panels/looks_areas.svg',)
STUDY_LOOKS = os.path.dirname(study_layout.LAYOUT['looks']) + '/'
STUDY_VIEW_LOOKS = study_layout.LAYOUT['looks'].replace('{part}', 'view')


def wheels():
    """Every study's pinned wheels, once each."""
    pins = set()
    for path in glob.glob(os.path.join(ROOT, 'studies', '*', 'study.json')):
        pins.update((study_layout.read(os.path.dirname(path)).get('python') or {}).get('wheels', []))
    return sorted(pins)


STAGES = ('Setup', 'Develop', 'Analyze', 'Review', 'Public')


def studies(root):
    """The Study Directory (req/shell/study/directory), [{id, title, stage, description?, icon?, root?}] by title: every study under
    studies/ as its study.json lists it, with its icon and its root folder's link; a title the study.json lacks is the study's id, and a
    stage a rooted study's lacks is Setup. A study with no root, the Image Viewer, keeps the stage its study.json names, or none.
    The page reads each study's own settings file, and keeps what they say (req/shell/study/directory)."""
    found = [study_layout.read(os.path.dirname(p)) for p in glob.glob(os.path.join(root, 'studies', '*', 'study.json'))]
    listing = []
    for m in sorted(found, key=lambda m: m['id']):
        entry = {k: m[k] for k in ('id', 'icon', 'title', 'stage', 'description') if k in m}
        entry.setdefault('title', m['id'])
        if m.get('root'):
            entry['root'] = m['root']
            if entry.get('stage') not in STAGES:
                entry['stage'] = 'Setup'
        else:
            entry.setdefault('stage', None)
        listing.append(entry)
    return sorted(listing, key=lambda m: m['title'].lower())


def study_pages(root, top, listing=None):
    """The page's copies, one per listed study, [<id>.html]; an id the app already serves at its top
    (top: the names under app/) would hide that file or be hidden by it, and is refused. listing: the Study Directory,
    listed from the studies' own files where not given."""
    pages = []
    for s in listing if listing is not None else studies(root):
        taken = {s['id'], s['id'] + '.html'} & (set(top) | set(RESERVED))
        if taken:
            raise ValueError(f'study "{s["id"]}" would take {", ".join(sorted(taken))}, which the site already serves')
        pages.append(s['id'] + '.html')
    return pages


def config_js(env):
    """The page's settings from the deploy's variables; None without a key, keeping the committed file."""
    if not env.get('GOOGLE_API_KEY'):
        return None
    settings = {'google': {'apiKey': env['GOOGLE_API_KEY'], 'clientId': env.get('GOOGLE_CLIENT_ID', '')},
                'dropbox': {'appKey': env.get('DROPBOX_APP_KEY', '')},
                'microsoft': {'clientId': env.get('MICROSOFT_CLIENT_ID', '')}}
    return ('// written by dev/tools/build/build.py from the repository variables GOOGLE_API_KEY, GOOGLE_CLIENT_ID, DROPBOX_APP_KEY and MICROSOFT_CLIENT_ID\n'
            f'window.RAUNTRUTH_CONFIG = {json.dumps(settings)};\n')


def approval(path, client):
    """The page at path with the site's Microsoft app in it, or none of it where the site has none."""
    if not client:
        os.remove(path)
        return
    asked = urllib.parse.urlencode({'client_id': client, 'scope': APPROVED, 'redirect_uri': f'{SITE_URL}/connected'}, quote_via=urllib.parse.quote)
    text = open(path).read().replace('{APPROVE}', escape(f'https://login.microsoftonline.com/organizations/v2.0/adminconsent?{asked}')).replace('{CLIENT}', escape(client))
    with open(path, 'w') as f:
        f.write(text)


def shell_ships(rel):
    return not rel.endswith(('.py', '.md', '.d.ts'))


def served(rel):
    """Where a published repo file is on the site: the site's own pages at the top, the shell's page under app/,
    the studies under studies/."""
    if rel.startswith(WWW):
        return rel[len(WWW):]
    if rel.startswith('web/'):
        return APP + '/' + rel[len('web/'):]
    return rel


def study_ships(rel, python_dirs):
    """A study's standard layout: study.json, its page part under web/ (never Python nor a type declaration), and the
    modules directly in the folders its Python is imported from, which is all the page's importer
    can reach. Its docs, data, tests and lab notes stay in the repo."""
    if rel == 'study.json':
        return True
    if rel.startswith('web/'):
        return not rel.endswith(('.py', '.d.ts'))
    return rel.endswith('.py') and os.path.dirname(rel) in python_dirs


# an intake's slug carries the article's year
YEAR_IN_NAME = re.compile(r'(?:^|-)(?:19|20)\d\d(?:-|$)')
PDF_NAMED = re.compile(r'`(?:Literature/)?([^`\n]+?\.pdf)`', re.I)


def literature(root):
    """Each study's article summaries (req/setup/literature), {id: [{file, title, paper}]} by file: the Markdown files of its
    docs/literature/ whose name carries a year or which name a PDF, each with its first heading and the PDF it names, null for none."""
    out = {}
    for folder in sorted(glob.glob(os.path.join(root, 'studies', '*', 'docs', 'literature'))):
        found = []
        for path in sorted(glob.glob(os.path.join(folder, '*.md'))):
            text, name = open(path, encoding='utf-8').read(), os.path.basename(path)
            paper = PDF_NAMED.search(text)
            if not paper and not YEAR_IN_NAME.search(name[:-len('.md')]):
                continue
            heading = re.search(r'^#\s+(.+?)\s*$', text, re.M)
            found.append({'file': name, 'title': heading.group(1) if heading else name, 'paper': paper.group(1).strip() if paper else None})
        if found:
            out[folder.split(os.sep)[-3]] = found
    return out


def tracked(root):
    return [p for p in subprocess.run(['git', '-C', root, 'ls-files', '-z'], capture_output=True, check=True, text=True).stdout.split('\0') if p]


def published(root):
    """The repo's files the site serves, repo-relative, in the order git lists them."""
    dirs = {}
    for rel in tracked(root):
        parts = rel.split('/')
        if parts[0] == 'web' and len(parts) > 1 and shell_ships(rel):
            yield rel
        elif parts[0] == 'studies' and len(parts) > 2:
            sid = parts[1]
            if sid not in dirs:
                manifest = os.path.join(root, 'studies', sid, 'study.json')
                dirs[sid] = {d.strip('/') for d in (study_layout.read(os.path.dirname(manifest)).get('python') or {}).get('paths', [])} if os.path.isfile(manifest) else None
            if dirs[sid] is not None and study_ships('/'.join(parts[2:]), dirs[sid]):
                yield rel


def published_study(folder):
    """The study.json the site serves for the study in folder: its own, each look given the part whose picture draws it
    (req/setup/settings/looks)."""
    return study_layout.with_look_parts(json.load(open(os.path.join(folder, 'study.json'), encoding='utf-8')), folder)


def assemble(root, out, env, listing=None):
    """Copies the published set into out/ beside the files tracked there; each study's page carries the name and description the
    Study Directory holds for it (listing, or the studies' own study.json). Returns the file count."""
    kept = {os.path.relpath(os.path.join(root, p), out) for p in tracked(root)}
    for d, _, fs in os.walk(out):
        for f in fs:
            if os.path.relpath(os.path.join(d, f), out) not in kept:
                os.remove(os.path.join(d, f))
    files = list(published(root))
    for rel in files:
        dst = os.path.join(out, served(rel))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if re.fullmatch(r'studies/[^/]+/study\.json', rel):
            write_json(dst, published_study(os.path.join(root, os.path.dirname(rel))), indent=1)
        else:
            shutil.copy2(os.path.join(root, rel), dst)
    app = os.path.join(out, APP)
    for name in GENERATED:
        src = os.path.join(root, 'web', name)
        if os.path.isdir(src):
            shutil.copytree(src, os.path.join(app, name), dirs_exist_ok=True)
        elif os.path.isfile(src):
            shutil.copy2(src, os.path.join(app, name))
    top = {served(rel).split('/')[1] for rel in files if served(rel).startswith(APP + '/')} | set(GENERATED)
    for page in glob.glob(os.path.join(app, '*.html')):
        text = preloads.preloaded(page)
        with open(page, 'w') as f:
            f.write(text)
    index = open(os.path.join(app, 'index.html')).read()
    listing = listing if listing is not None else studies(root)
    for page in study_pages(root, top, listing):
        sid = page[:-len('.html')]
        with open(os.path.join(app, page), 'w') as f:
            f.write(study_head(index, {**study_layout.read(os.path.join(root, 'studies', sid)), **next(s for s in listing if s['id'] == sid)}))
    landing = os.path.join(out, 'index.html')
    text = list_browsers(open(landing).read(), json.load(open(os.path.join(root, 'web', 'browsers.json')))['supported'])
    with open(landing, 'w') as f:
        f.write(text)
    approval(os.path.join(out, APPROVAL), env.get('MICROSOFT_CLIENT_ID'))
    for d, _, fs in os.walk(out):
        for f in fs:
            if f.endswith('.html'):
                path = os.path.join(d, f)
                text = open(path).read()
                shared = share_links(text, os.path.relpath(path, out).replace(os.sep, '/'))
                if shared != text:
                    with open(path, 'w') as g:
                        g.write(shared)
    with open(os.path.join(out, 'sitemap.xml'), 'w') as f:
        f.write(sitemap(out))
    with open(os.path.join(out, 'robots.txt'), 'w') as f:
        f.write(robots())
    with open(os.path.join(out, '_headers'), 'w') as f:
        f.write(headers())
    text = config_js(env)
    if text:
        with open(os.path.join(app, 'config.js'), 'w') as f:
            f.write(text)
    offline_list(out)
    return len(files), bool(text)


def attr(html, tag, value):
    """html with the content (a meta) or href (a link) of the one tag matching tag set to value."""
    got = re.subn(rf'({tag}[^>]*?(?:content|href)=")[^"]*(")', lambda m: m.group(1) + value + m.group(2), html, count=1)
    if not got[1]:
        raise ValueError(f'the page has no {tag}')
    return got[0]


def study_head(index, m):
    """The page as a study's own address serves it: its title, description, icon and poster (req/shell/site/icons), each
    relative to the page, as the shell names them."""
    base = f'../studies/{m["id"]}/'
    html = re.sub(r'<title>[^<]*</title>', lambda _: f'<title>{escape(m["title"])}</title>', index, count=1)
    html = attr(html, '<meta property="og:title"', escape(m['title']))
    html = attr(html, '<meta property="og:url"', m['id'])
    if 'icon' in m:
        html = attr(html, '<link rel="icon"', base + m['icon'])
    if 'poster' in m:
        html = attr(html, '<meta property="og:image"', base + m['poster'])
    if 'description' in m:
        html = attr(html, '<meta name="description"', escape(m['description']))
        html = attr(html, '<meta property="og:description"', escape(m['description']))
    return html


def share_links(html, page):
    """A page's og:image and og:url as full addresses, which a link's preview needs: the page names them relative
    to itself (page: its path on the site)."""
    here = SITE_URL + '/' + page
    for prop in ('og:image', 'og:url'):
        m = re.search(rf'<meta property="{prop}" content="([^"]*)"', html)
        if m:
            html = attr(html, f'<meta property="{prop}"', urllib.parse.urljoin(here, m.group(1)))
    return html


def list_browsers(landing, supported):
    """The landing page with the browsers the page supports, as the status bar checks for them (req/shell/browsers/supported)."""
    items = ''.join(f'\n<li>{escape(b["name"])} {b["from"]} or later</li>' for b in supported)
    got = re.subn(r'(<ul [^>]*id="browsers"[^>]*>)(</ul>)', lambda m: m.group(1) + items + '\n' + m.group(2), landing, count=1)
    if not got[1]:
        raise ValueError('the landing page has no empty <ul id="browsers">')
    return got[0]

def site_pages(out):
    """The addresses of the site's own pages, never the app's or a study's (req/shell/site/crawlers)."""
    pages = ['/']
    pages += sorted('/' + f[:-len('.html')] for f in os.listdir(out) if f.endswith('.html') and f not in PAGES_NOT_LISTED)
    return [SITE_URL + p for p in pages]


def sitemap(out):
    urls = ''.join(f'  <url><loc>{u}</loc></url>\n' for u in site_pages(out))
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n'


def robots():
    """Crawlers kept off the app, every study's address in it included (req/shell/site/crawlers)."""
    return f'User-agent: *\nDisallow: /{APP}/\n\nSitemap: {SITE_URL}/sitemap.xml\n'


def headers():
    """Cloudflare's _headers, where an address takes the lines of every rule it matches: on every address, what keeps a
    browser to https, to the types the site states and to frames of the site's own, and the address a link away tells
    (req/shell/site/headers); and the app's service worker allowed to serve the app's address with no slash too, which
    the site redirects to the app's own (req/shell/offline/default)."""
    return ('/*\n  Strict-Transport-Security: max-age=31536000\n  X-Content-Type-Options: nosniff\n'
            '  X-Frame-Options: SAMEORIGIN\n  Referrer-Policy: strict-origin-when-cross-origin\n'
            f'/{APP}/sw.js\n  Service-Worker-Allowed: /{APP}\n')


def offline_list(out):
    """Writes out/app/offline.json, {files: [{path, sha256}]}: every file of the app and the studies, and the files at
    the site's top the app's pages load, by its path from the app, where the app's service worker reads it."""
    app, files = os.path.join(out, APP), []
    for top in OFFLINE_TREES:
        for d, _, fs in os.walk(os.path.join(out, top)):
            for f in fs:
                path = os.path.join(d, f)
                rel = os.path.relpath(path, app).replace(os.sep, '/')
                if rel != OFFLINE and rel not in OFFLINE_NOT and (not rel.split('/', 3)[-1].startswith(STUDY_LOOKS) or rel.split('/', 3)[-1] == STUDY_VIEW_LOOKS):
                    files.append({'path': rel, 'sha256': hashlib.sha256(open(path, 'rb').read()).hexdigest()})
    for name in OFFLINE_FILES:
        path = os.path.join(out, name)
        # the release's own tree holds the analytics loader; a tree built elsewhere, for a test, may not
        if not os.path.exists(path):
            continue
        files.append({'path': os.path.relpath(path, app).replace(os.sep, '/'), 'sha256': hashlib.sha256(open(path, 'rb').read()).hexdigest()})
    with open(os.path.join(app, OFFLINE), 'w') as f:
        json.dump({'files': sorted(files, key=lambda e: e['path'])}, f, indent=1)


def write_json(path, value, **kw):
    """Written whole or not at all, so a reader of web/ meanwhile, a test running beside the build among them,
    sees the old file or the new one, never a truncated one."""
    tmp = f'{path}.{os.getpid()}.tmp'
    with open(tmp, 'w') as f:
        json.dump(value, f, **kw)
    os.replace(tmp, path)


def vendor():
    """The pinned wheels into web/vendor/, each file swapped in whole and the stale ones then removed, so the
    folder is never empty or half-written while the build runs."""
    os.makedirs(SITE, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=os.path.dirname(SITE)) as tmp:
        subprocess.run([sys.executable, '-m', 'pip', 'download', '-q', '--no-deps', '--only-binary', ':all:', '-d', tmp, *wheels()], check=True)
        got = sorted(os.listdir(tmp))
        os.makedirs(OUT, exist_ok=True)
        for f in got:
            os.replace(os.path.join(tmp, f), os.path.join(OUT, f))
    write_json(os.path.join(OUT, 'wheels.json'), [f for f in got if f.endswith('.whl')])
    for f in set(os.listdir(OUT)) - set(got) - {'wheels.json'}:
        os.remove(os.path.join(OUT, f))


if __name__ == '__main__':
    vendor()
    write_json(version_history.OUT, version_history.history(ROOT), indent=1)
    directory = studies(ROOT)
    write_json(os.path.join(WEB, 'studies.json'), directory, indent=1)
    write_json(os.path.join(WEB, 'literature.json'), literature(ROOT), indent=1)
    count, drive = assemble(ROOT, SITE, os.environ, listing=directory)
    size = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(SITE) for f in fs)
    print(f'build: assembled {count} repo files under dev/build/site/, {size / 1e6:.1f} MB; '
          + ('Google Drive loading is on' if drive else 'no GOOGLE_API_KEY, so Google Drive loading stays off'))

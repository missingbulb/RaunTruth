"""req/shell/site/published-files: the shell decides what is published, from the studies' standard layout; req/shell/site/visit-counting: visits are
counted on the released site only; req/shell/site/app-address: the app is under /app/ and the site's own pages at its top; req/shell/site/policies, req/shell/site/license: the privacy policy, terms and license are published there and linked; req/shell/site/landing: the landing page; req/shell/site/icons: the
icons and posters; req/shell/site/crawlers: the sitemap and robots.txt.

Run: python3 -m pytest web-tests/test_published_site.py

How it works: the site is assembled by the build into a scratch folder, which is walked and compared with what the
repo's tree, globbed, says should be published.
"""
import glob
import hashlib
import html as markup
import io
import json
import os
import pytest
import re
import sys
import tarfile
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'build'))
import build
import vendored
from PIL import Image

STUDIES = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(os.path.join(ROOT, 'studies', '*', 'study.json')))


def published():
    return set(build.published(ROOT))


def test_every_study_ships_its_manifest_page_part_and_python():
    got = published()
    for sid in STUDIES:
        base = f'studies/{sid}'
        m = build.study_layout.read(os.path.join(ROOT, base))
        assert f'{base}/study.json' in got and f'{base}/{m["logic"]}' in got, sid
        for panel in m.get('panels', {}).values():
            for f in panel.values():
                assert f'{base}/{f}' in got, f
        for key in ('panels', 'style'):
            for f in build.web_files(os.path.join(ROOT, base), key):
                assert f'{base}/{f}' in got, f
        for d in (m.get('python') or {}).get('paths', []):
            for f in glob.glob(os.path.join(ROOT, base, d, '*.py')):
                assert os.path.relpath(f, ROOT) in got, f
        if 'thumbs' in m:
            assert any(p.startswith(f'{base}/{m["thumbs"]}') for p in got)


def test_nothing_else_of_a_study_ships():
    for p in published():
        if not p.startswith('studies/'):
            continue
        sid, rest = p.split('/')[1], p.split('/', 2)[2]
        m = build.study_layout.read(os.path.join(ROOT, 'studies', sid))
        top = [d.rstrip('/') for d in (m.get('python') or {}).get('paths', [])]
        python = rest.endswith('.py') and os.path.dirname(rest) in top
        page = rest.startswith('web/') and not rest.endswith(('.py', '.d.ts'))
        assert rest == 'study.json' or python or page, p


def test_every_file_a_study_page_fetches_is_published():
    """A file a study's page reads beside its own module (new URL(..., import.meta.url)) must ship with it; a
    folder it reads under (a base address handed to an engine) must ship with files in it."""
    got, fetched = published(), []
    modules = glob.glob(os.path.join(ROOT, 'studies', '*', 'web', '**', '*.js'), recursive=True)
    assert len(modules) >= 20, f'found {len(modules)} study modules: the sweep is not looking at the study pages'
    for module in modules:
        rel = os.path.relpath(module, ROOT)
        for target in re.findall(r'new URL\("([^"]+)", import\.meta\.url\)', open(module).read()):
            fetched.append((rel, os.path.normpath(os.path.join(os.path.dirname(rel), target))))
    missing = [f'{m} fetches {t}' for m, t in fetched if t not in got and not any(g.startswith(t + '/') for g in got)]
    assert not missing, missing


def test_research_files_stay_home():
    """A study's research (its docs, lab, algorithm tests, data notes and requirements) is never published."""
    got = published()
    research = [p for p in glob.glob('studies/*/**', root_dir=ROOT, recursive=True) if os.path.isfile(os.path.join(ROOT, p))
                if re.match(r'studies/[^/]+/(docs|lab|algorithm-tests|data)/|studies/[^/]+/requirements\.md$', p)]
    assert len(research) >= 20, f'found {len(research)} research files: the sweep is not looking at the studies'
    assert not [p for p in research if p in got]
    assert not any(p.startswith('dev/') for p in got)


def test_the_shell_ships_its_page_and_not_its_tooling():
    got = published()
    for page in ('web/index.html', 'web/study/shell.js', 'web/python_worker.js', 'web/sw.js', 'web/config.js', 'web/logo.svg',
                 'web/icon.svg', 'web/poster.jpg'):
        assert page in got, page
    assert 'web/version_history.md' not in got


def test_a_type_declaration_stays_home_beside_the_module_it_describes():
    assert not build.shell_ships('web/study/records.d.ts') and build.shell_ships('web/study/records.js')
    assert not build.study_ships('web/model/shapes.d.ts', set()) and build.study_ships('web/model/shapes.js', set())


def test_the_repo_around_the_site_never_ships():
    for p in published():
        assert p.split('/')[0] in ('web', 'studies'), p


def test_no_unsupported_study_is_built(tmp_path):
    """A study under unsupported-studies/ is out of the build: not shipped, listed, given a page, kept offline or fetched for."""
    held = glob.glob(os.path.join(ROOT, 'unsupported-studies', '*', 'study.json'))
    gone = {os.path.basename(os.path.dirname(p)): build.study_layout.read(os.path.dirname(p)) for p in held}
    assert len(gone) >= 1, 'found no unsupported study: the sweep is not looking at them'
    build.assemble(ROOT, str(tmp_path), {})
    offline = [f['path'] for f in json.load(open(tmp_path / 'app' / 'offline.json'))['files']]
    assert not set(gone) & {s['id'] for s in build.studies(ROOT)}, 'listed in the Study Directory'
    pinned = set(build.wheels())
    for sid, m in gone.items():
        assert not [p for p in published() if sid in p.split('/')], sid
        assert not (tmp_path / 'studies' / sid).exists() and not (tmp_path / 'app' / f'{sid}.html').exists(), sid
        assert not [p for p in offline if re.search(rf'(^|/){re.escape(sid)}(/|\.html$)', p)], sid
        assert not pinned & set((m.get('python') or {}).get('wheels', [])), sid


def test_assembling_copies_the_set_under_the_published_tree(tmp_path):
    tracked = open(os.path.join(ROOT, 'web', 'config.js')).read()
    build.assemble(ROOT, str(tmp_path), {'GOOGLE_API_KEY': 'k', 'MICROSOFT_CLIENT_ID': 'acme-app'})
    on_disk = {os.path.relpath(os.path.join(d, f), tmp_path) for d, _, fs in os.walk(tmp_path) for f in fs}
    assert {build.served(p) for p in published()} <= on_disk
    assert '"apiKey": "k"' in open(tmp_path / 'app' / 'config.js').read()
    assert open(os.path.join(ROOT, 'web', 'config.js')).read() == tracked, 'the build rewrote the tracked web/config.js'


def test_the_app_is_under_app_beside_the_studies_and_the_site_pages_at_the_top(tmp_path):
    build.assemble(ROOT, str(tmp_path), {})
    assert (tmp_path / 'app' / 'index.html').is_file() and (tmp_path / 'app' / 'study' / 'shell.js').is_file()
    assert not (tmp_path / 'web').exists() and not (tmp_path / 'study').exists() and not (tmp_path / 'app' / 'www').exists()
    assert all((tmp_path / 'studies' / sid / 'study.json').is_file() for sid in STUDIES)
    assert not (tmp_path / 'studies' / 'teststudy').exists(), 'the tests\' study is not published'
    for page in ('index.html', 'privacy.html', 'terms.html', 'license.html', 'robots.txt', 'sitemap.xml', 'favicon.svg', 'favicon.ico'):
        assert (tmp_path / page).is_file(), page
    assert build.served('web/sw.js') == 'app/sw.js' and build.served('web/www/index.html') == 'index.html'
    assert build.served('studies/acme/study.json') == 'studies/acme/study.json'


def test_no_address_from_before_the_move_is_redirected(tmp_path):
    """req/shell/site/app-address: the owner chose to let /<id>, /web/... and /?study= go unserved: nothing redirects them."""
    build.assemble(ROOT, str(tmp_path), {})
    assert not (tmp_path / '_redirects').exists()
    assert not any((tmp_path / (s + '.html')).exists() for s in STUDIES)


def test_the_page_loads_the_analytics_loader_and_the_loader_waits_for_its_token():
    page = open(os.path.join(ROOT, 'web', 'index.html')).read()
    assert 'src="../analytics.js"' in page
    loader = open(os.path.join(ROOT, 'dev', 'build', 'site', 'analytics.js')).read()
    assert "'REPLACE_WITH_CLOUDFLARE_WEB_ANALYTICS_TOKEN'" in loader


def test_the_wrangler_config_builds_and_publishes_the_site_tree():
    w = json.load(open(os.path.join(ROOT, 'wrangler.json')))
    assert w['assets']['directory'] == './dev/build/site'
    assert w['build']['command'] == 'python3 dev/tools/build/build.py'
    assert {r['pattern'] for r in w['routes'] if r.get('custom_domain')} == {'rauntruth.com', 'www.rauntruth.com'}


def listed_studies(tmp_path, *studies):
    for sid in studies:
        os.makedirs(tmp_path / 'studies' / sid)
        (tmp_path / 'studies' / sid / 'study.json').write_text(json.dumps(dict(id=sid, title=sid.title())))
    return str(tmp_path)


def test_each_listed_study_is_published_under_its_own_path(tmp_path):
    """req/shell/study/folder-and-address: rauntruth.com/app/<id> is the page, published again as app/<id>.html, which Cloudflare serves at /app/<id>."""
    root = listed_studies(tmp_path, 'alpha', 'mine')
    assert build.study_pages(root, {'index.html', 'shell.js'}) == ['alpha.html', 'mine.html']


def test_a_study_whose_path_the_site_already_serves_is_refused(tmp_path):
    root = listed_studies(tmp_path, 'vendor')
    for taken in ({'vendor'}, {'vendor.html'}):
        try:
            build.study_pages(root, taken)
        except ValueError as e:
            assert 'vendor' in str(e)
        else:
            raise AssertionError(f'a study named vendor was published over {taken}')


def test_a_study_named_setup_is_refused(tmp_path):
    """req/setup/page: app/setup is Study Setup's address, which no study may take, whatever the app serves at its top."""
    root = listed_studies(tmp_path, 'setup')
    with pytest.raises(ValueError, match='setup'):
        build.study_pages(root, {'index.html', 'shell.js'})


def test_the_setup_page_ships_under_app_and_is_left_out_of_the_offline_list(tmp_path):
    """req/setup/page: Study Setup is online only, so the page and what only it loads are not kept for working offline."""
    assert {'web/setup.html', 'web/study-management/setup.js', 'web/study-management/setup.css'} <= published()
    build.assemble(ROOT, str(tmp_path), {})
    assert (tmp_path / 'app' / 'setup.html').is_file()
    listed = {f['path'] for f in json.load(open(tmp_path / 'app' / 'offline.json'))['files']}
    assert not listed & {'setup.html', 'study-management/setup.js', 'study-management/setup.css', 'study-management/data_mode.js'}, listed
    # each section's panel, a module and mostly a stylesheet of its own, is Study Setup's alone; the Article shares the About's
    panels = {f'study-management/panels/{n}.{ext}' for n in ('study', 'view_defaults', 'tagging', 'looks', 'algorithm', 'sources', 'permissions', 'images') for ext in ('js', 'css')}
    panels.add('study-management/panels/article.js')
    panels.add('study-management/panels/looks_areas.svg')
    assert {f[len('web/'):] for f in published() if f.startswith('web/study-management/panels/')} == panels
    assert not listed & panels, listed
    # the studies' pictures of their looks are Study Setup's alone too (req/setup/settings/looks), but the view's, which the
    # study page's Model menu shows (req/shell/image/model-preview)
    looks = [p for p in listed if p.startswith('../studies/') and '/web/looks/' in p and not p.endswith('/web/looks/view.svg')]
    drawn = [sid for sid in STUDIES if os.path.isfile(os.path.join(ROOT, 'studies', sid, 'web', 'looks', 'view.svg'))]
    assert drawn and not looks, looks
    for sid in drawn:
        assert (tmp_path / 'studies' / sid / 'web' / 'looks' / 'ring.svg').is_file(), sid
        assert f'../studies/{sid}/web/looks/view.svg' in listed, 'the view picture is kept for working offline'
    assert {'index.html', 'study/shell.js'} <= listed


def test_the_repos_studies_take_no_path_the_app_serves():
    top = {p.split('/')[1] for p in map(build.served, published()) if p.startswith('app/')} | set(build.GENERATED)
    assert len(top) >= 5, top
    assert sorted(build.study_pages(ROOT, top)) == sorted(f'{sid}.html' for sid in STUDIES)


def test_the_privacy_policy_terms_and_license_are_published_at_the_top_and_linked(tmp_path):
    build.assemble(ROOT, str(tmp_path), {})
    landing, app = (tmp_path / 'index.html').read_text(), (tmp_path / 'app' / 'index.html').read_text()
    for page in ('privacy', 'terms', 'license'):
        text = (tmp_path / (page + '.html')).read_text()
        # served at /privacy, /terms and /license, linked without .html (Cloudflare redirects the .html form)
        assert re.search(rf'<a [^>]*href="{page}"', landing), f'the landing page does not link {page}'
        assert re.search(rf'<a [^>]*href="\.\./{page}"', app), f'the app does not link {page}'
        assert re.search(r'<a [^>]*href="mailto:[^"]+@[^"]+"', text), f'{page} gives no way to reach whoever runs the site'
        assert re.search(r'<a [^>]*href="(/|\./)"', text), f'{page} does not link back to the landing page'
    privacy = (tmp_path / 'privacy.html').read_text()
    # Google's consent screen requires the policy to say Google user data is used under its Limited Use rules
    assert 'https://developers.google.com/terms/api-services-user-data-policy' in privacy and 'Limited Use' in privacy


def test_an_administrators_page_opens_microsofts_approval_of_this_site(tmp_path):
    """req/shell/onedrive/approval: the page is the site's own where Microsoft is on, and asks for what the sign-in asks for."""
    build.assemble(ROOT, str(tmp_path), {})
    assert not (tmp_path / 'microsoft-approval.html').exists(), 'published with no Microsoft app to approve'
    build.assemble(ROOT, str(tmp_path), {'GOOGLE_API_KEY': 'k', 'MICROSOFT_CLIENT_ID': 'acme-app'})
    page = (tmp_path / 'microsoft-approval.html').read_text()
    [link] = re.findall(r'href="(https://login\.microsoftonline\.com/[^"]+)"', page)
    asked = urllib.parse.parse_qs(urllib.parse.urlsplit(markup.unescape(link)).query)
    assert asked['client_id'] == ['acme-app'] and asked['redirect_uri'] == [build.SITE_URL + '/connected'] and 'acme-app</code>' in page
    asks = signing_in_asks()
    assert len(asks) >= 5 and sorted(s.split('/')[-1] for s in asked['scope'][0].split()) == sorted(asks)
    for scope in asks:
        assert f'<code>{scope}</code>' in page, f'the page does not say that {scope} is asked for'
    # served without .html, the app and the sitemap naming it so
    assert build.SITE_URL + '/microsoft-approval<' in (tmp_path / 'sitemap.xml').read_text()


def signing_in_asks():
    """What signing in with Microsoft asks for, by the page's own code."""
    signing, store = (open(os.path.join(ROOT, 'web', *p.split('/'))).read() for p in ('shell/identity/microsoft.js', 'storage/systems/onedrive.js'))
    asked = re.search(r'const scopes = `([^`$]+)\$\{access\.write\}`', signing).group(1).split()
    return [*asked, re.search(r'write: "([^"]+)"', store).group(1).split('/')[-1]]


def words(html):
    return ' '.join(re.sub(r'<[^>]+>', ' ', html).split())


def test_the_license_page_carries_the_repos_mit_license_word_for_word(tmp_path):
    build.assemble(ROOT, str(tmp_path), {})
    license = open(os.path.join(ROOT, 'LICENSE')).read()
    assert ' '.join(license.split()) in words((tmp_path / 'license.html').read_text())


def test_the_landing_page_opens_the_app_and_lists_no_study(tmp_path):
    """req/shell/site/landing: studies are offered by the app's switcher, to those Drive's sharing lets see them."""
    build.assemble(ROOT, str(tmp_path), {})
    landing = (tmp_path / 'index.html').read_text()
    assert re.search(r'<a [^>]*href="app/"', landing), 'the landing page does not open the app'
    assert len(build.studies(ROOT)) >= 3
    assert not re.search(r'id="studies"', landing), 'the landing page has a list of studies'
    for s in build.studies(ROOT) + [dict(id='teststudy', title='TestStudy')]:
        assert not re.search(rf'href="app/{re.escape(s["id"])}"', landing), f'{s["id"]} is linked from the landing page'
        assert s['title'] not in landing, f'{s["title"]} is named on the landing page'
    assert 'src="analytics.js"' in landing


def test_the_landing_page_says_phones_and_tablets_are_not_supported(tmp_path):
    """req/shell/site/landing, req/shell/browsers/supported: beside the browsers, a phone or tablet is said to be outside them."""
    build.assemble(ROOT, str(tmp_path), {})
    said = re.sub(r'<[^>]+>', ' ', (tmp_path / 'index.html').read_text().partition('Supported browsers')[2].partition('</ul>')[0])
    assert re.search(r'phones? and tablets? are not supported', said, re.I), said


def test_every_folder_the_build_publishes_from_is_one_a_release_watches():
    """req/shell/site/published-files: wrangler.json's watch_dir is what tells a release that a change reaches the site."""
    watched = json.load(open(os.path.join(ROOT, 'wrangler.json')))['build']['watch_dir']
    sources = {p.split('/')[0] for p in build.published(ROOT)}
    assert {'web', 'studies'} <= sources and not sources - set(watched), f'published from, but not watched: {sorted(sources - set(watched))}'


def test_the_landing_page_shows_the_intro_video_and_reaches_youtube_only_on_play(tmp_path):
    """req/shell/site/landing: a still the site serves, linking the video; nothing of YouTube's is loaded by the page as served."""
    build.assemble(ROOT, str(tmp_path), {})
    landing = (tmp_path / 'index.html').read_text()
    video = re.search(r'<a [^>]*class="video"[^>]*href="https://www\.youtube\.com/watch\?v=[\w-]{11}"[^>]*>(.*?)</a>', landing, re.S)
    assert video, 'the landing page does not link its intro video'
    still = re.search(r'<img [^>]*src="([^"]+)"', video.group(1))
    assert still and (tmp_path / still.group(1)).is_file(), 'the video has no still picture the site serves'
    assert '<iframe' not in landing, 'the landing page loads a player before anyone presses play'
    loaded = re.findall(r'<(?:script|img|link|source|video)\b[^>]*\b(?:src|href)="([^"]+)"', landing)
    assert len(loaded) >= 5 and not [u for u in loaded if re.match(r'(https?:)?//', u)], f'the landing page loads from another site: {loaded}'
    assert 'YouTube' in (tmp_path / 'privacy.html').read_text(), 'the privacy policy does not name YouTube'


def test_the_landing_page_opens_on_the_video_and_shows_the_app_after_how_it_works(tmp_path):
    """req/shell/site/landing: the hero carries the intro video; screenshots of the app the site serves follow How it works;
    "never uploaded" and "open source" are said once each."""
    build.assemble(ROOT, str(tmp_path), {})
    landing = (tmp_path / 'index.html').read_text()
    hero = re.search(r'<section class="hero">(.*?)</section>', landing, re.S)
    assert hero and 'class="video"' in hero.group(1), 'the hero does not carry the intro video'
    after = landing.split('<h2>How it works</h2>')[1]
    shots = re.findall(r'<img [^>]*class="shot"[^>]*src="([^"]+)"', after)
    assert len(shots) >= 2 and all((tmp_path / s).is_file() for s in shots), f'How it works is not followed by two screenshots the site serves: {shots}'
    body = re.sub(r'<[^>]+>', ' ', landing.split('<body>')[1]).lower()
    for promise in ('never uploaded', 'open source'):
        assert body.count(promise) == 1, f'the landing page says "{promise}" {body.count(promise)} times'


def test_the_landing_page_lists_the_supported_browsers_the_page_checks_for(tmp_path):
    """req/shell/browsers/supported: the landing page's list is the one the status bar's icon is drawn from."""
    build.assemble(ROOT, str(tmp_path), {})
    landing = (tmp_path / 'index.html').read_text()
    supported = json.load(open(os.path.join(ROOT, 'web', 'browsers.json')))['supported']
    assert len(supported) >= 2
    listed = re.search(r'<ul [^>]*id="browsers"[^>]*>(.*?)</ul>', landing, re.S)
    assert listed, 'the landing page has no list of supported browsers'
    items = re.findall(r'<li>([^<]*)</li>', listed.group(1))
    assert items == [f'{b["name"]} {b["from"]} or later' for b in supported], items


def meta(html, prop):
    m = re.search(rf'<meta (?:property|name)="{prop}" content="([^"]*)"', html)
    return m and markup.unescape(m.group(1))


def icon_of(html):
    m = re.search(r'<link rel="icon"[^>]*href="([^"]*)"', html)
    return m and m.group(1)


def poster(path):
    im = Image.open(path)
    return im.format, im.size


def test_the_site_and_the_app_each_carry_their_own_icon_and_poster(tmp_path):
    build.assemble(ROOT, str(tmp_path), {})
    site = build.SITE_URL
    for page in ('index.html', 'privacy.html', 'terms.html', 'license.html'):
        html = (tmp_path / page).read_text()
        assert icon_of(html) == 'favicon.svg', page
    landing, app = (tmp_path / 'index.html').read_text(), (tmp_path / 'app' / 'index.html').read_text()
    assert icon_of(app) == 'icon.svg'
    assert (tmp_path / 'favicon.svg').read_bytes() != (tmp_path / 'app' / 'icon.svg').read_bytes()
    assert meta(landing, 'og:image') == site + '/poster.jpg' and meta(app, 'og:image') == site + '/app/poster.jpg'
    assert meta(landing, 'og:url') == site + '/' and meta(app, 'og:url') == site + '/app/'
    for html in (landing, app):
        assert meta(html, 'og:title') and meta(html, 'og:description') and meta(html, 'twitter:card') == 'summary_large_image'
    assert poster(tmp_path / 'poster.jpg') == ('JPEG', (1200, 630)) and poster(tmp_path / 'app' / 'poster.jpg') == ('JPEG', (1200, 630))
    assert (tmp_path / 'poster.jpg').read_bytes() != (tmp_path / 'app' / 'poster.jpg').read_bytes()
    assert Image.open(tmp_path / 'favicon.ico').format == 'ICO'


def test_a_studys_address_carries_its_own_icon_and_poster_or_the_apps(tmp_path):
    """req/shell/site/icons: a study's icon and poster, at their fixed places under its web/ (req/shell/study/layout), and the name and
    description its study.json gives the Study Directory reach its address."""
    build.assemble(ROOT, str(tmp_path), {})
    site, own = build.SITE_URL, 0
    listed = build.studies(ROOT)
    assert len(listed) >= 3
    for s in listed:
        m = build.study_layout.read(os.path.join(ROOT, 'studies', s['id']))
        html = (tmp_path / 'app' / (s['id'] + '.html')).read_text()
        assert meta(html, 'og:title') == m['title'] and re.search(rf'<title>{re.escape(m["title"])}</title>', html)
        assert meta(html, 'og:url') == f'{site}/app/{s["id"]}'
        assert icon_of(html) == (f'../studies/{s["id"]}/{m["icon"]}' if 'icon' in m else 'icon.svg'), s
        assert meta(html, 'og:image') == (f'{site}/studies/{s["id"]}/{m["poster"]}' if 'poster' in m else f'{site}/app/poster.jpg'), s
        if 'poster' in m:
            assert poster(tmp_path / 'studies' / s['id'] / m['poster']) == ('JPEG', (1200, 630)), s
        if 'description' in m:
            assert meta(html, 'og:description') == m['description'] and meta(html, 'description') == m['description'], s
        own += 'icon' in m and 'poster' in m and 'description' in m
    assert own >= 1, 'no study sets its own icon, poster and description: the substitution is not exercised'


def test_the_sitemap_lists_the_sites_own_pages_never_the_app_or_a_study(tmp_path):
    build.assemble(ROOT, str(tmp_path), {})
    site = build.SITE_URL
    listed = re.findall(r'<loc>([^<]+)</loc>', (tmp_path / 'sitemap.xml').read_text())
    assert set(listed) == {site + '/', site + '/privacy', site + '/terms', site + '/license'}, listed


def test_robots_names_the_sitemap_and_keeps_crawlers_off_the_app(tmp_path):
    build.assemble(ROOT, str(tmp_path), {})
    robots = (tmp_path / 'robots.txt').read_text()
    assert f'Sitemap: {build.SITE_URL}/sitemap.xml' in robots and 'User-agent: *' in robots
    rules = re.findall(r'^Disallow: (\S+)$', robots, re.M)
    assert rules == ['/app/'], rules
    # every page the sitemap lists stays open to crawlers
    for url in re.findall(r'<loc>([^<]+)</loc>', (tmp_path / 'sitemap.xml').read_text()):
        assert not url[len(build.SITE_URL):].startswith('/app/'), url


def test_the_build_lists_every_file_the_app_needs_offline_with_its_hash(tmp_path):
    """req/shell/offline/default: app/offline.json names each file of the app and the studies with its SHA-256, by its path from the app,
    but itself; the site's own pages lie outside the app's worker and are left out."""
    build.assemble(ROOT, str(tmp_path), {})
    app = tmp_path / 'app'
    files = json.load(open(app / 'offline.json'))['files']
    on_disk = {os.path.relpath(os.path.join(d, f), app).replace(os.sep, '/') for top in ('app', 'studies')
               for d, _, fs in os.walk(tmp_path / top) for f in fs}
    setup_only = {p for p in on_disk if p.startswith('../studies/') and p.split('/', 3)[-1].startswith(build.STUDY_LOOKS) and p.split('/', 3)[-1] != build.STUDY_VIEW_LOOKS}
    assert {f['path'] for f in files} == on_disk - {'offline.json'} - set(build.OFFLINE_NOT) - setup_only
    for f in files:
        assert f['sha256'] == hashlib.sha256(open(app / f['path'], 'rb').read()).hexdigest(), f['path']
    listed = {f['path'] for f in files}
    assert {'index.html', 'study/shell.js', 'sw.js'} <= listed
    assert [p for p in listed if re.fullmatch(r'\.\./studies/[^/]+/study\.json', p)]


def three_archive(**changed):
    """npm's archive of three as the test's own bytes: every pinned file, those in changed holding what it says."""
    held = io.BytesIO()
    with tarfile.open(fileobj=held, mode='w:gz') as tar:
        for path in vendored.LIBRARIES['three']['files']:
            data = changed.get(os.path.basename(path).split('.')[0], path.encode())
            info = tarfile.TarInfo('package/' + path)
            info.size = len(data)
            tar.addfile(info, io.BytesIO(data))
    return held.getvalue()


def pinned_to_the_archive(monkeypatch):
    files = vendored.LIBRARIES['three']['files']
    monkeypatch.setitem(vendored.LIBRARIES, 'three', {'version': '1.2.3', 'files': {p: hashlib.sha256(p.encode()).hexdigest() for p in files}})


def test_three_is_vendored(tmp_path, monkeypatch):
    """req/shell/site/published-files: three.js is a file of the site's own, taken from npm only as pinned, and kept for offline."""
    monkeypatch.setattr(build, 'WEB', str(tmp_path / 'web'))
    monkeypatch.setattr(build, 'OUT', str(tmp_path / 'web/vendor'))
    monkeypatch.setattr(build, 'SITE', str(tmp_path / 'site'))
    monkeypatch.setattr(build, 'wheels', lambda: [])
    build.vendor()
    # a second build finds the library there beside a wheel and a version of it no one names any more
    (tmp_path / 'web/vendor/stale.whl').write_bytes(b'')
    (tmp_path / 'web/vendor/three-0.1.0').mkdir()
    (tmp_path / 'web/vendor/three-0.1.0/three.core.min.js').write_bytes(b'')
    build.vendor()
    folder = vendored.folder('three')
    served = tmp_path / 'web/vendor' / folder
    assert sorted(os.listdir(tmp_path / 'web/vendor')) == [folder, 'wheels.json']
    for path, sha in vendored.LIBRARIES['three']['files'].items():
        assert hashlib.sha256((served / os.path.basename(path)).read_bytes()).hexdigest() == sha, path
    # what each file imports is one of them, by a path beside it: nothing of it is asked of another host
    scripts = [f for f in os.listdir(served) if f.endswith('.js')]
    imported = {m for f in scripts for m in re.findall(r'\bfrom\s*["\']([^"\']+)["\']', (served / f).read_text())}
    assert imported and all(re.fullmatch(r'\./[\w.]+', m) and m[2:] in scripts for m in imported), imported
    # the page loads it from there, and the build publishes that folder and lists it to keep
    loads = [m for f in glob.glob(os.path.join(ROOT, 'web', '**', '*.js'), recursive=True) if os.sep + 'vendor' + os.sep not in f
             for m in re.findall(r'["\'`]([^"\'`]*three\.module[^"\'`]*)["\'`]', open(f).read())]
    assert loads and all(m.startswith('../') and m.endswith(f'/vendor/{folder}/three.module.min.js') for m in loads), loads
    monkeypatch.undo()
    root = published_copy(tmp_path, served)
    build.assemble(root, str(tmp_path / 'out'), {})
    listed = {f['path'] for f in json.load(open(tmp_path / 'out/app/offline.json'))['files']}
    assert {f'vendor/{folder}/{f}' for f in scripts} <= listed


def published_copy(tmp_path, three):
    """The repo with three vendored, as links beside a web/ of its own, so a run beside this one never sees it."""
    root = tmp_path / 'repo'
    root.mkdir()
    for name in os.listdir(ROOT):
        if name != 'web':
            os.symlink(os.path.join(ROOT, name), root / name)
    (root / 'web').mkdir()
    for name in os.listdir(os.path.join(ROOT, 'web')):
        if name != 'vendor':
            os.symlink(os.path.join(ROOT, 'web', name), root / 'web' / name)
    (root / 'web/vendor').mkdir()
    os.symlink(three, root / 'web/vendor' / vendored.folder('three'))
    return str(root)


def test_a_library_not_as_pinned_is_never_served(tmp_path, monkeypatch):
    pinned_to_the_archive(monkeypatch)
    asked = []
    fetched = lambda data: lambda url: asked.append(url) or data
    with pytest.raises(ValueError, match='three.core.min.js'):
        vendored.vendor(str(tmp_path / 'out'), str(tmp_path / 'none'), fetched(three_archive(three=b'another')))
    assert not (tmp_path / 'out').exists(), 'a file of an archive refused was written'
    # an installed package of other bytes is not taken: npm's is
    (tmp_path / 'installed/three/build').mkdir(parents=True)
    (tmp_path / 'installed/three/build/three.core.min.js').write_bytes(b'altered')
    vendored.vendor(str(tmp_path / 'out'), str(tmp_path / 'installed'), fetched(three_archive()))
    assert (tmp_path / 'out/three-1.2.3/three.core.min.js').read_bytes() == b'build/three.core.min.js'
    assert asked == ['https://registry.npmjs.org/three/-/three-1.2.3.tgz'] * 2


def test_the_build_lists_each_studys_article_summaries_with_the_paper_each_names(tmp_path):
    """req/setup/literature: a summary is a file with a year in its name or one naming a PDF; its paper is the first PDF it names in backticks."""
    lit = tmp_path / 'studies' / 'acme' / 'docs' / 'literature'
    lit.mkdir(parents=True)
    (lit / 'README.md').write_text('# Index\n\nThe notes.\n')
    (lit / 'doe-2021-widgets.md').write_text('# Doe 2021 — Widgets\n\n*PDF: kept in the Drive `Literature` folder as\n`Widgets, counted.pdf`, then `Other.pdf`.*\n')
    (lit / 'roe-1999-gears.md').write_text('# Roe 1999 — Gears\n\nNo file is named.\n')
    (lit / 'biology.md').write_text('Read from `Literature/A review.PDF`.\n')
    (tmp_path / 'studies' / 'bare' / 'docs' / 'literature').mkdir(parents=True)
    assert build.literature(str(tmp_path)) == {'acme': [
        {'file': 'biology.md', 'title': 'biology.md', 'paper': 'A review.PDF'},
        {'file': 'doe-2021-widgets.md', 'title': 'Doe 2021 — Widgets', 'paper': 'Widgets, counted.pdf'},
        {'file': 'roe-1999-gears.md', 'title': 'Roe 1999 — Gears', 'paper': None},
    ]}

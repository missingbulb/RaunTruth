"""The modules a page of the app asks for before its scripts run (req/shell/site/preload): its module script and every
JavaScript module that imports, as `modulepreload` links its head adds, so the browser asks for them all at once instead of
an import level at a time. Read from the modules at each build; nothing keeps the list."""
import json
import os
import re

# a static import or re-export, at the start of a line: `import ... from "x"`, `export ... from "x"`, `import "x"`
STATIC = re.compile(r'''^[ \t]*(?:import|export)\b[^'"`;()]*?\bfrom\s*(['"])([^'"]+)\1|^[ \t]*import\s*(['"])([^'"]+)\3''', re.M)
SCRIPT = re.compile(r'<script type="module" src="([^"]+)"></script>')


def imports(path):
    """The specifiers path imports statically, in its order."""
    return [m.group(2) or m.group(4) for m in STATIC.finditer(open(path, encoding='utf-8').read())]


def graph(entry):
    """entry and every module it imports, statically and through those it imports, each once, entry first. A module not
    named relative to its importer is an error: the page imports only its own files."""
    seen, queue = [], [os.path.normpath(entry)]
    while queue:
        path = queue.pop(0)
        if path in seen:
            continue
        seen.append(path)
        if not path.endswith('.js'):
            continue
        for spec in imports(path):
            if not spec.startswith(('./', '../')):
                raise ValueError(f'{path} imports {spec}, which is no file of the site')
            queue.append(os.path.normpath(os.path.join(os.path.dirname(path), spec)))
    return seen


def preloaded(page):
    """The page at path page with, in its head before its stylesheets, a script that adds a modulepreload link for each JavaScript
    module its module script reaches, on a visit no service worker serves: there the worker answers from the device,
    and Chromium may refuse a preload it fetched for the module the page then asks for, fetching it twice and warning.
    A JSON module is left to its importer, as only some browsers preload one. A page with no module script is returned
    as it is."""
    html = open(page, encoding='utf-8').read()
    script = SCRIPT.search(html)
    if not script:
        return html
    here = os.path.dirname(page)
    hrefs = [os.path.relpath(m, here).replace(os.sep, '/') for m in graph(os.path.join(here, script.group(1))) if m.endswith('.js')]
    # before the stylesheets, which an inline script waits for
    sheet = html.find('<link rel="stylesheet"')
    at = sheet if 0 <= sheet < html.index('</head>') else html.index('</head>')
    adds = ('<script>\n  // the modules the page imports, each asked for at once (req/shell/site/preload)\n'
            f'  if (!navigator.serviceWorker?.controller) for (const href of {json.dumps(hrefs)}) document.head.append(Object.assign(document.createElement("link"), {{ rel: "modulepreload", href }}));\n'
            '</script>\n')
    return html[:at] + adds + html[at:]

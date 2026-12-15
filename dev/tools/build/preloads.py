"""The modules a page of the app asks for before its scripts run (req/shell/site/preload): its module script and every
JavaScript module that imports, as `modulepreload` links in its head, so the browser asks for them all at once instead of
an import level at a time. Read from the modules at each build; nothing keeps the list."""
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
    """The page at path page with a modulepreload link, at the end of its head, for each JavaScript module its module
    script reaches; a JSON module is left to its importer, as only some browsers preload one. A page with no module
    script is returned as it is."""
    html = open(page, encoding='utf-8').read()
    script = SCRIPT.search(html)
    if not script:
        return html
    here = os.path.dirname(page)
    hrefs = [os.path.relpath(m, here).replace(os.sep, '/') for m in graph(os.path.join(here, script.group(1))) if m.endswith('.js')]
    head = html.index('</head>')
    return html[:head] + ''.join(f'<link rel="modulepreload" href="{h}">\n' for h in hrefs) + html[head:]

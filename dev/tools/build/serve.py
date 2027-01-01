"""Serves the built site (dev/build/site/) on this computer the way Cloudflare does: /app/nor is app/nor.html, with the headers _headers names.

  python3 dev/tools/build/serve.py [port]        then open http://localhost:8000/
"""
import functools, http.server, os, re, sys

SITE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'build', 'site'))
HEADERS = open(os.path.join(SITE, '_headers')).read() if os.path.isfile(os.path.join(SITE, '_headers')) else ''


def headers_at(said, at):
    """The headers a _headers file's text adds to the address at: those of every rule it matches, a rule ending in * matching
    each address under it."""
    out = {}
    for rule, lines in re.findall(r'^(/\S*)\n((?:[ \t]+.*\n?)*)', said, re.M):
        if at == rule or (rule.endswith('*') and at.startswith(rule[:-1])):
            out.update(line.strip().split(': ', 1) for line in lines.splitlines())
    return out


class Site(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        for name, value in headers_at(HEADERS, self.path.split('?')[0]).items():
            self.send_header(name, value)
        super().end_headers()

    def translate_path(self, path):
        f = super().translate_path(path)
        return f + '.html' if not os.path.exists(f) and os.path.isfile(f + '.html') else f


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    http.server.ThreadingHTTPServer(('', port), functools.partial(Site, directory=SITE)).serve_forever()

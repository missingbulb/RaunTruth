"""The JavaScript libraries the site serves itself (req/shell/site/published-files): each at one version, its files taken
from npm's archive of it only where their SHA-256 is the one written here. The build puts them into web/vendor/<name>-<version>/,
an address of its own per version since the page's service worker keeps what is under vendor/ for weeks, and the tests' installer (web-tests/page_libraries.py) installs the same."""
import hashlib
import io
import os
import tarfile
import urllib.request

# each file by its path in the package, with the SHA-256 it must have; served under its own name
LIBRARIES = {
    'three': {
        'version': '0.185.0',
        'files': {
            'build/three.module.min.js': '86bcee248b64f44bcfc23c331ae74619061957d59cab040171dcb6fb5900beb6',
            'build/three.core.min.js': '0e9dd2793e01d0d9eb4f2ab00b4ffcdd4488275ebebee5c31fa8d347bc29f0bf',
            'LICENSE': '8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc',
        },
    },
}


def folder(name):
    return f'{name}-{LIBRARIES[name]["version"]}'


def archive(name):
    version = LIBRARIES[name]['version']
    return f'https://registry.npmjs.org/{name}/-/{name}-{version}.tgz'


def differing(name, read):
    """The library's files read(path) does not give as pinned: absent (None), or of another hash."""
    return [path for path, sha in LIBRARIES[name]['files'].items()
            if (data := read(path)) is None or hashlib.sha256(data).hexdigest() != sha]


def in_folder(folder):
    """Reads a library's files from its installed package at folder, None for one not there."""
    def read(path):
        try:
            with open(os.path.join(folder, path), 'rb') as f:
                return f.read()
        except OSError:
            return None
    return read


def in_archive(data):
    """Reads a library's files from npm's archive, given whole, None for one not in it. Nothing is unpacked to disk."""
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as tar:
        members = {m.name: tar.extractfile(m).read() for m in tar.getmembers() if m.isfile()}
    return lambda path: members.get('package/' + path)


def fetch(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return r.read()


def vendor(out, installed, fetch=fetch):
    """Every library's files under out/<its folder>/, from its package installed under the folder installed where that is the pinned
    one, else from npm; raises where npm's differ too, and then writes nothing of that library."""
    for name, library in LIBRARIES.items():
        read = in_folder(os.path.join(installed, name))
        if differing(name, read):
            read = in_archive(fetch(archive(name)))
            wrong = differing(name, read)
            if wrong:
                raise ValueError(f'{archive(name)} does not hold the pinned {", ".join(wrong)}')
        to_folder = os.path.join(out, folder(name))
        os.makedirs(to_folder, exist_ok=True)
        for path in library['files']:
            to = os.path.join(to_folder, os.path.basename(path))
            with open(to + '.tmp', 'wb') as f:
                f.write(read(path))
            os.replace(to + '.tmp', to)

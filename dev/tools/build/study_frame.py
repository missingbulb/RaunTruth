"""The boot script of the frame a study's code runs in, written with its hash into that frame's HTML in the page.

  python3 dev/tools/build/study_frame.py

The frame is static HTML (web/index.html, #study-frame), so its script's text stands in the page twice quoted. This puts
web/sandbox/inside/boot.js there, without its lines of comment; a test holds the page to it."""
import base64
import hashlib
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
PAGE, BOOT = 'web/index.html', 'web/sandbox/inside/boot.js'
FRAME = re.compile(r'(?<=<template id="study-frame">).*?(?=</template>)', re.S)
COMMENT = re.compile(r'^[ \t]*(?://.*|/\*\*.*\*/)\n', re.M)


def quoted(text):
    return text.replace('&', '&amp;').replace('"', '&quot;')


def filled(page, boot):
    """The page with the boot script in its frame, and in both policies the script's hash."""
    script = '\n' + COMMENT.sub('', boot)
    if re.search(r'</script|<!--', script, re.I):
        raise ValueError(f'{BOOT} holds what would end its own tag')
    digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()

    def fill(found):
        frame, hashes = re.subn(r"'sha256-[^']*'", f"'sha256-{digest}'", found[0])
        frame, scripts = re.subn(r'(?<=<script>).*?(?=</script>)', lambda _: quoted(quoted(script)), frame, flags=re.S)
        if (hashes, scripts) != (2, 1):
            raise ValueError(f'the frame holds {hashes} hashes and {scripts} scripts, where it takes two and one')
        return frame
    page, frames = FRAME.subn(fill, page)
    if frames != 1:
        raise ValueError(f'{PAGE} holds {frames} frames for a study')
    return page


def read(path):
    with open(os.path.join(ROOT, path)) as f:
        return f.read()


if __name__ == '__main__':
    text = filled(read(PAGE), read(BOOT))
    with open(os.path.join(ROOT, PAGE), 'w') as f:
        f.write(text)

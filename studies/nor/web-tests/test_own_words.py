"""This study's own words stay in its folder: the shell's page and build name none of them, so the shell stays every
study's.

How it works: it globs the shell's page and build files and searches their text for each of the study's own words.
"""
import glob
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', '..')
OWN_WORDS = re.compile(r'(?-i:\bNoRs?\b|\bNav\b)|Ranvier|Caspr|Nav1|DAPI|\bfinders?\b|\bcandidates?\b|paranode', re.I)  # word-ban waived: the words this study's own text must keep out of the shell


def test_the_shell_names_none_of_this_studys_words():
    shell = glob.glob(os.path.join(ROOT, 'web', '**', '*.*'), recursive=True) + glob.glob(os.path.join(ROOT, 'dev', 'tools', 'build', '*.py'))
    found, files = [], [f for f in sorted(shell) if f.endswith(('.js', '.html', '.css', '.py')) and '/vendor/' not in f and '/web/www/' not in f]
    assert len(files) >= 10, f'read only {len(files)} of the shell\'s files: the sweep is not looking at them all'
    for f in files:
        for n, line in enumerate(open(f, encoding='utf8'), 1):
            found += [f'{os.path.basename(f)}:{n} {w}' for w in OWN_WORDS.findall(line)]
    assert not found, 'the shell names this study\'s own words:\n' + '\n'.join(found)

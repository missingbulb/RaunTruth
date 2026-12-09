"""Whether each study's settings file on Drive holds every value its study.json may stop holding
(req/shell/study/settings): its name (`title`) and a `stage`, and, where the study.json holds one, its `description`, its
`article`, its `channels`, the ground truth's `truth.areas` and `truth.ring` and a label for each result measure
(`measures`, by the measure's `key`). Exit 0 only when every study with a root passes; the output names keys and
studies, never an id or an email address.

    python3 dev/tools/storage-migration/check_settings.py [STUDY ...]

A study's settings file is read by the id in RAUNTRUTH_STUDY_<STUDY>, as the lab reads it (req/lab/study-file).
"""
import argparse
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', '..', 'lab'))
import fetch

STAGES = ('setup', 'develop', 'analyze', 'review', 'public')


def text_of(v):
    return isinstance(v, str) and bool(v.strip())


def lacking(doc, manifest):
    """The keys of the settings file that hold no usable value where the study's study.json, `manifest`, holds one to
    lose; its name and its stage are asked for whatever the study.json holds."""
    truth = doc.get('truth') if isinstance(doc.get('truth'), dict) else {}
    held = doc.get('measures') if isinstance(doc.get('measures'), dict) else {}
    was = manifest.get('groundTruth') if isinstance(manifest.get('groundTruth'), dict) else {}
    measures = [m.get('key') for m in (manifest.get('results') or {}).get('measures') or [] if isinstance(m, dict) and m.get('title')]
    checks = [
        ('title', True, text_of(doc.get('title'))),
        ('description', manifest.get('description'), text_of(doc.get('description'))),
        ('article', manifest.get('article'), text_of(doc.get('article'))),
        ('channels', manifest.get('channels'), isinstance(doc.get('channels'), list) and bool(doc['channels'])),
        ('truth.areas', was.get('areas') is not None, isinstance(truth.get('areas'), int) and not isinstance(truth.get('areas'), bool) and truth['areas'] > 0),
        ('truth.ring', was.get('ring'), text_of(truth.get('ring'))),
        ('measures', measures, all(m and text_of(held.get(m)) for m in measures)),
        ('stage', True, text_of(doc.get('stage')) and doc['stage'].strip().lower() in STAGES),
    ]
    return [k for k, asked, ok in checks if asked and not ok]


def study_of(studies_dir, name):
    with open(os.path.join(studies_dir, name, 'study.json')) as f:
        return json.load(f)


def run(studies_dir, transport, env, only=None):
    """(the check as text, the exit code), for every study under studies_dir with a root (or the ones in only)."""
    out, code = [], 0
    with tempfile.TemporaryDirectory() as raw:
        for name in sorted(os.listdir(studies_dir)):
            if not os.path.isfile(os.path.join(studies_dir, name, 'study.json')) or (only and name not in only):
                continue
            manifest = study_of(studies_dir, name)
            var = fetch.env_name(name)
            if not manifest.get('root'):
                out.append(f'{name}: no root, so no settings file to check')
                continue
            if not env.get(var):
                out.append(f'{name}: {var} is not set, so its settings file could not be checked')
                code = 1
                continue
            try:
                sf = fetch.StudyFile(transport, env[var], os.path.join(raw, name))
            except SystemExit as e:
                out.append(f'{name}: its settings file could not be read: {e.code}')
                code = 1
                continue
            except Exception as e:
                out.append(f'{name}: its settings file could not be read ({type(e).__name__})')
                code = 1
                continue
            missing = lacking(sf.doc, manifest)
            out.append(f'{name}: lacks {", ".join(missing)}' if missing else f'{name}: ok, holds every value')
            code = code or int(bool(missing))
    return '\n'.join(out), code


def main(argv=None, transport=None, env=None, studies_dir=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('study', nargs='*')
    a = ap.parse_args(argv)
    text, code = run(studies_dir or fetch.STUDIES, transport or fetch.GoogleDrive(), os.environ if env is None else env, set(a.study))
    print(text)
    return code


if __name__ == '__main__':
    sys.exit(main())

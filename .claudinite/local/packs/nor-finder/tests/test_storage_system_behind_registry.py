"""The storage-system-behind-registry check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def test_a_system_imported_past_the_registry_is_found(tmp_path):
    assert found(tmp_path, {
        'web/storage/systems.js': 'import { SYSTEMS } from "./systems/list.js";\nimport { acme } from "./systems/acme.js";\n',
        'web/storage/systems/list.js': 'import { acme } from "./acme.js";\n',
        'web/study/shell.js': 'import { systems } from "../storage/systems.js";\n/** @import { AcmeFile } from "../storage/systems/acme.js" */\n',
        'studies/x/web/x.js': 'const all = await import("../../../web/storage/systems/list.js");\n',
    }, 'storage-system-behind-registry') == ['studies/x/web/x.js:1', 'web/storage/systems.js:2', 'web/study/shell.js:2']

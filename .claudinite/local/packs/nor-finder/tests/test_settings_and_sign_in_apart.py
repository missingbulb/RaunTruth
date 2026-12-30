"""The settings-reach-no-store and sign-in-names-no-store checks, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def test_a_store_imported_by_the_settings_or_the_sign_in_is_found(tmp_path):
    assert found(tmp_path, {
        'web/shell/google_settings.js': ('import { store } from "../storage/storage.js";\n'
                                         'import { FILES } from "../storage/drive_api.js";\n'
                                         'const later = await import("../storage/systems/acme.js");\n'),
        'web/shell/account.js': ('import { fetchOnline } from "../storage/fetch_online.js";\n'
                                 'import { remote } from "../storage/acme.js";\n'
                                 '/** @import { StoreAccess } from "../storage/acme_access.js" */\n'),
        'web/shell/other.js': 'import { store } from "../storage/storage.js";\n',
    }, 'settings-reach-no-store') == ['web/shell/account.js:2', 'web/shell/google_settings.js:1', 'web/shell/google_settings.js:3']


def test_the_sign_in_naming_drive_is_found_but_not_a_requirement_or_another_file(tmp_path):
    assert found(tmp_path, {
        'web/shell/account.js': ('const SCOPE = "https://www.googleapis.com/auth/calendar";\n'
                                 'const kept = "Kept in Google Drive";\n'
                                 '// renewed in the click (req/shell/drive/renewal)\n'
                                 'const driveToken = 1;\n'),
        'web/shell/google_settings.js': 'const kept = "Kept in Google Drive";\n',
    }, 'sign-in-names-no-store') == ['web/shell/account.js:2', 'web/shell/account.js:4']

## 2026-12-30 · born · the Google sign-in apart from Google Drive
- **Source:** the owner, preparing the page for Dropbox: Google Drive separate from Google
  authentication.
- **Reason:** google-drive-in-one-file leaves web/shell/account.js out whole, where Drive's
  permissions, picker and settings file had gathered.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a declared line check on that one file.

## 2026-12-30 · reworded · the fix names Drive's access file in its new folder
- **Reason:** the file moved.

## 2026-12-31 · scope-changed · every company's sign-in is held to it
- **Reason:** a person signs in with Google or Dropbox now, each company in a file of its own.
- **Actor:** @missingbulb (owner) approved Dropbox as its own sign-in.
- **Mechanism:** the same line check, over web/shell/identity/ too.

## 2026-12-31 · scope-changed · "onedrive" is a store's kind, as "dropbox" is
- **Reason:** the list of sign-ins says which store each company brings, by its kind alone.
- **Actor:** @missingbulb (owner) asked for Microsoft's sign-in; the session narrowed the pattern.
- **Mechanism:** the same line check.

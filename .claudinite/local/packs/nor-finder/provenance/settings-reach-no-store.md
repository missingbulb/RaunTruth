## 2026-12-30 · born · the user's settings never go to a study's store
- **Source:** the owner: settings must not be saved to Dropbox by accident when a study is on
  Dropbox.
- **Reason:** settings use the same Drive API as a study's files, so only the code's reach keeps
  them apart.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a declared line check on the imports of the settings' and the sign-in's files.
- **Rejected:** keeping them inside the Drive module, which ties the sign-in to a store (the owner
  chose a file of their own).

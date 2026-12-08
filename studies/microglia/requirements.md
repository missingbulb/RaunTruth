# The Microglia Finder page's requirements

What a person using the Microglia Finder page sees and can do beyond the shell, which
[the shell's requirements](../../dev/requirements/requirements.md) state with the conventions this spec
follows too: tags, their order, **Tentative** and **Undecided**.

## `req/microglia` The Microglia Finder page: microglia in Iba1 sections, one focal plane

Set by the owner on 2026-12-08: a 2D study of the hippocampal sections in the study's Drive root (`Data/`,
Olympus cellSens `.vsi` + `.ets`, DAPI / Iba1 / CD68, one widefield plane each). A cell is its soma: the model
(`model.schema.json`) lists each cell's soma centre and, where measured, its radius. Processes, branching and
volume wait for z-stacks (`docs/STATE.md`).

- `req/microglia/files` The page opens the study's `.vsi` images, from Google Drive and from this computer.
  <details>

  Set by the owner on 2026-12-08. `files` in the study's `study.json`; the shell reads the `.vsi` and its `.ets`
  (`req/shell/drive/kept-images`). Iba1 and CD68 show at first, DAPI hidden. Test:
  `web-tests/test_study_contract.py`.
  </details>

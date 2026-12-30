# The Bookshelf Reader page's requirements

What a person using the Bookshelf Reader page sees and can do beyond the shell, which
[the shell's requirements](../../dev/requirements/requirements.md) state with the conventions this spec
follows too: tags, their order, **Tentative** and **Undecided**.

## `req/shelves` The Bookshelf Reader page: the books on a photo of shelves, boxed and read

Set by the owner on 2026-11-04: a study of image processing, not biology, an outlier on the site. It
takes a photo of bookshelves, boxes every book on it and reads the text on each, and writes what it
read for a title matcher; matching the titles is not part of it.

- `req/shelves/books/damaged` Find books analyses no pixel of a damaged area; a box may still reach into one.
  <details>

  Set by the owner on 2026-11-19. Before a version finds or reads anything, the pixels of the study owner's damaged
  areas (`req/shell/data/damaged`) are filled from the pixels around them, so neither the finders, the text finder
  nor the readers see what was there. A box may still be drawn over a damaged area, as one may run off the photo's
  edge. The scorer leaves out the ground truth's books and the answer's books whose box centre lies in a damaged
  area. Test: `unsupported-studies/shelves/algorithm-tests/test_shelves_damaged.py`.
  </details>

- `req/shelves/books/find` Find books boxes every book on the photo and reads its title, in one go: four corners, spine or cover, standing or lying.
  <details>

  Find books runs the study's finder over the photo and draws each book it finds as four corners
  joined; until it has run, its box says nothing of books not found (set by the owner on 2026-11-10), two strokes (dark under light) that show over any colour a book carries, a cover's dashed.
  A book is a spine (its narrow face, standing upright or lying flat in a pile) or a cover (facing
  the camera); one shelf can hold all three. Its corners go clockwise from the one nearest the
  photo's top left. Set by the owner on 2026-11-04, a book leaning on its neighbours is boxed
  leaning with it: its box's long sides follow the spine's own edges, at the angle they run.
  Set by the owner on 2026-11-07, each box is that book's spine by itself, whatever the shelf, the camera angle or
  the books beside it: its top and foot are the book's own, at the angle they run, not a line the shelf's books
  share, with the books packed against each other and the photo taken from the front or from a side. A box is kept only once it checks out as a readable spine: its long sides lie on edges along the book's
  length, its ends on edges across it, it is convex and spine-shaped, and its inside carries a book's texture rather
  than a wall's, a board's or a gap's; a book that fails is left for the ground truth to draw in, never boxed
  wrong. Set by the owner on 2026-11-07, two books of one series standing together, one colour and parted by no
  visible edge, are two boxes: their spines repeat one design, the same marks at the same heights, and a box that
  holds a mark and its repeat further across is two books. Set by the owner on 2026-11-07, books lying cover-up (on a
  ledge, a bench, a table) are boxed as covers, view `cover`, their four corners on the cover's own edges as the camera
  sees them, at a slant or not; a cover is kept only once its four sides lie on edges with the cover on one side and
  something else on the other, so the long lines of a bench's planks or a ledge's rim box nothing.
  Set by the owner on 2026-11-10, the text lines on the photo place the books: Find books first runs PaddleOCR's text
  finder over the photo (finding where text is, reading none of it), and an edge between books never runs through a
  line of text, a strip holding two titles side by side holds two books, and a box a text line runs along is a book's
  face, however plain. The text finder's files are fetched at pinned versions from jsDelivr on Find books' first run,
  and kept offline with the study's Python; when they cannot be reached, Find books finds without them and says so.
  The same day the owner dropped the rule that one camera's perspective must turn every book's ends alike: on the
  photos it removed real books. Set by the owner on 2026-11-10, no box lies over another: of two boxes overlapping,
  one is certainly wrong, and two stacked one over the other that overlap each other alone, by a large share, are one
  book's two halves, boxed as one. A line across the shelf that the edges between books run on across is lettering
  or a light's edge over the books, not a shelf's board, and cuts no book. Set by the owner on 2026-11-10, while
  the study is in Develop Find books favours finding every book over boxing nothing wrong: a wrong box costs the
  tagger one click to drop, a missed book a box drawn by hand. Versions are compared by F2, recall weighted twice
  precision (Claude's default for the weighting and the stage; not yet confirmed by the owner). Set by the owner on
  2026-11-18 (#1011), the algorithm is both the boxing and the reading of the titles: Find books is one run of the
  study's algorithm (`algorithm/`, its one entry point the page and the lab both run), which boxes the books and
  reads each one's title (`req/shelves/read/readers`), and its answer holds both; the page answers the engines the run
  asks for with its own (`web/services/reading.js`), and the lab with the same models run natively (`lab/services.py`). Set by the owner on
  2026-11-10, Find books finds the same books in a photo the camera took turned, in one taken with one side of the
  shelf nearer than the other, and in one where shade cuts across the books. Test: `unsupported-studies/shelves/algorithm-tests/test_books.py`,
  `unsupported-studies/shelves/web-tests/test_shelves_page.py`.
  </details>

- `req/shelves/books/open` Load takes any single 2D photo: JPEG, PNG, WebP, BMP, a one-page TIFF or HEIC.
  <details>

  The photo is shown in its own colours, turned as the camera said it was held (its EXIF
  orientation); a grey or 16-bit image is shown grey. Set by the owner on 2026-11-10, a phone's HEIC photo is
  listed and opened too: the shell decodes it for the view (`req/shell/image/open`), and the study's Python reads
  the file itself, through Pillow's HEIF plugin, never what the view decoded (`req/shell/python/file-bytes`). Test:
  `unsupported-studies/shelves/algorithm-tests/test_books.py`, `web-tests/test_image_open.py`.

  Set by the owner on 2026-11-10 (`req/shell/channels/rows`, `req/shell/image/toolbar`): its photos are the camera's
  colours, nothing to unmix, so it shows no channel rows, and they have no scale, so it hides the ruler; its
  `study.json`'s `view.hide` names both. Test: `unsupported-studies/shelves/web-tests/test_shelves_page.py`.
  </details>

- `req/shelves/books/text` Each book's text is drawn over it on the photo, on an opaque backing, as part of the
  model: in view and edit mode, and key W hides it.
  <details>

  Set by the owner on 2026-11-29 ([the analysis-modes design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes), §3): the model view layer draws each
  book's read fields over its spine or cover, the title first, in bold, then the author, publisher, volume and library
  mark, each a line, as many of them as stay legible in the book's box (a line at least a fortieth of the book's length
  high). The text runs along the book the way it was read: a tall spine read at a quarter turn has its text along the
  spine, a cover read upright across it, and none is drawn upside down. It sits on a backing that hides the photo under
  it, its light ink on a dark colour chosen once per photo against the photo's own colours (`req/shell/image/layers`; the
  research-project pack's annotation-colour rule): of three dark hues, the first whose hue fewer than one in twenty of
  the photo's lit pixels carry, within the cosine of 0.9 Edit History's ring is kept apart by. A line wider in its font
  than its backing is pressed to fit it. The text is model, so it shows wherever the outlines do and key W hides both
  (`req/shell/image/markings-key`; key 2 until 2026-12-30); it takes no pointer, so a click on it is the book's. Test:
  `unsupported-studies/shelves/web-tests/test_book_text.py`, `unsupported-studies/shelves/web-tests/test_shelves_page.py`; key W,
  `web-tests/test_image_layers_page.py`.
  </details>

- `req/shelves/books/text-toggle` The Model menu's Book text, on as the study opens, turns the books' text over the photo off and on; off, each book shows as its outline alone.
  <details>

  Set by the owner on 2026-12-19: "In shelves we need to let the user choose if they want the text overlayed on the
  image (or just the spine boundaries)." The shelves study declares one Model control (`req/shell/image/toolbar`), a
  toggle named Book text, in view and edit mode alike; it hides the text drawn by `req/shelves/books/text` and nothing
  else, the outlines staying. Test: `unsupported-studies/shelves/web-tests/test_shelves_page.py`.
  </details>

- `req/shelves/books/versions` Find books runs the study's default finder, text-guided (R9); precise (R8) and edge-only (R5) stay in its list for a batch run and the lab.
  <details>

  Changed by the owner on 2026-11-25 (`req/shell/analysis/start`): the page offers no choice of finder. Find books runs the
  one the study's list marks default, and how it works and scores is in the Analysis box's fold; the other finders are
  run where the list's default names them, and by a batch on Study Setup. What follows is how they were offered before.

  Set by the owner on 2026-11-13: the finder's versions are offered side by side, as any study's may be, in
  the shell's list (`req/shell/processing/algorithms`), today's first under a name of its own and beside it an
  earlier one that behaves differently enough to be worth choosing. Text-guided is R9, the finder as it stands
  (`algorithm/books.py`), recall first. Set by the owner on 2026-11-15, once R9 had replaced it, precise is R8 as it was
  (`algorithm/r8_precise.py`), precision first. Edge-only is R5 as it was (`algorithm/r5_edges.py`), which finds the
  books from the photo's edges alone, so its run asks for no text finder over the photo. Each reads the titles of the
  books it boxed with the same reader. The list is the study's data (`web/algorithms.json`, its order the page's), and
  so are their numbers: each one's precision and recall over every ground truth, measured once per version by the
  lab (`python3 lab/run.py shelves --write`, into `web/algorithm_metrics.json`), and how far they can be trusted.
  Set by the owner on 2026-11-18, the score of record is the lab's native run (Tesseract 5.3, ONNX Runtime), not the
  page's (tesseract.js), whose readings differ slightly; and the score holds both results: each book is half its box
  and half its title, a spare box costs only the share of it that adds no new cover of a book, and text read on a
  book the ground truth gives no title costs nothing (`scorer.py`, its outline the (?) beside the list).
  Every version is measured again under it; no number from the earlier box-only score is carried. Set by the owner
  on 2026-11-19 (#899), the title half is a field half: each field's text is compared with the same field's in the
  truth, by letter pairs and weighted by its letters, and text read in another field than the truth's keeps 0.9 of
  its credit (`SLIP`), so a publisher read as the title costs little. A publisher, volume or library mark the truth
  lacks costs nothing; Title and Author, which the task always shows, say the spine has none when left empty. A
  ground-truth file from before the fields reads its text as the title, its one box having held the whole spine, so
  text read in any field counts against it. Every version is measured again under
  this score. Test:
  `web-tests/test_every_study_algorithm.py`, `unsupported-studies/shelves/algorithm-tests/test_score.py`,
  `unsupported-studies/shelves/web-tests/test_shelves_page.py`.
  </details>

- `req/shelves/matcher/export` Download for the matcher writes each book's text, view, corners and how sure the reading is.
  <details>

  Outside ground truth the Summary box lists each book's text in the order found, shelf by shelf
  from the top; Download for the matcher saves `<image>_books.json`: the image, its size, and per
  book an id, its view, its text (empty when nothing was read; every field joined), its fields
  (`req/shelves/read/fields`), the reader's confidence (0 to 1,
  null when it was not read) and the reader's name, and its corners: every book of the photo, since the study takes no
  summary mask (`req/shelves/summary`). Test:
  `unsupported-studies/shelves/web-tests/test_shelves_page.py`.
  </details>

- `req/shelves/read/fields` The algorithm reads a spine into fields: title, author and publisher, and a volume and a library mark where it carries them.
  <details>

  Set by the owner on 2026-11-19 (#899): a spine carries several blocks of text in different fonts, sizes and
  colours, sometimes parted by separators and sometimes turned 90° to the rest. The algorithm returns each book's
  text as fields rather than as one string: at most one block each for `title`, `author` and `publisher`, and the
  optional `volume` (as printed: "C", "IV", "ג", "Vol 1", "4") and `library` (a call-number sticker, at the spine's
  head or foot, in Dewey or the Hebrew libraries' notation). A field it does not find is absent, never empty. The
  reader parts the lines it read into blocks at a separator (`/`, `|`, a dot `•`, `·` or a lone `o`), at a wide gap
  along the spine, and where the letters' height changes sharply; two lines side by side across the spine are one
  block. It labels each block: a library mark by its pattern (three digits with a decimal, a short author code or
  both) at the spine's head or foot; a volume by `Vol`, `כרך`, `חלק` with one, or a bare roman numeral, number or
  letter where a separator sets it apart or it stands alone at the head or foot; a publisher by name or as a block
  of letters at the spine's foot; of the rest, the block before a slash, or one bearing an initial, is the author,
  and the larger words the title over a smaller name; with no such cue the text stays in the title. Since
  a library's shelf stickers every book, once one spine on the photo carries a clear mark, a looser one at the
  head or foot of the others is taken too. Each block keeps where it was read on the straightened book (its
  `regions`), which the ground-truth task outlines. The answer keeps `title` as every field's text joined, for
  the matcher. The routes and what they cost: `docs/fields/EXTRACTION.md`. Set by the owner on 2026-11-20 (#1059):
  the text the tagger's readers read (Read titles, a book read again while tagged) is read into fields in the page,
  on its text alone, exactly as the algorithm reads a block whose place is unknown, asking Python for nothing. Test:
  `unsupported-studies/shelves/algorithm-tests/test_reading.py`, `unsupported-studies/shelves/web-tests/test_fields_page.py`,
  `unsupported-studies/shelves/web-tests/test_shelves_page.py`.
  </details>

- `req/shelves/read/readers` The algorithm reads each book's title in the same run; a book is read again while tagged with the algorithm's own reader, in Hebrew and English.
  <details>

  Changed by the owner on 2026-11-29 (`req/shell/processing/runner`: "There are no parameter settings or choices in the
  UI"): the shell's one Run algorithm button finds the books and reads their titles; the reader choice and Read titles
  are gone, and a book read again while it is tagged (added, or flipped) is read with the algorithm's reader, lines. A
  reading the book already carries records no GT action. What follows of a choice of reader and of Read titles is kept
  for the record.

  Set by the owner on 2026-11-04, three readers are offered, kept side by side until the ground
  truth chooses: Tesseract on the whole book (Hebrew and English), PaddleOCR's text finder marking
  each line of text and Tesseract reading each line, and PP-OCR finding and reading the lines itself
  (English only: it has no Hebrew, and on Hebrew it reads Latin letters with high confidence). Each
  book is straightened to an upright rectangle first and read at each turn its shape allows, the
  most confident kept. The page loads pinned builds of the engines from jsDelivr (the text finder already on Find books) and the two
  languages from the site. The reader last chosen is kept in the browser. Set by the owner on 2026-11-18 (#1011), the
  reading of the titles is part of the algorithm: Find books reads every book it boxed in the same run, with the
  algorithm's reader (lines: PaddleOCR's text finder, then Tesseract on each line; `algorithm/reading.py`), whatever
  reader is chosen. The reader choice, Read titles and the re-reading of a book while it is tagged are the page's own
  tools for making ground truth (`web/services/reading.js`), like the boxes' handles: not the algorithm, and free to use other
  engines. Set by the owner on 2026-11-10, a dictionary sets each reading's Hebrew words right: a word of three
  letters or more that is not in it, nor is once a prefix letter or two (ו, ה, ב, כ, ל, מ, ש) is taken off, becomes the most
  frequent word in it that differs by one letter for a letter print makes look alike (ב כ נ, ד ר ך, ה ח ת, ו ז ן י,
  ס ם ט, ג נ, ע צ), or by a ו or a י added or dropped (full and defective spelling), and stays as read when none is.
  A final letter (ך ם ן ף ץ) ends a word, so one read inside a run of letters ends a word there, and a run no listed
  word fits is parted into the likeliest listed words, of three letters or more each. The words are FrequencyWords'
  subtitle list, fetched from jsDelivr at a pinned commit on Find books' first run and kept offline with the study's
  Python, then, the owner's choice of 2026-11-10, the names of Hebrew Wikipedia's article titles (authors, book
  titles, publishers), the site's own file, made by the lab from one dated dump. Test: `unsupported-studies/shelves/algorithm-tests/test_reading.py`, `unsupported-studies/shelves/algorithm-tests/test_spelling.py`,
  `unsupported-studies/shelves/web-tests/test_shelves_page.py`.
  </details>

- `req/shelves/summary` Summary counts the books, spines and covers, and lists each one's text, over the whole photo.
  <details>

  Changed by the owner on 2026-11-29: the study takes no area of interest (its `summary.mask` is false), so Summary
  counts every book of the photo and Define Area of Interest is not offered. What follows of a mask is history.

  Set by the owner on 2026-11-16. Outside ground truth, once books are found, the Summary box says how many books it
  counts, how many of them spines and how many covers, above the list of their texts. A book counts when any part of
  its box lies inside the shell's summary mask (`req/shell/summary/mask`), every book with no mask. The shell's
  Download Summary saves the three counts and a row per book, its number, view and text
  (`req/shell/summary/download`). Test: `unsupported-studies/shelves/web-tests/test_shelves_page.py`.

  Decided by the owner on 2026-11-23 (`req/setup/results`): the results measure it declares, books, counts what each
  extraction's document holds and is not the study's final number.
  </details>

- `req/shelves/summary/sure` A row's hover help says how sure the reading is only while annotating, of a book not yet approved.
  <details>

  Set by the owner with the model hints ([the model-hints design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)). The reader's confidence in a
  book, 0 to 1, is not part of the model: a run gives it beside the model, as the book's hint (`probability`), and a
  file holds none. A row's hover help says the book's view, and while annotating, for a book not yet approved, how sure
  its reading is (`spine, 90% sure`); a viewer, or an approved book, sees the view alone. Tests:
  `unsupported-studies/shelves/web-tests/test_shelves_page.py`, `unsupported-studies/shelves/web-tests/test_gt_actions.py`.
  </details>

- `req/shelves/truth/corner-preview` While a book's corner is dragged its outline and its card's picture follow; its text is read again on drop.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313), with the shell's drag preview
  (`req/shell/study/drag-preview`): the book shows as the drop would leave it, its outline, its handles and its
  picture in the task following the pointer, while the Summary and the task's count wait for the drop, which is one
  GT action and the reading after it another. The picture is the dragged book's own, so it follows rather than
  settling on drop. A reading of another book that lands while a corner is dragged waits for the drop, or for the drag
  let go, so the drag goes on as it was. Test: `unsupported-studies/shelves/web-tests/test_shelves_page.py`,
  `web-tests/test_every_study_render_cost_page.py` (its `drag` scenario).
  </details>

- `req/shelves/truth/fields` A book's text is set field by field: Title and Author always, Publisher, Volume and Library mark when used.
  <details>

  Set by the owner on 2026-11-19 (#899), replacing the single title box of `req/shelves/truth/task` where the two
  differ. The task shows a text box per field, each filled with what the reader read for it: Title and Author
  always, and Publisher, Volume and Library mark only once the reader read one or the tagger opens it from a
  small `+ Publisher`, `+ Volume` or `+ Library mark` link, so a book without them costs nothing. Once any book on
  the photo has a library mark, the Library mark box is open on every book. Each field has its own colour and
  letter (T, A, P, V, L), on its box and on the outline of where the reader read it on the book's picture, never
  the colour alone; the tagger never draws or corrects those outlines. A ⇅ between two boxes swaps them, and Alt+↓ /
  Alt+↑ (`req/shelves/truth/keys`) do the same or move only the selected text. Leaving a box commits its text as
  one action, Right carries the boxes not yet committed, and approves every field as it stands. The file keeps,
  per book, `fields` (only the fields that hold text), `text` (every field joined, as before) and `regions` (the
  reader's outlines, as shares of the straightened book as its text reads), and for a found book what the reader
  proposed for each field. A file from before the fields reads its text as the title. The reasoning behind the
  panel: `docs/fields/GT-UI.md`. Test: `unsupported-studies/shelves/web-tests/test_gt_actions.mjs`,
  `unsupported-studies/shelves/web-tests/test_shelves_page.py`.
  </details>

- `req/shelves/truth/final` A model is Final once every book it holds is right and none was missed.
  <details>

  Set by the owner on 2026-11-29 ([the analysis-modes
  design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes)
  §4), the study's rule for `req/shell/ground-truth/final`: every book right (a wrong one is taken
  out), and None missed; a photo that holds no book is final too once None missed is said (the owner,
  2026-12-22). Test: `unsupported-studies/shelves/web-tests/test_gt_actions.py`.
  </details>

- `req/shelves/truth/keys` While a book is open in the task, the keyboard gives its verdicts: Enter Right, Alt+← Back, Alt+→ Next, Ctrl+↑ Flip, Ctrl+Backspace Not a book.
  <details>

  Set by the owner on 2026-11-15, as for other studies' tasks, but with keys the title's text box
  leaves free, since letters there are typing: Enter, in the title or anywhere in the task, is Right with the title
  typed, the same as the button, and moves on. A title still exactly as the reader read it is never approved by one
  key: the first Enter says "Left as read: Enter again if it is exactly right" under it, and a second Enter approves.
  Alt+← is Back, Alt+→ Next, Ctrl+↑ Flip and Ctrl+Backspace Not a book. The keys are read by where they sit on the
  keyboard, so they work in any layout (Hebrew too); they act only while tagging with a book open, a key held down
  acts once, a key does nothing while its button is hidden or off, and an Enter that ends a word being composed (an
  IME) approves nothing. Each button shows its key in small type. Changed by the owner on 2026-11-16: the keys are the
  shell's (`req/shell/image/keys`), declared in the study's `study.json` and listed in the keys legend at the image's
  bottom left while a book is open, the study listening to no key itself. Set by the owner on 2026-11-19 (#899),
  with the book's fields (`req/shelves/truth/fields`): Alt+↓ and Alt+↑ in a field swap it with the field below or
  above, or move only the text selected in it there; Tab moves between the fields; and the second Enter is asked
  while the title and the author are both exactly as read. Test: `unsupported-studies/shelves/web-tests/test_shelves_page.py`; each
  key doing what its button does, `web-tests/test_every_study_page.py`; a key held or off, and its hint on the button,
  `web-tests/test_keys_page.py`.
  </details>

- `req/shelves/truth/menu` In edit mode, right-clicking a book offers its edits, each the GT action its task's control makes: Edit text, Approve this book, Swap title and author, Flip upside down, Delete this book.
  <details>

  Set by the owner on 2026-11-29 (`req/shell/image/edits`): the task guides the tagger through the books, and every
  edit it makes can be made from the photo too. Beside Add a book here, a book right-clicked in edit mode offers Edit
  text; Approve this book while it is not yet right (Right; the book open in the task then moves on as Right does, and
  another leaves the task where it is); Swap title and author while it has either (the task's ⇅ between them); Flip
  upside down; and Delete this book (Not a book, which is the same delete). Edit text opens the book's text in place
  over it on the photo, a box per field it holds, the title always, its first focused: Enter or leaving it commits what
  changed as one set-fields, the action the task's fields commit, and Escape closes it recording nothing; the view
  moving under it commits it. **Tentative**: a double-click on a book in edit mode opens its text the same way, so that
  the text drawn over it (`req/shelves/books/text`) reads as editable where it stands. In view mode the menu offers none
  of them, and a double-click opens nothing. Each is one GT action, one row of Edit History. Test:
  `unsupported-studies/shelves/web-tests/test_shelves_page.py`.
  </details>

- `req/shelves/truth/task` One ground-truth task: each book in turn, in the order they stand, has its corners, turn and title set right, and the missed books are added.
  <details>

  Set by the owner on 2026-11-04: boxing and reading are made into ground truth together, as a
  study may make finding and measuring one task. Someone annotating finds and reads the books, then works down
  the Analysis Tasks box: Books ("12/40 Books"), one book at a time, its straightened picture across
  the box, Flip and Turn 90° beside Hebrew, English and Both, its title in a text box filled with what the
  reader read, and Right or Not a book under it, with Back and Skip on its row; its corners drag on the photo,
  and the picture and the reading follow them. Then Missed books: a book is added from the photo's right-click
  menu, or drawn with Draw a book, four clicks on the photo, its corners, and is read and reviewed as the others;
  None missed ends the task. Save is last, and writes `<image>_books_gt.json`, each book with where
  it came from (found or missed), its verdict, its corners, its turn and text, and for a found one what the
  finder and the reader proposed. Summary is not shown while ground truth is made.

  Set by the owner on 2026-11-10:
  - The photo is never covered while a book is straightened and read again: the picture is drawn by the page
    from the photo it shows, and follows a corner while it is dragged; the reading runs behind it, and a later
    reading of the same book replaces one still under way. Set by the owner on 2026-11-20 (#1059): the book is
    straightened for its reading in the page, from the photo's pixels as the shell decoded them, the same
    straightening as the finder's (`books.straighten`, within a level per channel), asking Python for nothing
    (`req/shell/python/file-bytes`). Test: `unsupported-studies/shelves/web-tests/test_shelves_page.py`,
    `unsupported-studies/shelves/web-tests/test_straighten.py`.
  - A corner may be dragged past the photo's edge, for a book the camera cut off, so that every book keeps four
    corners; the picture is black where the box leaves the photo.
  - The picture is shown upright at the turn the reader read it at, and Flip (half a turn) and Turn 90° set it
    right; the book is then read again at that turn alone. Hebrew, English and Both say which language the title
    is in, Both at first, and read it again in that language alone (PP-OCR reads English whatever is chosen). The
    file keeps no turn and no language: the order of the book's corners says the turn, the first being the one at the
    text's top left (the owner, 2026-12-08).
  - The task asks no spine or cover: the box's shape and the finder's search already tell them apart, and
    nothing reads the label; the matcher's file keeps the finder's own (`req/shelves/matcher/export`).
  - Right-clicking the photo opens the shell's menu (`req/shell/image/menu`): off every book, Add a book here, which boxes an upright book centred
    at the click, as wide and as tall as the median book kept so far, its corners then dragged into place; on a
    book, Flip upside down and Delete this book, which takes an added book away and marks a found one not a
    book (Back undoes it).
  - Each book's outline keeps its width on the screen at any zoom, thick enough to see on any photo.

  Set by the owner on 2026-11-10, replacing what is above where the two differ:
  - One task, Books ("3/12 Books"): every book on the photo, found or added, decided alike. The task carries no
    instructions of its own. A book the finder missed, added from the right-click menu or drawn, is one more book
    to review, open at once; once every book is decided the task asks for the missed ones (Draw a book, None
    missed), and Submit opens only after None missed.
  - The books are walked in the order they stand on the photo, shelf by shelf from the top, each shelf left to
    right, never in the finder's order. Back and Next (no longer Skip) go to the book beside the open one along that
    order, whatever its verdict; a verdict, changed or new, moves on to the next book still open.
  - A book clicked on the photo opens in the task whatever its verdict, its verdict shown and changeable; a box
    marked Not a book stays faint on the photo while tagging, so it can be picked. Add a book here is offered on a
    book too, since a box drawn over two books hides one of them.
    Set by the owner on 2026-11-10, a book clicked on the photo leaves the view where it is, its zoom and place
    kept, while any part of the book is in view; only one out of view is framed, filling 0.7 of the view
    (`req/shell/image/frame`).
  - A book not yet approved opens with its title's text box focused and all its text selected, to retype.
  - Flip alone turns the picture: no Turn 90°, and no language choice, the title's language being plain from what is
    typed; a book read again is read in Hebrew and English.
  - Removed by the owner on 2026-11-29 (`req/shell/ground-truth/tagging`): approved books are no longer cut out of the
    photo while tagging; each book's text on its backing (`req/shelves/books/text`) keeps it legible enough.
  - The model's file since 2026-12-08 (`shelves/2`, the owner's calls in
    [the model-format design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-format)): the books in the model's own order, the finder's and then each
    added one where it was added, none moved when another goes; each its `id`, its four
    `corners` to a tenth of a pixel, clockwise from the one at the top left of its text as it reads, and its text: `fields` where the text is set field by field, `text`
    where it is the spine's text whole, never both. The photo's size is the file's `image.size`. Nothing of the
    tagger's work is in it: Right is the shell's `approve` of the book's id, the typed fields going with it, and None
    missed the shell's `checked` of the whole photo for `missed`; the reader's name is the run's. The file has
    no `turn`: Flip lists the corners from the opposite one, a region is a share of the book as it reads, and the
    finder's and the reader's output say a book the same way. A file of before
    (`shelves-model/1`, and those before the schema), which says a `turn` beside corners listed from the photo's top
    left, is refused since 2026-12-13, by the owner, every stored file being of now.
  - Each book has an id, a whole number kept in the model and in the file and never shown, never given to another
    book and never changed: one more than the largest the model has had, so the finder's books are 1, 2, … and
    a book the tagger adds comes after them; where one was added on the photo alone before the finder answered, the
    finder's books are numbered after it. A file or a log of before named them `b3` and `u2`; neither is read since
    2026-12-13. The tagger's work is the shell's GT actions
    (`req/shell/ground-truth/history`): a corner's drop (one action, none while it is dragged or when Escape cancels
    it), Flip, a title committed (another book opened or the field left: one action, not one a key), Right, Not a
    book or Delete this book, a book added, None missed, and each answer of the reader landing on a book, which
    carries the answer and is never read again when the history is replayed. Right on a title typed and not yet
    committed, by Enter or by its button, is one action, the approval carrying the title: Undo takes the verdict and
    the title back together. A book may be added before Find books has run: the log then starts from the photo
    alone, with no book, and the books added are carried over when Find books runs. Save Draft keeps them and
    Load draft brings them back (`req/shell/ground-truth/save-draft`, `req/shell/ground-truth/draft-offer`); a draft
    kept before Edit History is deleted (`req/shell/ground-truth/old-stores`).
    The file keeps `next`, the ids the finder's books and
    the added ones are given next, so an id given up is not given again after the file is read.
    Test: `unsupported-studies/shelves/web-tests/test_gt_actions.mjs`.
  - The file lists every book with its id and its verdict (right, or none while it is not decided), in the walk's
    order; the readers and the lab take the books marked right.

  Changed by the owner on 2026-11-10, replacing what is above where the two differ: Not a book, and Delete this
  book, take a box off the photo and out of the walk, found or added alike; nothing is left faint on the photo,
  and Back no longer brings it back.

  Changed on 2026-11-17 with the GT action log ([the edit-log design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/edit-log)), replacing what is above
  where the two differ: Undo brings a book taken off back. Continue GT tagging is gone: Load draft, or Continue local annotation work
  (`req/shell/annotate/choice`), begins the walk at the first book not yet decided. The file lists every book, not only those marked right.

  Test: `unsupported-studies/shelves/web-tests/test_shelves_page.py`; Undo and Redo, and the walk to its end,
  `web-tests/test_every_study_page.py`; the draft kept and continued, `web-tests/test_gt_history_page.py`.

  Set by the owner on 2026-11-29 (`req/shell/analysis/modes`): an analysis Start began counts as a model on view from
  Start on, so its photo can be edited before Find books answers; a press of Enter Edit Mode or Back to View Mode asks
  Python nothing and keeps the study as it is. Test: `web-tests/test_annotate_mode_page.py`.

  Set by the owner on 2026-11-29 ([the analysis-modes
  design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes),
  §1, phase B), its layers (`req/shell/image/layers`): the book outlines are model, the current book's corner dots and
  the book being drawn edit.
  </details>

- `req/shelves/visibility` The study is shown to its owner's account alone.
  <details>

  Its `visibility` names the owner's Google account (`req/shell/study/visibility`), so the site,
  whose focus is biology, offers it to no one else. Test: `web-tests/test_study_contract.py`.
  </details>

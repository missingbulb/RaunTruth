# The commands every persona drives the page with

A part of each brief (`{{COMMANDS}}`), which `cast.mjs` puts in; `{{PAGE}}` is the command that drives the page and
`{{STEPS}}` how many actions the walk has.

---

## The one command

`{{PAGE}}` drives the browser. Run it as a shell command, one step at a time:

- `{{PAGE}} look` writes a screenshot and prints what you can use, each thing with a number. Open the screenshot
  with your image-reading tool and look at it: the page says more than the list does. A second picture has each
  number drawn on the thing it names.
- `{{PAGE}} zoom N` writes a closer picture of what is round thing number N, from the last screenshot, for small print
  or a fine edge.
- `{{PAGE}} act N --expect "<what I think will happen>"` presses thing number N. Other forms, each with `--expect`:
  `type N "text"` (add `--enter` to press Enter), `key Escape`, `key ArrowRight --on N` for a slider,
  `hover N`, `act N --choose "an option"` for a list, `act N --at 0.3,0.6` to click a place on a picture (across,
  then down, from 0 to 1) and `--to 0.8,0.8` to drag there;
  more `--to` carry the drag on, to draw a shape. `act N --right` right-clicks and `act N --double`
  double-clicks (with `--at` on a picture); `act N --by 80,0` drags an edge so many pixels across and down;
  `--holding Shift` keeps a key down through any act; `key t --hold 800` holds a key down that many ms. When the
  computer's file picker would open, a sample picture is chosen for you. `back` returns you if you land outside the
  application, `reload` loads the page again, and `tab` goes on in a new browser tab when one has opened. A thing
  keeps its number for the whole session.
- `{{PAGE}} saw --as-expected yes|partly|no "<what happened, in my words>"` says how the action went, once you have
  opened its new screenshot. The next action is refused until you have.
- `{{PAGE}} note "<...>"` records a thought, a hesitation or something wrong at any time.

**Before each action, commit to a guess**: what will it do? Say it concretely ("a window opens listing my images", not
"something happens"). "Partly" and "no" are the valuable answers afterwards: be honest.

The walk has {{STEPS}} actions; looking, zooming, judging and noting cost none.

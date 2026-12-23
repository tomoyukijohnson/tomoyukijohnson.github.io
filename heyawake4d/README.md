# 4D Heyawake (4次元へやわけ)

Heyawake on a 4-dimensional board, drawn as one 3D cube per value of `w`.
Static files only: no build step, no backend. three.js is loaded from jsDelivr
through the import map in `index.html` (pinned to `three@0.170.0`).

```
heyawake4d/
  index.html          page + import map
  style.css
  js/engine.js        rule engine (pure, no DOM; also used by the tests)
  js/view3d.js        three.js view
  js/slices.js        2D slices view (z across, w down)
  js/i18n.js          Japanese / English UI text
  js/main.js          game state, undo/redo, saving, UI wiring
  puzzles/index.json  list of puzzles
  puzzles/*.json      one file per puzzle
  tests/engine.test.mjs
```

Fonts follow LaTeX:

- Japanese text uses the blog's LaTeX fonts from `../fonts/japanese.css`
  (Harano Aji Mincho, with Harano Aji Gothic for bold). If you deploy this folder
  on its own, copy `fonts/` next to it and change that link to `fonts/japanese.css`.
- Numbers, room letters and math (`w = 1`, the axis names) use Latin Modern, the
  OpenType Computer Modern, from `fonts/latex.css`: LM Roman for clue numbers,
  LM Sans Bold for room letters, LM Math (math italic) for x, y, z, w. The files
  are small subsets taken from TeX Live (GUST Font License).

## Running locally

Browsers will not load ES modules from `file://`, so serve the folder:

```sh
cd personalBlog-0707
python3 -m http.server 8000
# open http://localhost:8000/heyawake4d/
```

URL options: `?p=<puzzle id>` picks a puzzle, `?lang=ja` or `?lang=en` forces a language.

## Tests

```sh
node --test tests/          # Node 18+
```

They check the board structure (81 cells, 216 adjacent pairs and 108 lines
for 3×3×3×3), that the example solution passes R1 to R4, that flipping any single
cell of it fails, and that every puzzle listed in `puzzles/index.json` loads and
has a valid solution. The same file also runs under Deno: `deno test --allow-read tests/`.

## Puzzle JSON format

```json
{
  "id": "example-3333",
  "title": { "ja": "例題 3×3×3×3", "en": "Example 3×3×3×3" },
  "size": [3, 3, 3, 3],
  "rooms": [
    { "id": "A", "min": [1, 1, 1, 1], "max": [1, 2, 2, 2], "fill": "#FFB2FF", "edge": "#9E189E" },
    { "id": "B", "min": [2, 1, 1, 1], "max": [2, 3, 1, 2], "fill": "#B2FFCC", "edge": "#189E45", "clue": 2 }
  ],
  "solution": [[1, 1, 1, 2], [1, 1, 2, 1]]
}
```

| field | meaning |
|---|---|
| `id` | unique id; also the localStorage key for saved progress |
| `rev` | optional number: raise it when a puzzle file changes, so progress saved on the old one is not put on the new one |
| `title` | optional, shown next to the page title |
| `size` | `[x, y, z, w]` cells per axis, each 1 to 4 (up to 4×4×4×4 = 256 cells) |
| `rooms[].id` | letter shown on every cell of the room (so rooms are not told apart by color alone) |
| `rooms[].min`, `max` | opposite corners of the room's box, 1-indexed, inclusive |
| `rooms[].fill`, `edge` | sphere color and the color of the thick edges inside the room |
| `rooms[].clue` | optional black-cell count; shown on the room's `min` corner cell |
| `solution` | optional list of black cells, 1-indexed; used by the tests and the "show solution" button |

Rooms must cover every cell exactly once; the page and the tests both report
overlaps and gaps.

## Adding a puzzle

1. Save it as `puzzles/<id>.json`.
2. Add `{ "id": "<id>", "file": "<id>.json" }` to `puzzles/index.json`. The first entry is the default puzzle.
3. Run `node --test tests/` to check that it loads and that its solution passes.
4. Link to it with `heyawake4d/?p=<id>` (the folder, never `index.html` in a link).

## Deploying to GitHub Pages

Everything uses relative paths, so it works from any subfolder.

1. Push the blog folder (including `heyawake4d/` and `fonts/`) to a GitHub repository.
2. In the repository: Settings → Pages → Build and deployment → Source: "Deploy from a branch",
   then pick the branch and `/ (root)`.
3. The puzzle is at `https://<user>.github.io/<repo>/heyawake4d/`.

To embed it in a blog post:

```html
<iframe src="../../heyawake4d/" style="width:100%;height:80vh;border:0" title="4D Heyawake"></iframe>
```

In an iframe the browser may block storage, and progress is then simply not saved.

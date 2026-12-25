# Writing a new article

Start from `index.html` in this folder. It already follows every rule below.
For an AI assistant: read this whole file before changing anything.

## Steps

1. Copy this folder to `article/<name>/` and keep the page as `index.html`, so its address is `/article/<name>/`. Link to it as `article/<name>/`.
2. Replace every `TODO`: the title (both languages, in `<title>`, the two
   `<meta name="title-…">` tags and the `<h1>`), the date, and the text.
   For a handwritten title, add `titleJ.svg` and `titleE.svg` (plus `titleJD.svg`
   and `titleED.svg` for dark mode) and use the commented `<h1>` with the pictures.
   Don't type sizes or a preload script: step 5 adds them.
3. Add the article to the list in `index.html` (newest first). Copy an
   existing `<li>`: title and date in both languages. The home page fetches
   every listed article (and its title) ahead of time on its own.
4. If the article has maths, run `python3 tools/prerender_math.py article/<name>/index.html`.
5. Run `python3 tools/stamp_assets.py` (version stamps, title sizes and title
   preload), then `python3 tools/check_site.py`. It must report 0 problems. The
   fonts workflow also runs `stamp_assets.py` on every push to `main`.

## The site's rules

**Typography: the whole site looks like a compiled Japanese LaTeX document.**

- Latin letters and numbers use Latin Modern (Computer Modern). Japanese uses
  Harano Aji Mincho, and bold Japanese uses Harano Aji Gothic Medium.
- Japanese is set at 0.924715 × the Latin size (`\Cjascale`).
- A quarter-width space (`\xkanjiskip`) goes between Japanese and Latin text
  automatically. Don't type spaces for it.
- All of this comes from `assets/site.css` and `assets/latex-spacing.js`.
  **Never set `font-family` in a page.** Use `var(--font-text)` if you must.
  `tools/check_site.py` fails otherwise.

**Layout.** Every article loads `assets/article.css` after its own `<style>`.
This gives every article the same spacing (the fish article is the
reference), so a page should not restyle `.container`, `header` or `footer`.
On wide screens, `assets/toc.js` shows a table of contents built from the
`h2` and `h3` headings in `.content`.

**Languages.** Each article is written in Japanese and English.

- Put every block twice, with `data-l="ja"` and `data-l="en" lang="en"`.
  Only the reader's chosen language is shown.
- Alternative text and labels use `data-en-alt` and `data-en-aria-label`.
- The choice is shared with the whole site, including the 4D Heyawake puzzle,
  via `assets/site-lang.js`.
- Japanese prose in the explanations uses だ・である.

**Maths.** Write `\( … \)` in the text, then run `tools/prerender_math.py`.

- Every formula is compiled with real LaTeX (upLaTeX, `\displaystyle`) into
  inline SVG that follows dark mode.
- Long formulas are cut after `=`, `+`, `→`, `×`, … so they wrap on phones.
- The TeX source stays in `data-tex`, so the script can be re-run after editing.
- Don't load MathJax or KaTeX.

**Dark mode.** Use the color variables `var(--fg)`, `var(--bg)` and
`var(--muted)` instead of fixed colors. Images need a dark version, using
`<picture><source media="(prefers-color-scheme: dark)">`.

**Content.** Only change the text, titles or wording that you were asked to
change, in the language you were asked about.

## Files

| file | what it does |
|---|---|
| `assets/site.css` | fonts, sizes, colors, dark mode, language switching |
| `assets/latex-spacing.js` | the Japanese-Latin space, including text added later by scripts |
| `assets/site-lang.js` | the 日本語 / English choice and the globe menu |
| `assets/article.css` | the shared article layout and the table of contents' look |
| `assets/toc.js` | the table of contents and the highlight that follows scrolling |
| `tools/prerender_math.py` | LaTeX formulas to SVG |
| `tools/check_site.py` | checks that every page uses the shared typography |

## Viewing locally

Browsers block parts of the site on `file://` pages, so serve the folder:

```sh
cd personalBlog-0707 && python3 -m http.server 8000
# open http://localhost:8000/
```

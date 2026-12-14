# thread match

Snap a photo of fabric, tap a spot, and get the closest DMC embroidery floss colors. It also pulls the main colors out of the whole photo and keeps a copyable thread list.

Everything runs in the browser. Photos never leave the device, and there is no build step.

Live at https://sixstrand.siena.codes, deployed by GitHub Pages on every push to `main` after the tests pass.

## Run it

```bash
python3 -m http.server 4250 --directory site
```

Then open http://localhost:4250. It needs a server (not `file://`) because it loads ES modules and the catalog JSON.

To have the page update each time you save HTML, CSS or JavaScript, use Vite instead. It needs Node, and a connection the first time; after that, add `--offline` after `npx` to run it without one.

```bash
npx vite@8 site --port 4250
```

## How matching works

- The picker averages a small disk of pixels in linear RGB, so a print blends the way your eye blends it.
- Colors are converted to CIE Lab (D65) and compared with CIEDE2000.
- "Main colors" runs k-means in Lab on about 6,000 jittered pixel samples.
- Labels: twin under ΔE 2, close under 5, cousin under 10, otherwise a stretch.

## Data

`site/data/dmc.json` is built from `data-raw/floss_adrianj.csv` by `scripts/build_dmc.py`, which applies the hex and name fixes from [sharlagelfand/dmc](https://github.com/sharlagelfand/dmc) (MIT, see `data-raw/LICENSE-dmc.md`). The RGB values are screen approximations of real floss, not manufacturer specs.

To add another brand, drop a JSON file in the same shape (`brand`, `threads: [{id, name, hex}]`) next to it.

## Shared look

`site/y2k.css` is the siena.codes look, copied from the y2k-ui release pinned by tag and commit in `y2k-ui.lock`. It is committed, so the deploy needs nothing extra. `site/style.css` holds only what is particular to this page. To move to another release, pass its tag:

```bash
scripts/fetch-y2k v0.4.2
```

That script reads y2k-ui, a private repo, so it needs a GitHub login that can open it.

## Tests

```bash
npm test
```

Checks CIEDE2000 against the Sharma, Wu and Dalal reference pairs, Lab round trips, that every catalog color matches itself, and that k-means finds two flat colors.

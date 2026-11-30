# AGENTS.md

Notes for anyone (human or agent) working on this repository.

## What this is

**FigCraft Snapshot**: a browser extension (MV3) to pick any element on a web page and paste it into [FigCraft](https://github.com/storytold/figcraft) as editable layers with the page's layout: flex and grid become auto layout, absolutely positioned elements stay absolute, everything else keeps its measured place.

## Stack

- [WXT](https://wxt.dev) for the extension, TypeScript 7, [Effect](https://effect.website) 4
- Vitest with `@effect/vitest`, happy-dom for DOM tests
- [Ultracite](https://ultracite.ai) on oxlint (type-aware) and oxfmt, with the opt-in `anti-slop`, `landmines` and TSDoc presets
- bun; lefthook runs `ultracite fix` on pre-commit and commitlint on commit-msg
- release-please for versions, `CHANGELOG.md` and GitHub Releases. The Release workflow runs only by hand (Actions → Release → Run workflow): once to open or update the release PR, and again after merging it to tag the release, attach the zips and submit the Chrome zip to the Chrome Web Store (`wxt submit`, API v2: v1.1 stopped working in October 2026), published once review approves it. The store step needs the `CHROME_PUBLISHER_ID`, `CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL` and `CHROME_SERVICE_ACCOUNT_PRIVATE_KEY` secrets (a service account added in the developer dashboard) and is skipped without them. It opens its PR with the `RELEASE_PLEASE_TOKEN` secret (a fine-grained PAT, contents and pull requests write) so CI runs on it

## Commands

```sh
bun install          # also runs `wxt prepare` (generated types in .wxt/)
bun run dev          # Chrome with the extension, opening https://getartcraft.com/apps/figcraft
bun run build        # .output/chrome-mv3
bun run zip          # store zip; `:firefox` variants exist for dev, build and zip
bun run compile      # tsc --noEmit
bun run test         # vitest run
bun run check        # lint + format check
bun run fix          # lint + format with autofixes
```

After adding or renaming an entrypoint, run `bunx wxt prepare` before `compile`: paths like `/content-scripts/picker.js` are typed from `.wxt/`.

## Layout

- `entrypoints/background.ts`: injects the picker on the toolbar click or Alt+Shift+S; logs why when a page can't be scripted
- `entrypoints/picker.content/`: the picker, injected only on demand (`registration: "runtime"`). `index.ts` toggles it and captures the pick, `picker.ts` is the overlay in a closed shadow root
- `src/picker/`: arrow-key targeting and the bar's messages
- `src/capture/`: DOM → layer tree (`SnapNode`): colours, gradients, styles, layout, images, text
- `src/fig/`: layer tree → `.fig` file. `kiwi/` is the binary encoding, `node-changes.ts` the layers as FigCraft records, `build.ts` the entry (`buildFig`)
- `src/clipboard/`: puts the `.fig` on the clipboard the way FigCraft pastes it
- `entrypoints/frame.content.ts`, `src/frames/`: reading iframes from other sites. The page's script posts the iframe a random request id and its own frame id; the extension's script in the frame says it started (no answer in 5 s means no script there), captures its page and sends it to the background, which hands it to that frame of the same tab, whose script takes only ids it made. The background keeps no map between them, since a heavy page can take longer than its idle stop. Layers never travel by `postMessage`, so the embedding page can't read what the browser keeps from it. A frame that scrolls is captured whole: scrolled through first like a whole page, so what only shows on its own scroll is there, then read from the top of its content and its layer grown to how far that content reaches (`frameFit`). While the picker is open, other sites' iframes get `pointer-events: none` (else they'd swallow the pointer and keys) and are hovered by geometry; ↓ on one asks its script to run a nested picker, and ↑ past its top hands back
- `src/capture/svg-geometry.ts`, `src/capture/svg-vector.ts`: SVGs as editable vectors. Shapes (`path`, `rect`, `circle`, `ellipse`, `line`, `polygon`, `polyline`) and groups become VECTOR layers with a vector network each (vertices, cubic segments, filled regions) in the svg's box, the viewBox mapped onto it with `preserveAspectRatio`; fills and strokes come from the computed style, falling back to presentation attributes when the style comes up empty. An `<img>` showing an SVG is parsed from its markup the same way. What the networks can't hold rasterizes the whole SVG the way it did before: text, filters, masks, clip paths, patterns, animations, gradient strokes and `reflect`/`repeat` spreads, and `<use>`s pointing outside their own `<svg>`. `src/fig/vector-blob.ts` writes each network as `vectorData.vectorNetworkBlob` (little-endian, matching the `craft-fig` crate's `crates/fig/src/network.rs` in [craft-libs](https://github.com/storytold/craft-libs), where FigCraft's format internals have lived since 0.19.0); the importer reads the network without `fillGeometry` outlines, so none are written
- `src/site/`: copying a whole site (⌘⇧↵ in the picker). `crawl.ts` captures the page the picker is on, then, breadth first, every same-origin page it links to (`links.ts`, `queue.ts`, at most 50), each loaded on `stage.ts`: a full-viewport, `inert` iframe in a closed shadow root over the page, new per page so history doesn't grow, read through `contentDocument` and revealed like a whole page. The top document never navigates, so the crawl's state lives in the picker's script and the clipboard write starts on the keypress; if the clipboard refuses it by the end (focus lost during a long crawl), the bar asks for Enter. `buildFigFromPages` lays the pages in a row on one page: FigCraft's paste takes every page's top-level layers where they sit
- `entrypoints/allow/`: the Allow button the picker's bar embeds to ask for that permission (permissions can only be requested from an extension page, on a click)

## Conventions

- **Imports** go through the `@/` alias (the project root), never `./` or `../`.
- **Tests** sit next to the code as `*.test.ts`, one behaviour per test, with `// GIVEN`, `// WHEN` and `// THEN` sections.
- **Comments** stay only in tests (`landmines-style/no-comments` is off for `*.test.ts`). Elsewhere: TSDoc on exported symbols, a single-line `// SAFETY:` before a type assertion, a single-line `// WARNING:` for a real footgun.
- **TSDoc** on every export, with `@param name - …` and `@returns …` on functions.
- **Return types** are inferred: pin a contract at the return site with `satisfies` or a typed variable, never an annotation (type predicates excepted).
- **Commits** follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (commitlint enforces it): a subject line only. release-please derives versions from them, so never edit `version` or `CHANGELOG.md` by hand.
- **Manifest versions** are 1 to 4 integers and every store upload must be higher than the last; no prerelease versions.
- **Permissions** are `activeTab` + `scripting`, plus `<all_urls>` as an _optional_ host permission, asked for only when a copy meets an iframe from another site. Nothing runs on page load, and there is no remote code.
- **Same-site iframes** are read through `contentDocument`. Their nodes come from another window, so use the checks in `src/capture/dom.ts` (node types, tag names) and `styleOf`, never `instanceof` or the global `getComputedStyle`.
- **The background is stopped after ~30 s idle**: keep no state in memory. Run effects in listeners with `Effect.runFork`, never hand a listener a promise.
- **`main` must not await the picker**: `executeScript` waits for what `main` returns.

### Lint autofix

`ultracite fix` has rewritten `new Blob([bytes.slice()])` to `new Blob([[...bytes]])` and `digest("SHA-1", bytes.slice())` to `digest("SHA-1", [...bytes])`, which silently corrupts the output. Copy bytes with `new Uint8Array(bytes)` instead, and run `bun run check` (plus `bunx oxfmt <files>`) on new code rather than `fix`. `oxlint.config.ts` turns off `no-bitwise` and `prefer-math-trunc` in `src/fig/` (kiwi varints, float bit rotation and CRC-32 need them, and `| 0` wraps to int32 where `Math.trunc` doesn't), and `prefer-number-coercion` in `src/capture/`, `src/fig/` and `src/picker/` (CSS values like `12px` need `parseFloat`: `Number("12px")` is NaN).

`@interfere/landmines` stays on 0.1.x: Ultracite 8.3.1's preset loads its `/structure`, `/style`, `/testing` and `/types` entry points, which 0.2 dropped.

## How FigCraft pastes (from its source)

Paste order, from `crates/ui-egui/src/menus/clipboard.rs`:

1. **HTML with design data** → `edit.pasteDesignLayers`: a `.fig` file, base64 between `(figma)` and `(/figma)` (`design_clipboard_buffer`, 256 MB cap), imported as real layers. This is what the extension writes. Chrome rewrites the HTML on write (drops `<meta>`, escapes `<` in the attribute); FigCraft only looks for the markers, so it still works.
2. **PNG** → a flat image layer. Never put an image on the clipboard: it wins over SVG text.
3. **Text that looks like SVG** → vector, text and image layers.

## The `.fig` format as FigCraft reads it

- **Zip** (stored is fine): `canvas.fig`, `meta.json` (`client_meta.background_color`, `file_name`), `images/<sha1 hex>`
- **canvas.fig**: `fig-kiwi` + little-endian u32 version 101, then length-prefixed (u32 LE) raw-deflate chunks: the binary schema, then the message
- **Schema**: `src/fig/schema-text.ts`, verbatim from FigCraft's exporter. It travels in the file and the importer decodes by field name, so names must match exactly
- **kiwi**: varuint/zigzag varint; bool is a full byte; floats are rotated right 23 bits and a first byte of 0 means zero; strings are NUL-terminated UTF-8; built-in types are negated indices in the binary schema (`bool=0, byte=1, int=2, uint=3, float=4, string=5…`)
- **Node changes**: the document `guid (0,0)`, then the page, then layers parents first, each with `parentIndex { guid, position }` (4 base-94 digits from `!`). Guid sessions: 0 document, 1 layers, 2 grid tracks
- **Auto layout**: `stackMode HORIZONTAL|VERTICAL|GRID`; `stackHorizontalPadding` is the **left** padding, `stackVerticalPadding` the **top**. Grid tracks are `gridColumns` / `gridRows` entries with track guids, sized in pixels (`fr` can't be represented); children name their cell with `gridColumnAnchor` / `gridRowAnchor` (track guids) and spans
- **Images**: `Image { hash }` is the raw 20-byte SHA-1 of the file stored at `images/<sha1 hex>`

## Checking output against FigCraft

Never trust a generated `.fig` without importing it with FigCraft's own code. A small cargo project does it (needs rustc ≥ 1.95):

```toml
[dependencies]
figcraft-format = { git = "https://github.com/storytold/figcraft" }
figcraft-doc = { git = "https://github.com/storytold/figcraft" }
```

```rust
let (doc, warnings) = figcraft_format::fig::import(&bytes, "name")?;
```

Then walk `doc.pages` with `doc.node(id)`: `node.layout` (auto layout mode), `node.child_layout.absolute`, `child_layout.grid_column` / `grid_row` for grid cells.

## Browser testing

- Use Playwright's Chromium (`channel: "chromium"`): branded Chrome ignores `--load-extension` and the headless shell has no extensions.
- Load with `launchPersistentContext` and `--disable-extensions-except=<dir> --load-extension=<dir>`; take the service worker from `ctx.serviceWorkers()` or `waitForEvent("serviceworker")`.
- The toolbar click that grants `activeTab` can't be simulated: copy the built extension, add `host_permissions: ["<all_urls>"]` to the copy's manifest, and inject from the service worker with `chrome.scripting.executeScript`.
- Grant `clipboard-read` / `clipboard-write` to read back what a pick copied.
- Chrome's new tab page, `about:blank` and `chrome://` pages can't be scripted.

## Known limits

- a site copy only gets the start page from sites that refuse to be framed even by themselves (`X-Frame-Options: DENY`, `frame-ancestors 'none'`), and its pages run inside an iframe, which the odd page notices (`window.top`); it stops at 50 pages, and the clipboard holds 256 MB of base64
- in a site copy, other sites' iframes on the crawled pages (not the start page) wait out the 5 s start timeout and are left out: their script answers only its parent, the stage, not the picker's page

- box shadows and blurs (`filter`, `backdrop-filter`) aren't exported; a shadow that only spreads (`inset 0 0 0 1px`, Tailwind's `ring-*`) pastes as a stroke, and gradient borders drawn with `mask-composite` don't paste
- WebGL canvases read back blank once shown (no `preserveDrawingBuffer`) and are left out, counted on the bar
- `mask-image` pastes only for a background colour masked by an image (icons); gradient masks (fades) are ignored, and the element pastes unmasked
- `z-index` only reorders positioned (absolute, fixed) layers among their siblings: layers in auto layout flow keep page order, which places them, and a layer lifted by a descendant's `z-index` paints above with all of it. `position: fixed` layers move up to the picked element (or the nearest transformed, filtered or contained ancestor, which holds them in the browser too), out of the clips between, and order there by their own `z-index`, even when an ancestor in between starts a stacking context
- `::before` / `::after` paste only as painted boxes absolutely positioned in a positioned element (dots, badges); their text (`›`, `|`) and boxes in flow are left out. List markers paste only outside the item, as text where the browser draws them
- an element clipping one axis only (`overflow-x: clip`) clips both ways when less spills along the other axis than it hides, else not at all
- images that are cross-origin without CORS, or slower than 10 s, are left out; the bar counts each kind of thing left out, not each instance
- `<textarea>` text is dropped (its text node has no layout box)
- text the page keeps invisible is dropped: a screen-reader-only `clip` or 1px `overflow: hidden` box, and the −9999px hanging indent
- rotated or skewed elements paste straight, at the box around them (the bar counts them)
- `row-reverse` / `column-reverse` paste forward
- tiled background images start at the box's corner: FigCraft's tiles have no offset
- no SVG fallback on the clipboard yet
- SVGs become vectors except `background-image: url(*.svg)`, which stays a raster fill; an `<img>` SVG with `object-fit` places by its `preserveAspectRatio` alone; a stroked open path that also fills gets its closing segment stroked

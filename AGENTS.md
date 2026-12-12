# AGENTS.md

Notes for anyone (human or agent) working on this repository.

## What this is

**FigCraft Snapshot**: a browser extension (MV3) to pick any element on a web page and paste it into [FigCraft](https://github.com/storytold/figcraft) as editable layers with the page's layout: flex and grid become auto layout, absolutely positioned elements stay absolute, everything else keeps its measured place.

## Stack

- [WXT](https://wxt.dev) for the extension, TypeScript 7, [Effect](https://effect.website) 4
- Vitest with `@effect/vitest`, happy-dom for DOM tests
- [Ultracite](https://ultracite.ai) on oxlint (type-aware) and oxfmt, with the opt-in `anti-slop`, `landmines` and TSDoc presets
- bun; lefthook runs `ultracite fix` on pre-commit and commitlint on commit-msg
- release-please for versions, `CHANGELOG.md` and GitHub Releases. The Release workflow runs only by hand (Actions → Release → Run workflow): once to open or update the release PR, and again after merging it to tag the release, attach the zips, and submit the Chrome zip to the Chrome Web Store (`wxt submit`, API v2: v1.1 stopped working in October 2026) and the Firefox zip with its sources to Firefox Add-ons (AMO needs the source of a minified extension for review), each published once review approves it. The Chrome step needs the `CHROME_PUBLISHER_ID`, `CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL` and `CHROME_SERVICE_ACCOUNT_PRIVATE_KEY` secrets (a service account added in the developer dashboard), the Firefox step `FIREFOX_JWT_ISSUER` and `FIREFOX_JWT_SECRET` (the AMO API key and secret, from the AMO API keys page); either is skipped without its secrets. It opens its PR with the `RELEASE_PLEASE_TOKEN` secret (a fine-grained PAT, contents and pull requests write) so CI runs on it

## Commands

```sh
bun install          # also runs `wxt prepare` (generated types in .wxt/)
bun run dev          # Chrome with the extension, opening https://getartcraft.com/apps/figcraft
bun run build        # .output/chrome-mv3
bun run zip          # store zip; `:firefox` variants exist for dev, build and zip
bun run build:safari # .output/safari-mv3, manifest v3 like Chrome (`--mv3`, since WXT defaults Safari to v2)
bun run build:debug  # with the debug panel (WXT_DEBUG=1); `:firefox` and `:safari` variants, and dev:debug, dev:firefox:debug
bun run safari       # once: builds, then makes safari/ (gitignored), a Swift Xcode project reading .output/safari-mv3
bun run agent:build  # tools/agent as one binary, .output/agent/figcraft-snapshot-agent
bun run agent:install # builds it, copies it to ~/.figcraft-snapshot/bin, writes host manifests (pass -- --chrome-extension-id <id>)
bun run compile      # tsc --noEmit
bun run test         # vitest run
bun run test:figcraft # builds tools/fig-import (Rust) and imports fixture .figs with FigCraft's code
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
- `entrypoints/frame.content.ts`, `src/frames/`: reading iframes from other sites. The page's script posts the iframe a random request id and its own frame id; the extension's script in the frame first claims that id through the background, which asks the frame it names (and acts only while `<all_urls>` is granted): the parent page's own scripts can post to the iframe too, so it acts only on ids the extension's script made, each once. It then says it started (no answer in 5 s means no script there), captures its page and sends it to the background, which hands it to that frame of the same tab, whose script takes only ids it made. The background keeps no map between them, since a heavy page can take longer than its idle stop. Layers never travel by `postMessage`, so the embedding page can't read what the browser keeps from it. A frame that scrolls is captured whole: scrolled through first like a whole page, so what only shows on its own scroll is there, then read from the top of its content and its layer grown to how far that content reaches (`frameFit`). While the picker is open, other sites' iframes get `pointer-events: none` (else they'd swallow the pointer and keys) and are hovered by geometry; ↓ on one asks its script to run a nested picker, and ↑ past its top hands back
- `src/capture/svg-geometry.ts`, `src/capture/svg-vector.ts`: SVGs as editable vectors. Shapes (`path`, `rect`, `circle`, `ellipse`, `line`, `polygon`, `polyline`) and groups become VECTOR layers with a vector network each (vertices, cubic segments, filled regions) in the svg's box, the viewBox mapped onto it with `preserveAspectRatio`; fills and strokes come from the computed style, falling back to presentation attributes when the style comes up empty. An `<img>` showing an SVG is parsed from its markup the same way. Shared page-local and same-origin sprite definitions can be converted from a detached copy, with paint inherited from each `<use>` instance. What the networks can't hold rasterizes the whole SVG: text, filters, masks, clip paths, patterns, animations, gradient strokes and `reflect`/`repeat` spreads. `src/fig/vector-blob.ts` writes each network as `vectorData.vectorNetworkBlob` (little-endian, matching the `craft-fig` crate's `crates/fig/src/network.rs` in [craft-libs](https://github.com/storytold/craft-libs), where FigCraft's format internals have lived since 0.19.0); the importer reads the network without `fillGeometry` outlines, so none are written
- `src/site/`: copying a whole site (⌘⇧↵ in the picker). `crawl.ts` captures the page the picker is on, then, breadth first, every same-origin page it links to (`links.ts`, `queue.ts`, at most 50), each loaded on `stage.ts`: a full-viewport, `inert` iframe in a closed shadow root over the page, new per page so history doesn't grow, read through `contentDocument` and revealed like a whole page. A page that refuses to be framed (`X-Frame-Options: DENY`, `frame-ancestors 'none'`) is fetched instead and shown as the iframe's `srcdoc` with a `<base>` at its address (`srcdoc.ts`), which those headers don't cover; after the first such page, the rest are fetched straight away. The top document never navigates, so the crawl's state lives in the picker's script and the clipboard write starts on the keypress; if the clipboard refuses it by the end (focus lost during a long crawl), the bar asks for Enter. `buildFigFromPages` lays the pages in a row on one page: FigCraft's paste takes every page's top-level layers where they sit
- `src/canvas/`: copying a design app's whole canvas. On a Figma design file or Paper's editor (`apps.ts`) the picker's bar first offers it: Enter takes it, Esc goes back to picking. Figma draws its canvas with WebGL, so nothing can be read: the background runs `copyFigmaPage` (`figma.ts`) in the page's main world, which selects every layer of the current page through the `figma` global Figma gives its page, runs the browser's copy (Figma writes its own `.fig` clipboard, which FigCraft pastes) and puts the selection back. The global is missing on view-only files and now and then elsewhere; the bar then says to press ⌘A ⌘C. Paper draws HTML: after Enter the user hovers a frame, and it and every drawn sibling (`frames.ts`) are captured one at a time and laid out as top-level layers where they sit, the canvas's zoom undone (`buildFigFromLayers`)
- `src/debug/`, `entrypoints/picker.content/debug-panel.ts`: debug builds only (`WXT_DEBUG=1`, as the `:debug` scripts set: `dev:debug`, `dev:firefox:debug`, `build:debug`, `build:firefox:debug`, `build:safari:debug`). A panel docked on the right shows the browser, the page's iframes and whether other sites' may be read, then each step of a copy timed from the pick: frame reads, the reveal, the build, compression (or the stored fallback), the clipboard write with the user activation and focus it started with, what was left out and every error with its stack. Copy report puts it on the clipboard as text. It ignores the pointer until the picker is done, and the capture skips it. `debugStep` / `debugWarn` / `debugError` log from anywhere; `DEBUG` is `false` in other builds, which drops the panel and the logging
- `src/agent/`, `tools/agent/`, `entrypoints/agent.content.ts`, `entrypoints/options/`: AI agents (MCP). `tools/agent/main.ts` compiles (`bun build --compile`) to one binary, `figcraft-snapshot-agent`, with three modes: launched by Claude Code it is the MCP stdio server (`server.ts`, tools `list_tabs`, `capture`, `capture_site`, `capture_canvas`); launched by a browser (its arguments name the extension, `isHostLaunch`) it is the native messaging host (`host.ts`), which listens on `~/.figcraft-snapshot/agent.sock` (`FIGCRAFT_SNAPSHOT_SOCKET` moves it: Unix socket paths stop at about 104 bytes) and relays each server's calls to the extension, under ids of its own (`router.ts`). Each host names itself with a random `browser` in its replies; the server repeats the name its `list_tabs` came with on a call naming a tab, and a host refuses a name not its own, so a tab id never lands in another browser (or this one after a restart). A host removes the socket on the way out only while the path is still its own (same device and inode), never a later host's; `install` (`setup.ts`) copies it to `~/.figcraft-snapshot/bin` and writes the host manifest for each installed browser (`install.ts`: Chromium's allow the extension ids passed with `--chrome-extension-id`, Firefox's the add-on id). Native messaging frames are a little-endian u32 length and JSON, the socket's lines of JSON (`framing.ts`). Agent access is on exactly while the optional `nativeMessaging` and `<all_urls>` permissions are granted (the options page's toggle, `access.ts`): the background then holds a port to the host (`connection.ts`), connecting at every start of the service worker and as the permissions change, which keeps the worker alive while on, and shows an MCP badge. Calls are answered in `answer.ts`: tabs listed, or a capture run in a tab (a `url` opens a background tab, http and https only, closed after) by the agent content script (`capture.ts`), injected for it, which sends the `.fig` back in base64; the server saves it to a file and returns the path. Safari has no `nativeMessaging` (its extensions talk only to their app), so its manifest leaves it out and the options page says so
- `entrypoints/allow/`: the Allow button the picker's bar embeds to ask for that permission (permissions can only be requested from an extension page, on a click)

## Conventions

- **Imports** go through the `@/` alias (the project root), never `./` or `../`.
- **Tests** sit next to the code as `*.test.ts`, one behaviour per test, with `// GIVEN`, `// WHEN` and `// THEN` sections.
- **Comments** stay only in tests (`landmines-style/no-comments` is off for `*.test.ts`). Elsewhere: TSDoc on exported symbols, a single-line `// SAFETY:` before a type assertion, a single-line `// WARNING:` for a real footgun.
- **TSDoc** on every export, with `@param name - …` and `@returns …` on functions.
- **Return types** are inferred: pin a contract at the return site with `satisfies` or a typed variable, never an annotation (type predicates excepted).
- **Commits** follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (commitlint enforces it): a subject line only. release-please derives versions from them, so never edit `version` or `CHANGELOG.md` by hand.
- **Manifest versions** are 1 to 4 integers and every store upload must be higher than the last; no prerelease versions.
- **Permissions** are `activeTab` + `scripting`, plus `<all_urls>` as an _optional_ host permission, asked for only when a copy meets an iframe from another site, and `nativeMessaging` as an _optional_ permission (not on Safari), asked for with `<all_urls>` only when the user turns on agent access in the options. Nothing runs on page load, and there is no remote code.
- **Rotated elements** are measured unrotated: `src/capture/turn.ts` sets `rotate: none`, the transform down to its even scale and `transition: none`, all inline and `!important`, while the element's subtree is walked, then puts its `style` attribute back as it was. The page shows it unrotated for that long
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

Never trust a generated `.fig` without importing it with FigCraft's own code. `tools/fig-import` is a small cargo project (needs rustc ≥ 1.95) that reads a `.fig` on stdin, imports it with `figcraft_format::fig::import` and prints the warnings and every layer as FigCraft serializes it, depth first. `src/fig/figcraft-import.test.ts` builds fixture layer trees into `.fig` files and checks what FigCraft made of them; it is skipped unless `FIG_IMPORT` names the harness, which `bun run test:figcraft` builds and sets, and the CI's FigCraft import job runs it. `Cargo.lock` pins the FigCraft revision: `cargo update --manifest-path tools/fig-import/Cargo.toml` moves it to FigCraft's latest. FigCraft names things its own way (`spaceBetween`, `dropShadow`, `child_layout.max_w`): read what the harness prints for a layer before writing a check.

## Browser testing

- Use Playwright's Chromium (`channel: "chromium"`): branded Chrome ignores `--load-extension` and the headless shell has no extensions.
- Load with `launchPersistentContext` and `--disable-extensions-except=<dir> --load-extension=<dir>`; take the service worker from `ctx.serviceWorkers()` or `waitForEvent("serviceworker")`.
- The toolbar click that grants `activeTab` can't be simulated: copy the built extension, add `host_permissions: ["<all_urls>"]` to the copy's manifest, and inject from the service worker with `chrome.scripting.executeScript`.
- Grant `clipboard-read` / `clipboard-write` to read back what a pick copied.
- Chrome's new tab page, `about:blank` and `chrome://` pages can't be scripted.

## Safari

- Safari loads the same manifest v3 as Chrome (`bun run build:safari` passes `--mv3`, which WXT needs told, since it would pick v2 there, where the `scripting` API this is built on doesn't exist). The `background.service_worker` the manifest declares runs as a non-persistent background page, which Safari wakes per event like Chrome wakes its service worker, so the background stays stateless as it must.
- The manifest asks for Safari 17.4, the floor of what the code uses: `Promise.withResolvers`, which the picker is built on. The `scripting` API itself needs 16.4, and `tabs.sendMessage` with a `frameId` (how the background hands a frame's answer to the frame that asked) needs about 17.
- Safari allows a clipboard write only while the click or key handler that asked for it runs, not after an `await` (Chrome gives 5 s). The picker starts the write in its own handler (`startFigWrite`) and the capture hands it the `.fig` later; Safari waits for it, 15 s and more. When that file's promise rejects, Safari reports only `NotAllowedError`, so the capture's own error is the one shown.
- Safari's `CompressionStream`, in a content script, refused the chunks of `Blob.stream()` (`Invalid type should be ArrayBuffer`). `deflateRaw` writes the bytes to it directly, and where it still refuses them writes deflate's stored blocks, uncompressed, instead.
- Safari (26.6 tried) never prompts for the optional `<all_urls>` host permission: `permissions.request` answers from the extension's website access in Safari Settings → Extensions → FigCraft Snapshot → Edit Websites, `false` while Other Websites is Ask, `true` once it is Allow. So the Allow button on the picker's bar grants nothing until the user allows other websites there. Safaris before 26 ignore `optional_host_permissions` altogether.
- There is no dev runner for Safari (WXT's opens Chrome and Firefox only). To try it: build, then Safari → Settings → Advanced → show features for web developers, Develop → Add Temporary Extension, and pick `.output/safari-mv3`. Rebuilds need re-adding: a temporary extension doesn't reload.
- `bun run safari` wraps the build in `safari/` (gitignored) as a Swift Xcode project with Apple's `safari-web-extension-converter`, macOS only: the picker is hover and keyboard driven, so there is nothing to pick with on iOS. Run it once: the project reads `.output/safari-mv3` in place rather than copying it, so after that `bun run build:safari` and a rebuild in Xcode pick up changes, and the team you set stays. It refuses to run over an existing `safari/` (delete the folder to regenerate it). Open the project, set your team, archive. App Store submission goes through that containing app.

## Known limits

- a site copy's pages run inside an iframe, which the odd page notices (`window.top`); pages of sites that refuse to be framed run from `srcdoc`, at `about:srcdoc`, so scripts that read `location` see that; it stops at 50 pages, and the clipboard holds 256 MB of base64
- in a site copy, other sites' iframes on the crawled pages (not the start page) wait out the 5 s start timeout and are left out: their script answers only its parent, the stage, not the picker's page

- box shadows paste as drop and inner shadows, `filter: blur()` and `drop-shadow()` as a layer blur and a drop shadow, `backdrop-filter: blur()` as a background blur; other filter functions are left out (the bar says so). A shadow that only spreads (`inset 0 0 0 1px`, Tailwind's `ring-*`) pastes as a stroke when the box has no border, and gradient borders drawn with `mask-composite` don't paste. A shadow on a box without a fill falls from its children in FigCraft, where CSS casts it from the box
- WebGL canvases read back blank once shown (no `preserveDrawingBuffer`) and are left out, listed on the bar
- `clip-path` pastes as a mask for `circle()`, `ellipse()`, `inset()` (corners rounded by its first radius only), `polygon()` and `path()` on the border box: the element's layer and a vector mask under it, in a frame that takes the element's place. `url()` clip paths and other reference boxes are left out (the bar says so)
- an `outline` pastes as an outside stroke only on a box without a border or ring (a layer has one stroke), and without its `outline-offset`
- `mask-image` pastes for a background colour masked by an image (icons), as that image's shape, and for a single gradient (fades), as an alpha mask with that gradient under the element's layer, placed by `mask-size` and `mask-position`; several mask layers (`mask-composite` gradient borders) are ignored, and the element pastes unmasked
- `z-index` only reorders positioned (absolute, fixed) layers among their siblings: layers in auto layout flow keep page order, which places them, and a layer lifted by a descendant's `z-index` paints above with all of it. `position: fixed` layers move up to the picked element (or the nearest transformed, filtered or contained ancestor, which holds them in the browser too), out of the clips between, and order there by their own `z-index`, even when an ancestor in between starts a stacking context
- `::before` / `::after` paste only as painted boxes absolutely positioned in a positioned element (dots, badges); their text (`›`, `|`) and boxes in flow are left out. List markers paste only outside the item, as text where the browser draws them
- an element clipping one axis only (`overflow-x: clip`) clips both ways when less spills along the other axis than it hides, else not at all
- images that are cross-origin without CORS, or slower than 10 s, are left out; the bar lists each kind of thing left out (up to four lines), not each instance
- `<textarea>` text is dropped (its text node has no layout box)
- text the page keeps invisible is dropped: a screen-reader-only `clip` or 1px `overflow: hidden` box, and the −9999px hanging indent
- rotated elements (`transform` or `rotate`) paste as rotated layers, absolute where the browser draws them, since a transform doesn't move what flows around it; skews, flips and uneven scales on a rotated element can't be a rotated layer, so it pastes straight at the box around it (the bar lists them)
- `row-reverse` / `column-reverse` paste forward
- tiled background images start at the box's corner: FigCraft's tiles have no offset
- no SVG fallback on the clipboard yet
- on `http://` pages the Clipboard API is missing (it needs a secure context), so the copy goes through `document.execCommand("copy")` once the `.fig` is built, which the browser allows only while the pick's user activation lasts (about 5 s): a slower capture there ends with "Couldn't copy", and a site copy asks for Enter
- on Safari, other sites' iframes are left out until the user allows other websites in Safari Settings → Extensions → FigCraft Snapshot: the Allow button can't prompt there
- a Paper canvas copy takes the hovered element's siblings as the frames: hovering a layer inside a frame copies that layer's siblings instead (↑ to the frame); frames the editor doesn't keep in the page are left out
- agents (MCP): no Windows (its browsers read native hosts from the registry, which `install` doesn't write) and no Safari; the whole Figma canvas copy needs a keypress, so agents don't have it; a capture of a background tab runs with the browser's timers throttled there, so a whole page or site is slower than in front; if two browsers have agent access on, the one that started its host last holds the socket, and tab ids listed before it took over are refused until `list_tabs` runs again; a capture by tab id needs a `list_tabs` first in that server
- SVGs become vectors except `background-image: url(*.svg)`, which stays a raster fill; an `<img>` SVG with `object-fit` places by its `preserveAspectRatio` alone; a stroked open path that also fills gets its closing segment stroked

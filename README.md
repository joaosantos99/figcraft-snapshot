<p align="center">
  <img src=".github/assets/social-preview.png" width="1280" alt="FigCraft Snapshot: cut any element out of a website and paste it into FigCraft as real layers">
</p>

<h1 align="center">FigCraft Snapshot</h1>

<p align="center">
  <b>Pick any element on a web page and paste it into <a href="https://github.com/storytold/figcraft">FigCraft</a> as editable layers.</b><br>
  Flex and grid become auto layout, text stays text, SVGs become vectors,<br>
  and everything else keeps its measured place. One click, one paste.
</p>

<p align="center">
  <a href="https://github.com/joaosantos99/figcraft-snapshot/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/joaosantos99/figcraft-snapshot/ci.yml?branch=main&style=flat-square&label=CI"></a>
  <a href="https://github.com/joaosantos99/figcraft-snapshot/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/joaosantos99/figcraft-snapshot?style=flat-square"></a>
  <a href="https://chromewebstore.google.com/detail/figcraft-snapshot/ceccdbmgbhehpcnkmnkgaccibcdefhei"><img alt="Chrome Web Store version" src="https://img.shields.io/chrome-web-store/v/ceccdbmgbhehpcnkmnkgaccibcdefhei?style=flat-square&logo=googlechrome&logoColor=white&label=Chrome%20Web%20Store"></a>
  <a href="https://addons.mozilla.org/en-US/firefox/addon/figcraft-snapshot/"><img alt="Firefox Add-ons version" src="https://img.shields.io/amo/v/figcraft-snapshot?style=flat-square&logo=firefox&logoColor=white&label=Firefox%20Add-ons"></a>
  <img alt="Manifest V3" src="https://img.shields.io/badge/manifest-V3-0EA5C6?style=flat-square">
  <img alt="TypeScript and Effect" src="https://img.shields.io/badge/TypeScript-Effect-3178c6?style=flat-square&logo=typescript&logoColor=white">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-3a3a3a?style=flat-square"></a>
</p>

<p align="center">
  <a href="#what-pastes">What pastes</a> ·
  <a href="#install">Install</a> ·
  <a href="#use-it">Use it</a> ·
  <a href="#permissions-and-privacy">Permissions</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="#known-limits">Known limits</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#development">Development</a>
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/figcraft-snapshot/ceccdbmgbhehpcnkmnkgaccibcdefhei"><img alt="Add to Chrome from the Chrome Web Store" src="https://img.shields.io/badge/Add%20to%20Chrome-Chrome%20Web%20Store-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" height="40"></a>
  <a href="https://addons.mozilla.org/en-US/firefox/addon/figcraft-snapshot/"><img alt="Add to Firefox from Firefox Add-ons" src="https://img.shields.io/badge/Add%20to%20Firefox-Firefox%20Add--ons-FF7139?style=for-the-badge&logo=firefox&logoColor=white" height="40"></a>
</p>

<br>

<p align="center">
  <img src=".github/assets/demo.png" width="100%" alt="Left: the picker highlighting a pricing card on a web page, with its keyboard hints at the bottom. Right: the same card pasted into FigCraft, next to its layer tree of auto layout frames, text and vectors.">
</p>

<br>

<table>
  <tr>
    <td width="25%" valign="top">
      <h3>🧱 Real layers</h3>
      Frames, text, vectors and images you can edit, not a screenshot. The paste is a <code>.fig</code> file that FigCraft imports with its own reader.
    </td>
    <td width="25%" valign="top">
      <h3>📐 Layout that survives</h3>
      Flexbox and CSS grid paste as auto layout with their padding, gaps and alignment. Absolutely positioned elements stay absolute.
    </td>
    <td width="25%" valign="top">
      <h3>🎯 Pick precisely</h3>
      Hover to highlight, then walk the DOM with the arrow keys: parent, first child, previous and next sibling. Or take the whole page in one go.
    </td>
    <td width="25%" valign="top">
      <h3>🔒 Nothing runs until you ask</h3>
      No content scripts on page load, no remote code, no tracking, nothing sent anywhere. The extension acts only on the tab you click it on, and asks for more access only when a copy or agents need it.
    </td>
  </tr>
</table>

<br>

## What pastes

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Layout</h3>
      <code>display: flex</code> becomes horizontal or vertical auto layout, with padding, gap, alignment and wrap. <code>display: grid</code> becomes a grid auto layout: tracks in pixels, children in their cells with their spans. Rotated elements (<code>transform: rotate()</code>, <code>rotate</code>) paste rotated, absolute where they're drawn. Absolutely and fixed positioned elements stay absolute, ordered by <code>z-index</code> among their siblings, and fixed ones move up to where they paint. Everything else keeps its measured position. Clipping (<code>overflow</code>), border radius and pixel <code>min-</code>/<code>max-width</code> and <code>-height</code> carry over.
    </td>
    <td width="50%" valign="top">
      <h3>Paints</h3>
      Background colours, linear, radial and conic gradients, box shadows, blurs (<code>filter</code>, <code>backdrop-filter</code>), background images (cover, contain, tiled), borders per side (dashed and dotted too), outlines, opacity and blend modes. Colours in any CSS syntax the browser understands, <code>oklch()</code> and <code>color()</code> included. A shadow that only spreads (<code>inset 0 0 0 1px</code>, Tailwind's <code>ring-*</code>) pastes as a stroke, icons drawn with <code>mask-image</code> paste as their shape, <code>clip-path</code> shapes (circle, ellipse, inset, polygon, path) and gradient <code>mask-image</code> fades paste as masks.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Text</h3>
      Text layers with the page's font family, weight, size, line height, letter spacing, decoration, case and colour, mixed styles inside one paragraph, links (<code>&lt;a href&gt;</code>) on the text they cover, preformatted whitespace, and list markers drawn outside their items. Text the page hides on purpose (screen-reader-only boxes, off-screen indents) stays out.
    </td>
    <td width="50%" valign="top">
      <h3>SVGs and images</h3>
      Inline SVGs and <code>&lt;img&gt;</code> SVGs become editable vector networks: paths, rects, circles, ellipses, lines, polygons and groups, with their fills, strokes and gradients. What a vector network can't hold (text, filters, masks, patterns) rasterizes the whole SVG instead. Images, canvases and videos paste as image fills at their <code>object-fit</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Iframes</h3>
      Same-site iframes are read directly. Iframes from other sites are read by the extension's own script inside them, once you allow it, and their layers never pass through the embedding page. A frame that scrolls is captured whole, grown to the height of its content.
    </td>
    <td width="50%" valign="top">
      <h3>Whole pages</h3>
      <kbd>⌘</kbd> <kbd>↵</kbd> (<kbd>Ctrl</kbd> <kbd>↵</kbd> elsewhere) captures the whole page. It scrolls through first, so content that only loads or animates in on scroll is there when it's read.<br><br>
      <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>↵</kbd> (<kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>↵</kbd> elsewhere) copies the whole site: the page you're on, then every page on the same origin it links to, up to 50, side by side in FigCraft.
    </td>
  </tr>
</table>

## Install

**Chrome, Edge, Brave, Arc and other Chromium browsers**

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/figcraft-snapshot/ceccdbmgbhehpcnkmnkgaccibcdefhei), then pin it to the toolbar so it's one click away. Store installs update on their own.

<details>
<summary>Or load a release by hand</summary>

1. Download `figcraft-snapshot-<version>-chrome.zip` from the [latest release](https://github.com/joaosantos99/figcraft-snapshot/releases/latest) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unzipped folder.

</details>

**Firefox**

Install it from [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/figcraft-snapshot/). Store installs update on their own.

<details>
<summary>Or load a release by hand</summary>

1. Download `figcraft-snapshot-<version>-firefox.zip` from the [latest release](https://github.com/joaosantos99/figcraft-snapshot/releases/latest).
2. Open `about:debugging#/runtime/this-firefox` and click **Load Temporary Add-on…**.
3. Choose the zip. Firefox removes temporary add-ons when it restarts. Or build it yourself: see [Development](#development).

</details>

**Safari**

Safari only runs extensions that ship inside an app from the App Store, and FigCraft Snapshot isn't there yet. To try it now, build it yourself and add it from Safari's **Develop** menu — see [Development](#development) and [AGENTS.md](AGENTS.md#safari).

### Browser support

| Browser | Version | Not available |
| --- | --- | --- |
| Chrome, Edge, Brave, Arc, Vivaldi and other Chromium browsers | Current | — |
| Firefox | 140 or later | — |
| Safari (macOS) | 17.4 or later | AI agents. Iframes from other sites only once you allow other websites in Safari Settings → Extensions → FigCraft Snapshot → Edit Websites: the **Allow** button can't ask there |

## Use it

1. Open the page you want and click the toolbar icon, or press <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>S</kbd>.
2. Hover an element. The picker outlines it and names it.
3. Fine-tune with the arrow keys if the hover didn't land where you want.
4. Press <kbd>Enter</kbd> or click to capture it.
5. Switch to [FigCraft](https://getartcraft.com/apps/figcraft) and paste with <kbd>⌘</kbd> <kbd>V</kbd> (<kbd>Ctrl</kbd> <kbd>V</kbd> elsewhere).

| Key | What it does |
| --- | --- |
| <kbd>↑</kbd> | Parent element. From the top of the page, the whole page; inside an iframe, back out to it |
| <kbd>↓</kbd> | First child. On an iframe, step inside it |
| <kbd>←</kbd> <kbd>→</kbd> | Previous and next sibling |
| <kbd>Enter</kbd> or click | Capture the outlined element |
| <kbd>⌘</kbd> <kbd>↵</kbd> / <kbd>Ctrl</kbd> <kbd>↵</kbd> | Capture the whole page |
| <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>↵</kbd> / <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>↵</kbd> | Copy the whole site, up to 50 pages (<kbd>Esc</kbd> stops it and keeps what it has) |
| <kbd>Esc</kbd> | Cancel |
| <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>S</kbd> | Open or close the picker (change it at `chrome://extensions/shortcuts`, or in Firefox at `about:addons` → ⚙ → **Manage Extension Shortcuts**) |

While it captures, the bar at the bottom of the page says what's happening. When it's done, it tells you what it left out, if anything: one kind by name, several as a count.

On a Figma file or in Paper's editor, the bar first offers the whole canvas: <kbd>Enter</kbd> copies every layer on the Figma page (through Figma's own copy), or, in Paper, every frame beside the one you hover. <kbd>Esc</kbd> goes back to picking.

## AI agents (MCP)

AI agents such as Claude Code can capture pages from your browser through an MCP server. It's off until you turn it on.

1. From a clone of this repository, install the agent: `bun run agent:install -- --chrome-extension-id <id>` (the options page shows the command with your id; Firefox needs no id). It copies a single binary to `~/.figcraft-snapshot/bin` and registers it with your browsers.
2. Open the extension's options and turn on **Let AI agents capture pages**. The toolbar icon shows **MCP** while agents can reach it.
3. Add it to Claude Code: `claude mcp add figcraft-snapshot -- ~/.figcraft-snapshot/bin/figcraft-snapshot-agent`

| Tool | What it does |
| --- | --- |
| `list_tabs` | The open tabs: id, title, URL |
| `capture` | An element by CSS selector, or the whole page, in a tab (or a URL it opens and closes) |
| `capture_site` | The whole site from a tab, up to 50 pages |
| `capture_canvas` | Every frame of a canvas drawn as HTML (Paper), from one frame's selector |

Each capture is saved as a `.fig` file, in a `figcraft-snapshot` folder in your system's temp folder unless the agent passes a `path`, and the tool returns where. Open the file in FigCraft, or let an agent that also drives FigCraft add its layers to the file you have open. Captures of tabs in the background run slower, since the browser throttles their timers. macOS and Linux, in Chrome, Chromium, Brave, Edge, Vivaldi, Arc and Firefox; not Safari or Windows yet.

## Permissions and privacy

| Permission | Why |
| --- | --- |
| `activeTab` | Run the picker on the tab you clicked the icon on (or pressed the shortcut in), and only then |
| `scripting` | Inject the picker into that tab |
| `<all_urls>` (optional) | Read iframes from other sites. Asked for only when a capture meets one, through an **Allow** button on the picker's bar. Without it, the copy goes ahead without those iframes. Agent access asks for it too, to capture any tab |
| `nativeMessaging` (optional) | Talk to the agent binary on your computer. Asked for only when you turn on agent access in the options |

The extension has no background activity on the pages you visit and sends nothing anywhere: a snapshot goes from the page to your clipboard and nowhere else. It downloads only what the page itself shows, usually straight from the browser's cache: the page's images and SVGs, without your cookies, and leaving out cross-origin images the browser won't let it read. A site copy also loads each page of the site, and downloads the ones that refuse to be shown in a frame. With agent access on, agents you've connected can list your tabs and capture any page you can open, signed in as you; captures go to files on your computer through the agent binary, never over the network.

## Troubleshooting

**The picker doesn't open.** Some pages can't be scripted at all: the browser's own pages (`chrome://`, `about:`, the new tab page, `about:blank`) and the extension stores. Elsewhere, the extension's service worker console (`chrome://extensions` → **Inspect views**) says why.

**The paste does nothing, or pastes an image.** Paste with <kbd>⌘</kbd> <kbd>V</kbd> in [FigCraft](https://getartcraft.com/apps/figcraft) after the bar says the copy is done. If you copied anything else in between, copy again: only the last thing on the clipboard pastes.

**A site copy says "press Enter to copy".** The browser stopped the clipboard write because the page lost focus while the copy ran. Press <kbd>Enter</kbd> on the page to put the pages on the clipboard, or <kbd>Esc</kbd> to drop them.

**A Figma canvas copy says to press ⌘A then ⌘C.** Figma doesn't let the extension run its copy on view-only files, and sometimes elsewhere. Select everything and copy in Figma yourself, then paste in FigCraft.

**Iframes are missing.** Iframes from other sites need the optional permission: click **Allow** on the picker's bar and copy again. On Safari, allow other websites in Safari Settings instead (see [Browser support](#browser-support)).

**Something pastes wrong.** Check [Known limits](#known-limits) first. If it isn't there, [open an issue](https://github.com/joaosantos99/figcraft-snapshot/issues/new/choose) with the page's address and what you picked. A debug build (`bun run build:debug`) shows each step of a copy and can put a report on the clipboard to attach.

## Known limits

The main ones:

- Of `filter`, only `blur()` and `drop-shadow()` paste; colour filters (`grayscale()`, `brightness()`…) don't.
- Skewed elements, and rotated ones that are also flipped or scaled unevenly, paste straight, at the box around them.
- `row-reverse` and `column-reverse` paste forward, and `fr` grid tracks paste at their measured pixel size.
- `::before` and `::after` paste only as absolutely positioned boxes (badges, dots), without their text.
- `<textarea>` text and WebGL canvases are left out.
- Of several <code>mask-image</code> layers (gradient borders drawn with <code>mask-composite</code>), none paste.
- A site copy stops at 50 pages, and leaves out other sites' iframes on every page but the one you started on. Its pages run inside a frame, which the odd page notices; pages that refuse to be framed run from `srcdoc`, so scripts reading `location` see `about:srcdoc`.

The full list is in [AGENTS.md](AGENTS.md#known-limits). If a page pastes wrong and it isn't there, please [open an issue](https://github.com/joaosantos99/figcraft-snapshot/issues/new/choose).

## How it works

```
page DOM ──► capture ──► layer tree ──► .fig file ──► clipboard ──► FigCraft
            src/capture    SnapNode       src/fig      src/clipboard   ⌘V
```

1. **Capture** walks the picked element with the browser's computed styles and layout boxes, and turns it into a tree of `SnapNode`s: frames, text, vectors and images, each with its paints, layout and position.
2. **Build** writes that tree as a `.fig` file the way FigCraft's importer reads it: kiwi-encoded node changes in `canvas.fig`, images stored by their SHA-1, and SVG shapes as vector network blobs, all in a zip.
3. **Clipboard** puts the file on the clipboard as HTML, base64 between `(figma)` and `(/figma)` markers. That's the first thing FigCraft looks for on paste, so it imports real layers instead of an image.

Every change to the output is checked by importing it with FigCraft's own Rust code. [AGENTS.md](AGENTS.md) has the details: the file format, how FigCraft pastes, and how to test in a real browser.

## Development

You need [bun](https://bun.sh) 1.3 or later.

```sh
git clone https://github.com/joaosantos99/figcraft-snapshot
cd figcraft-snapshot
bun install          # also generates WXT's types in .wxt/
bun run dev          # Chrome with the extension loaded, on FigCraft's page
bun run dev:firefox  # the same in Firefox
```

```sh
bun run build        # .output/chrome-mv3, ready for Load unpacked
bun run zip          # the store zip (zip:firefox for Firefox)
bun run build:safari # .output/safari-mv3, for Safari's Develop ▸ Add Temporary Extension
bun run build:debug  # with a debug panel on the page; build:firefox:debug, build:safari:debug, dev:debug, dev:firefox:debug too
bun run safari       # once: the same, wrapped as a Swift Xcode project in safari/ (macOS only, gitignored)
bun run agent:build  # the agent binary, .output/agent/figcraft-snapshot-agent
bun run compile      # type check
bun run test         # vitest
bun run test:figcraft # imports fixture .fig files with FigCraft's own Rust code (needs rustc 1.95 or later)
bun run check        # lint and format check
```

Run `bun run test:figcraft` after any change to what's written to the `.fig` file: it's the only check that FigCraft reads it the way it's meant to.

Built with [WXT](https://wxt.dev), TypeScript and [Effect](https://effect.website), tested with Vitest and happy-dom, linted with [Ultracite](https://ultracite.ai). Versions, the [changelog](CHANGELOG.md) and GitHub releases come from Conventional Commits through release-please.

New contributors and AI agents: start with [CONTRIBUTING.md](CONTRIBUTING.md), then [AGENTS.md](AGENTS.md). Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md). Questions go to [Discussions](https://github.com/joaosantos99/figcraft-snapshot/discussions), security issues to the [security policy](SECURITY.md).

## Contributors

Thanks to everyone who has made FigCraft Snapshot better.

<a href="https://github.com/joaosantos99/figcraft-snapshot/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=joaosantos99/figcraft-snapshot" alt="Contributors">
</a>

## Star history

<a href="https://www.star-history.com/#joaosantos99/figcraft-snapshot&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=joaosantos99/figcraft-snapshot&type=Date&theme=dark">
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=joaosantos99/figcraft-snapshot&type=Date">
    <img alt="Star history of joaosantos99/figcraft-snapshot" src="https://api.star-history.com/svg?repos=joaosantos99/figcraft-snapshot&type=Date">
  </picture>
</a>

## Credits

- [FigCraft](https://github.com/storytold/figcraft) by the [ArtCraft](https://getartcraft.com/) team, the open-source design tool this pastes into. Its source is the reference for the `.fig` format written here.
- [Paper Snapshot](https://paper.design/snapshot-extension), which inspired the idea.

## License

[MIT](LICENSE) © 2026 João Santos

/**
 * FigCraft pastes design layers from clipboard HTML that holds a base64 `.fig` canvas between
 * these markers (`CLIP_OPEN` / `CLIP_CLOSE` in figcraft's `crates/engine/src/cmd/edit/clipboard.rs`).
 */
export const CLIP_OPEN = "(figma)";
export const CLIP_CLOSE = "(/figma)";

/**
 * Clipboard `text/html` carrying a `.fig` canvas for FigCraft to paste.
 *
 * @param canvas - the `.fig` file's bytes in base64
 * @returns the HTML to write as `text/html`
 */
export const designClipboardHtml = (canvas: string) =>
  `<meta charset="utf-8"><span data-buffer="<!--${CLIP_OPEN}${canvas}${CLIP_CLOSE}-->"></span>`;

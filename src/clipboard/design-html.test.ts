import { describe, expect, it } from "@effect/vitest";

import {
  CLIP_CLOSE,
  CLIP_OPEN,
  designClipboardHtml,
} from "@/src/clipboard/design-html";

// Mirrors figcraft's `design_clipboard_buffer`: the bytes between the first open marker and the
// close marker after it.
const readCanvas = (html: string) => {
  const start = html.indexOf(CLIP_OPEN);
  const from = start + CLIP_OPEN.length;
  const end = start === -1 ? -1 : html.indexOf(CLIP_CLOSE, from);

  return end === -1 ? undefined : html.slice(from, end);
};

describe(designClipboardHtml, () => {
  it("wraps the canvas so figcraft's reader finds it", () => {
    // GIVEN a base64 canvas
    const canvas = "ZmlnLWtpd2k=";

    // WHEN wrapping it as clipboard HTML
    const html = designClipboardHtml(canvas);

    // THEN figcraft's reader gets the same canvas back
    expect(readCanvas(html)).toBe(canvas);
  });
});

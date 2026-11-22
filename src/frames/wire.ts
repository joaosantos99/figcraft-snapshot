import type { FramePage } from "@/src/capture/walk";
import { toBase64 } from "@/src/clipboard/base64";

/** A `FramePage` as extension messages carry it: JSON, with image bytes as base64. */
export interface WirePage {
  readonly root: FramePage["root"];
  /** How far the page's content reaches, to grow the iframe's layer to all of it. */
  readonly content: FramePage["content"];
  readonly images: readonly { readonly hex: string; readonly base64: string }[];
  readonly warnings: readonly string[];
}

export const toWire = (page: FramePage): WirePage => ({
  root: page.root,
  content: page.content,
  images: page.images.map(({ hex, bytes }) => ({
    hex,
    base64: toBase64(bytes),
  })),
  warnings: page.warnings,
});

export const fromWire = (wire: WirePage): FramePage => ({
  root: wire.root,
  content: wire.content,
  images: wire.images.map(({ hex, base64 }) => ({
    hex,
    bytes: Uint8Array.from(atob(base64), (char) => char.codePointAt(0) ?? 0),
  })),
  warnings: wire.warnings,
});

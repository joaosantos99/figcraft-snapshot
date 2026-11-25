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

/**
 * Prepares a frame's page for an extension message, which goes through JSON.
 *
 * @param page - The page a frame captured.
 * @returns The page with its image bytes as base64.
 */
export const toWire = (page: FramePage) => {
  const wire: WirePage = {
    root: page.root,
    content: page.content,
    images: page.images.map(({ hex, bytes }) => ({
      hex,
      base64: toBase64(bytes),
    })),
    warnings: page.warnings,
  };

  return wire;
};

/**
 * Turns a page received in an extension message back into the page its frame captured.
 *
 * @param wire - The page as the message carried it.
 * @returns The page with its image bytes decoded.
 */
export const fromWire = (wire: WirePage) => {
  const page: FramePage = {
    root: wire.root,
    content: wire.content,
    images: wire.images.map(({ hex, base64 }) => ({
      hex,
      bytes: Uint8Array.from(atob(base64), (char) => char.codePointAt(0) ?? 0),
    })),
    warnings: wire.warnings,
  };

  return page;
};

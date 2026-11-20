import { afterEach, describe, expect, it, vi } from "@effect/vitest";

import {
  ImageStore,
  dataUriBytes,
  isRasterImage,
  urlSource,
} from "@/src/capture/images";

/** A fetch that never answers, only rejecting when its request is aborted. */
const hangingFetch = async (
  _url: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> => {
  const { promise, reject } = Promise.withResolvers<Response>();
  init?.signal?.addEventListener("abort", () => {
    reject(init.signal?.reason);
  });
  return await promise;
};

describe(urlSource, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gives up on an image host that never answers", async () => {
    // GIVEN a host that hangs, and a 20ms timeout
    vi.stubGlobal("fetch", hangingFetch);
    const store = new ImageStore();

    // WHEN reading an image from it
    const paint = await store.paint(
      urlSource("https://slow.example/a.png", 20),
      "FILL"
    );

    // THEN the image is left out instead of holding up the capture
    expect(paint).toBeNull();
  });
});

describe(dataUriBytes, () => {
  it("decodes base64 and percent-encoded data the same way", () => {
    // GIVEN the same SVG as base64 and percent-encoded
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const base64 = `data:image/svg+xml;base64,${btoa(svg)}`;
    const percent = `data:image/svg+xml,${encodeURIComponent(svg)}`;

    // WHEN decoding both
    const decoded = [base64, percent].map((uri) =>
      new TextDecoder().decode(dataUriBytes(uri))
    );

    // THEN both are the SVG, where percent-encoding used to throw
    expect(decoded).toStrictEqual([svg, svg]);
  });

  it("keeps percent-encoded bytes that aren't UTF-8", () => {
    // GIVEN a byte that is no valid UTF-8 on its own
    const uri = "data:application/octet-stream,%FFa";

    // WHEN decoding it
    const bytes = [...dataUriBytes(uri)];

    // THEN the byte comes through as itself
    expect(bytes).toStrictEqual([0xff, 0x61]);
  });
});

describe(isRasterImage, () => {
  it("knows the formats FigCraft decodes by their first bytes", () => {
    // GIVEN the starts of a PNG, a JPEG, a GIF, a WebP and an SVG
    const files = [
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a],
      [0xff, 0xd8, 0xff, 0xe0],
      [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
      [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50],
      [...new TextEncoder().encode("<svg ")],
    ].map((bytes) => new Uint8Array(bytes));

    // WHEN checking each
    const raster = files.map(isRasterImage);

    // THEN only the SVG needs redrawing
    expect(raster).toStrictEqual([true, true, true, true, false]);
  });
});

import { afterEach, describe, expect, it, vi } from "@effect/vitest";

import { ImageStore, urlSource } from "@/src/capture/images";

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

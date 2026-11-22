import { describe, expect, it } from "@effect/vitest";

import { snapNode } from "@/src/capture/model";
import { isFrameRequest } from "@/src/frames/protocol";
import { fromWire, toWire } from "@/src/frames/wire";
import type { WirePage } from "@/src/frames/wire";

describe("frame pages over extension messages", () => {
  it("survive a JSON round trip, images included", () => {
    // GIVEN a frame's page with an image of every byte value
    const page = {
      root: snapNode({ name: "Embedded site", w: 300, h: 200 }),
      content: { w: 300, h: 2000 },
      images: [
        { hex: "ab", bytes: Uint8Array.from({ length: 256 }, (_, i) => i) },
      ],
      warnings: [
        "an image was left out (cross-origin without CORS, or too slow)",
      ],
    };

    // WHEN sending it as a message would: to the wire, through JSON, and back
    // Extension messages go through JSON, which structuredClone wouldn't reproduce: it keeps bytes.
    // oxlint-disable-next-line unicorn/prefer-structured-clone, typescript/no-unsafe-assignment
    const json: WirePage = JSON.parse(JSON.stringify(toWire(page)));
    const received = fromWire(json);

    // THEN it is the same page
    expect(received).toStrictEqual(page);
  });
});

describe(isFrameRequest, () => {
  it("only takes the extension's own requests", () => {
    // GIVEN a request, a message from the page with another source, and a malformed one
    const messages = [
      {
        source: "figcraft-snapshot:capture-frame",
        kind: "pick",
        id: "f00d",
        to: 0,
      },
      { source: "some-widget", kind: "pick", id: "f00d", to: 0 },
      {
        source: "figcraft-snapshot:capture-frame",
        kind: "pick",
        id: 42,
        to: 0,
      },
    ];

    // WHEN checking each
    const requests = messages.map(isFrameRequest);

    // THEN only the first is one
    expect(requests).toStrictEqual([true, false, false]);
  });
});

import { describe, expect, it } from "@effect/vitest";

import { encodeCanvas } from "@/src/fig/canvas";

const inflateRaw = async (bytes: Uint8Array) => {
  const stream = new Blob([new Uint8Array(bytes)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));

  return new Uint8Array(await new Response(stream).arrayBuffer());
};

// The length-prefixed chunks after the 12-byte header.
const chunks = (canvas: Uint8Array) => {
  const view = new DataView(canvas.buffer);
  const out: Uint8Array[] = [];

  for (let at = 12; at < canvas.length;) {
    const length = view.getUint32(at, true);
    out.push(canvas.subarray(at + 4, at + 4 + length));
    at += 4 + length;
  }

  return out;
};

describe(encodeCanvas, () => {
  it("writes the fig-kiwi header, then the schema and message deflated", async () => {
    // GIVEN a schema and a message
    const schema = new Uint8Array([1, 2, 3]);
    const message = new Uint8Array([4, 5, 6, 7]);

    // WHEN framing them as canvas.fig
    const canvas = await encodeCanvas(schema, message);

    // THEN the header is magic + version 101, and the chunks inflate back to the inputs
    const inflated = await Promise.all(chunks(canvas).map(inflateRaw));
    expect({
      magic: new TextDecoder().decode(canvas.subarray(0, 8)),
      version: new DataView(canvas.buffer).getUint32(8, true),
      chunks: inflated.map((chunk) => [...chunk]),
    }).toStrictEqual({
      magic: "fig-kiwi",
      version: 101,
      chunks: [
        [1, 2, 3],
        [4, 5, 6, 7],
      ],
    });
  });
});

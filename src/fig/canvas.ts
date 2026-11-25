const MAGIC = "fig-kiwi";
const VERSION = 101;

/**
 * `bytes` compressed as raw deflate (no zlib header), as `.fig` chunks are.
 *
 * @param bytes - the bytes to compress
 * @returns the deflated bytes
 */
export const deflateRaw = async (bytes: Uint8Array) => {
  const stream = new Blob([new Uint8Array(bytes)])
    .stream()
    .pipeThrough(new CompressionStream("deflate-raw"));

  return new Uint8Array(await new Response(stream).arrayBuffer());
};

/**
 * `canvas.fig`: the `fig-kiwi` magic and a little-endian u32 version, then the binary schema and
 * the message, each raw-deflated behind its little-endian u32 length.
 *
 * @param schema - the binary schema
 * @param message - the encoded message
 * @returns the `canvas.fig` bytes
 */
export const encodeCanvas = async (schema: Uint8Array, message: Uint8Array) => {
  const [deflatedSchema, deflatedMessage] = await Promise.all([
    deflateRaw(schema),
    deflateRaw(message),
  ]);

  const canvas = new Uint8Array(
    12 + 4 + deflatedSchema.length + 4 + deflatedMessage.length
  );

  const view = new DataView(canvas.buffer);
  canvas.set(new TextEncoder().encode(MAGIC), 0);
  view.setUint32(8, VERSION, true);
  let at = 12;

  for (const chunk of [deflatedSchema, deflatedMessage]) {
    view.setUint32(at, chunk.length, true);
    canvas.set(chunk, at + 4);
    at += 4 + chunk.length;
  }

  return canvas;
};

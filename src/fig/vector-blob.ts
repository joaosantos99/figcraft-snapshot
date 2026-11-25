import type { VectorNetwork } from "@/src/capture/model";

/**
 * The bytes of `vectorData.vectorNetworkBlob`: the editable form of a vector layer, read by
 * FigCraft's importer (`crates/format/src/fig/network.rs`). Little-endian throughout: u32 counts
 * of vertices, segments and regions; each vertex a style id (0: the layer's own) and its position
 * (f32 x, y); each segment a style id (0), its start vertex and tangent, then its end vertex and
 * tangent; each region its style id (0) shifted left once with the winding rule in the low bit
 * (set: non-zero), a loop count, and per loop a segment count and the segment indices. Positions
 * are in the space of `vectorData.normalizedSize`.
 *
 * @param network - the vertices, segments and regions of a vector layer
 * @returns the blob's bytes
 */
export const encodeNetwork = (network: VectorNetwork) => {
  let size = 12;

  for (const region of network.regions) {
    size += 8;

    for (const loop of region.loops) {
      size += 4 + loop.length * 4;
    }
  }

  const out = new Uint8Array(
    size + network.vertices.length * 12 + network.segments.length * 28
  );

  const view = new DataView(out.buffer);
  let at = 0;

  const u32 = (value: number) => {
    view.setUint32(at, value, true);
    at += 4;
  };

  const f32 = (value: number) => {
    view.setFloat32(at, value, true);
    at += 4;
  };

  u32(network.vertices.length);
  u32(network.segments.length);
  u32(network.regions.length);

  for (const vertex of network.vertices) {
    u32(0);
    f32(vertex.x);
    f32(vertex.y);
  }

  for (const segment of network.segments) {
    u32(0);
    u32(segment.a);
    f32(segment.ta[0]);
    f32(segment.ta[1]);
    u32(segment.b);
    f32(segment.tb[0]);
    f32(segment.tb[1]);
  }

  for (const region of network.regions) {
    u32(region.nonZero ? 1 : 0);
    u32(region.loops.length);

    for (const loop of region.loops) {
      u32(loop.length);

      for (const index of loop) {
        u32(index);
      }
    }
  }

  return out;
};

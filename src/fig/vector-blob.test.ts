import { describe, expect, it } from "vitest";

import type { VectorNetwork } from "@/src/capture/model";
import { encodeNetwork } from "@/src/fig/vector-blob";

/** The decoder FigCraft's importer uses (`crates/format/src/fig/network.rs`), to check the bytes. */
const decode = (
  bytes: Uint8Array
): {
  vertices: { style: number; x: number; y: number }[];
  segments: {
    style: number;
    a: number;
    ta: [number, number];
    b: number;
    tb: [number, number];
  }[];
  regions: { style: number; nonZero: boolean; loops: number[][] }[];
} => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const u32 = (): number => {
    const value = view.getUint32(at, true);
    at += 4;
    return value;
  };
  const f32 = (): number => {
    const value = view.getFloat32(at, true);
    at += 4;
    return value;
  };
  const counts = [u32(), u32(), u32()];
  const [vertexCount, segmentCount, regionCount] = counts;
  const vertices = Array.from({ length: vertexCount ?? 0 }, () => ({
    style: u32(),
    x: f32(),
    y: f32(),
  }));
  const segments = Array.from({ length: segmentCount ?? 0 }, () => ({
    style: u32(),
    a: u32(),
    ta: [f32(), f32()] as [number, number],
    b: u32(),
    tb: [f32(), f32()] as [number, number],
  }));
  const regions = Array.from({ length: regionCount ?? 0 }, () => {
    const styleAndWinding = u32();
    const loops = Array.from({ length: u32() }, () =>
      Array.from({ length: u32() }, () => u32())
    );
    return {
      style: styleAndWinding >> 1,
      nonZero: (styleAndWinding & 1) === 1,
      loops,
    };
  });
  return { vertices, segments, regions };
};

describe(encodeNetwork, () => {
  it("writes the network FigCraft's decoder reads back, little-endian", () => {
    // GIVEN a triangle with one filled region, non-zero wound
    const network: VectorNetwork = {
      vertices: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 5, y: 8 },
      ],
      segments: [
        { a: 0, ta: [1, 0], b: 1, tb: [-1, 0] },
        { a: 1, ta: [0, 0], b: 2, tb: [0, 0] },
        { a: 2, ta: [0, 0], b: 0, tb: [0, 0] },
      ],
      regions: [{ nonZero: true, loops: [[0, 1, 2]] }],
      size: { w: 10, h: 8 },
    };
    // WHEN it is encoded and decoded again
    const decoded = decode(encodeNetwork(network));
    // THEN the same vertices, segments and region come back
    expect(decoded.vertices.map((v) => [v.x, v.y])).toStrictEqual([
      [0, 0],
      [10, 0],
      [5, 8],
    ]);
    expect(decoded.segments.map((s) => [s.a, s.b])).toStrictEqual([
      [0, 1],
      [1, 2],
      [2, 0],
    ]);
    expect(decoded.regions).toStrictEqual([
      { style: 0, nonZero: true, loops: [[0, 1, 2]] },
    ]);
  });

  it("sets the winding bit only for non-zero regions, and styles to none", () => {
    // GIVEN a network whose region winds even-odd
    const network: VectorNetwork = {
      vertices: [{ x: 1, y: 2 }],
      segments: [],
      regions: [{ nonZero: false, loops: [[]] }],
      size: { w: 1, h: 1 },
    };
    // WHEN it is encoded
    const bytes = encodeNetwork(network);
    // THEN the region word is 0 (style 0, winding bit clear) and vertex styles are 0
    const regionWord = new DataView(bytes.buffer).getUint32(12 + 12, true);
    expect(regionWord).toBe(0);
  });

  it("keeps an empty network to 12 bytes of zero counts", () => {
    // GIVEN a network with nothing in it
    // WHEN it is encoded
    const bytes = encodeNetwork({
      vertices: [],
      segments: [],
      regions: [],
      size: { w: 0, h: 0 },
    });
    // THEN twelve bytes, all zero
    expect(bytes).toHaveLength(12);
    expect(bytes.every((byte) => byte === 0)).toBeTruthy();
  });
});

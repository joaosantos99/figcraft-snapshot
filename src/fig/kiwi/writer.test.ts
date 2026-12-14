import { describe, expect, it } from "@effect/vitest";

import { ByteWriter } from "@/src/fig/kiwi/writer";

const written = (write: (writer: ByteWriter) => void) => {
  const writer = new ByteWriter();
  write(writer);

  return [...writer.finish()];
};

describe(ByteWriter, () => {
  it("writes unsigned varints seven bits at a time, low bits first", () => {
    // GIVEN a number that needs two bytes
    const value = 300;

    // WHEN writing it as a varuint
    const bytes = written((writer) => {
      writer.varUInt(value);
    });

    // THEN the first byte has the continuation bit set
    expect(bytes).toStrictEqual([0xac, 0x02]);
  });

  it("zigzags signed varints so small negatives stay short", () => {
    // GIVEN -1, 1 and -2
    const values = [-1, 1, -2];

    // WHEN writing each as a varint
    const bytes = values.map((value) =>
      written((writer) => {
        writer.varInt(value);
      })
    );

    // THEN they map to 1, 2 and 3
    expect(bytes).toStrictEqual([[1], [2], [3]]);
  });

  it("writes zero and NaN floats as a single zero byte, infinity as its own value", () => {
    // GIVEN zero and NaN, which are no value, and infinity, which is
    const values = [0, Number.NaN, Number.POSITIVE_INFINITY];

    // WHEN writing each as a float
    const bytes = values.map((value) =>
      written((writer) => {
        writer.varFloat(value);
      })
    );

    // THEN zero and NaN are one zero byte, and infinity's bits rotate like any other float
    // (its float32 bits are 0x7f800000, which rotates to a first byte of 0xff)
    expect(bytes).toStrictEqual([[0], [0], [0xff, 0, 0, 0]]);
  });

  it("writes other floats with their bits rotated right by 23", () => {
    // GIVEN 1.0, whose float32 bits are 0x3f800000
    const value = 1;

    // WHEN writing it as a float
    const bytes = written((writer) => {
      writer.varFloat(value);
    });

    // THEN the exponent comes first: 0x0000007f, little-endian
    expect(bytes).toStrictEqual([0x7f, 0, 0, 0]);
  });

  it("writes strings as NUL-terminated UTF-8 without inner NULs", () => {
    // GIVEN a string with a non-ASCII letter and a NUL inside
    const value = "hé\0x";

    // WHEN writing it
    const bytes = written((writer) => {
      writer.string(value);
    });

    // THEN the NUL is dropped and one ends the string
    expect(bytes).toStrictEqual([0x68, 0xc3, 0xa9, 0x78, 0]);
  });

  it("keeps every byte as it grows past its first buffer", () => {
    // GIVEN more bytes than the writer starts with room for, in pieces of every kind
    const blob = Uint8Array.from({ length: 3000 }, (_, i) => i % 251);

    // WHEN writing a byte, the blob, a varuint, a float and a string
    const bytes = written((writer) => {
      writer.byte(7);
      writer.bytes(blob);
      writer.varUInt(300);
      writer.varFloat(1);
      writer.string("hi");
    });

    // THEN they come out in order, none lost where the buffer grew
    expect(bytes).toStrictEqual([
      7,
      ...blob,
      0xac,
      0x02,
      0x7f,
      0,
      0,
      0,
      0x68,
      0x69,
      0,
    ]);
  });

  it("hands back bytes that later writes don't change", () => {
    // GIVEN a writer with one byte, and what it has so far
    const writer = new ByteWriter();
    writer.byte(1);
    const first = writer.finish();

    // WHEN writing another byte
    writer.byte(2);

    // THEN the first result still holds only the first byte
    expect([[...first], [...writer.finish()]]).toStrictEqual([[1], [1, 2]]);
  });
});

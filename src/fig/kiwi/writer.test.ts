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

  it("writes zero and non-finite floats as a single zero byte", () => {
    // GIVEN zero, NaN and infinity
    const values = [0, Number.NaN, Number.POSITIVE_INFINITY];

    // WHEN writing each as a float
    const bytes = values.map((value) =>
      written((writer) => {
        writer.varFloat(value);
      })
    );

    // THEN each is one zero byte
    expect(bytes).toStrictEqual([[0], [0], [0]]);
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
});

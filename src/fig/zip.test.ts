import { describe, expect, it } from "@effect/vitest";

import { crc32, storedZip } from "@/src/fig/zip";

const text = (value: string) => new TextEncoder().encode(value);

describe(crc32, () => {
  it("matches the standard check value", () => {
    // GIVEN the CRC-32 check input
    const bytes = text("123456789");

    // WHEN computing its CRC
    const crc = crc32(bytes);

    // THEN it is the published check value
    expect(crc).toBe(0xcb_f4_39_26);
  });
});

describe(storedZip, () => {
  it("stores each entry uncompressed behind a local header", () => {
    // GIVEN one small entry
    const data = text("hi");

    // WHEN zipping it
    const zip = storedZip([["a.txt", data]]);
    const view = new DataView(zip.buffer);

    // THEN the local header comes first, the data follows its name, and the end record counts it
    expect({
      local: view.getUint32(0, true),
      method: view.getUint16(8, true),
      crc: view.getUint32(14, true),
      data: new TextDecoder().decode(zip.subarray(30 + 5, 30 + 5 + 2)),
      end: view.getUint32(zip.length - 22, true),
      entries: view.getUint16(zip.length - 22 + 10, true),
    }).toStrictEqual({
      local: 0x04_03_4b_50,
      method: 0,
      crc: crc32(data),
      data: "hi",
      end: 0x06_05_4b_50,
      entries: 1,
    });
  });

  it("names the compression method in the central directory's method field", () => {
    // GIVEN one small entry
    const data = text("hi");

    // WHEN zipping it
    const zip = storedZip([["a.txt", data]]);
    const view = new DataView(zip.buffer);

    // THEN the central header says stored in the method field (10), not in the mod time (12)
    const central = zip.length - 22 - 46 - 5;
    expect(view.getUint32(central, true)).toBe(0x02_01_4b_50);
    expect(view.getUint16(central + 10, true)).toBe(0);
    expect(view.getUint16(central + 12, true)).toBe(0);
  });
});

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);

  for (let n = 0; n < 256; n += 1) {
    let c = n;

    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) === 1 ? 0xed_b8_83_20 ^ (c >>> 1) : c >>> 1;
    }

    table[n] = c >>> 0;
  }

  return table;
})();

/**
 * The zip (IEEE) CRC-32 of some bytes.
 *
 * @param bytes - the bytes to check
 * @returns the CRC as an unsigned 32-bit number
 */
export const crc32 = (bytes: Uint8Array) => {
  let c = 0xff_ff_ff_ff;

  // oxlint-disable-next-line typescript/prefer-for-of -- a typed array's iterator is three times slower than indexing it, over every byte of every image
  for (let at = 0; at < bytes.length; at += 1) {
    c = (CRC_TABLE[(c ^ (bytes[at] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  }

  return (c ^ 0xff_ff_ff_ff) >>> 0;
};

/** A file in a zip: its path and its bytes. */
export type ZipEntry = readonly [name: string, data: Uint8Array];

const STORED = 0;
const VERSION = 20;

const EARLIEST_DOS_DATE = 0x21;

const localHeader = (name: Uint8Array, data: Uint8Array, crc: number) => {
  const header = new Uint8Array(30 + name.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x04_03_4b_50, true);
  view.setUint16(4, VERSION, true);
  view.setUint16(8, STORED, true);
  view.setUint16(12, EARLIEST_DOS_DATE, true);
  view.setUint32(14, crc, true);
  view.setUint32(18, data.length, true);
  view.setUint32(22, data.length, true);
  view.setUint16(26, name.length, true);
  header.set(name, 30);

  return header;
};

const centralHeader = (
  name: Uint8Array,
  data: Uint8Array,
  crc: number,
  offset: number
) => {
  const header = new Uint8Array(46 + name.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x02_01_4b_50, true);
  view.setUint16(4, VERSION, true);
  view.setUint16(6, VERSION, true);
  view.setUint16(12, STORED, true);
  view.setUint16(14, EARLIEST_DOS_DATE, true);
  view.setUint32(16, crc, true);
  view.setUint32(20, data.length, true);
  view.setUint32(24, data.length, true);
  view.setUint16(28, name.length, true);
  view.setUint32(42, offset, true);
  header.set(name, 46);

  return header;
};

const concat = (parts: readonly Uint8Array[]) => {
  const out = new Uint8Array(
    parts.reduce((size, part) => size + part.length, 0)
  );

  let at = 0;

  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }

  return out;
};

/**
 * A zip of `entries`, stored uncompressed (`.fig` readers accept any method). Every entry is dated
 * 1980-01-01, the earliest DOS date, so the bytes don't depend on the clock.
 *
 * @param entries - the files, in order
 * @returns the zip's bytes
 */
export const storedZip = (entries: readonly ZipEntry[]) => {
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const [name, data] of entries) {
    const nameBytes = encoder.encode(name);
    const crc = crc32(data);
    const header = localHeader(nameBytes, data, crc);
    local.push(header, data);
    central.push(centralHeader(nameBytes, data, crc, offset));
    offset += header.length + data.length;
  }

  const centralSize = central.reduce((size, header) => size + header.length, 0);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06_05_4b_50, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(12, centralSize, true);
  view.setUint32(16, offset, true);

  return concat([...local, ...central, end]);
};

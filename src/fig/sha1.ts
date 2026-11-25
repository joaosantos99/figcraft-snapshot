const INITIAL = [
  0x67_45_23_01, 0xef_cd_ab_89, 0x98_ba_dc_fe, 0x10_32_54_76, 0xc3_d2_e1_f0,
] as const;

const rotl = (value: number, bits: number) =>
  ((value << bits) | (value >>> (32 - bits))) >>> 0;

const round = (t: number, b: number, c: number, d: number) => {
  if (t < 20) {
    return [(b & c) | (~b & d), 0x5a_82_79_99] as const;
  }

  if (t < 40) {
    return [b ^ c ^ d, 0x6e_d9_eb_a1] as const;
  }

  if (t < 60) {
    return [(b & c) | (b & d) | (c & d), 0x8f_1b_bc_dc] as const;
  }

  return [b ^ c ^ d, 0xca_62_c1_d6] as const;
};

const compress = (
  state: number[],
  block: Uint32Array,
  schedule: Uint32Array
) => {
  for (let t = 0; t < 80; t += 1) {
    schedule[t] =
      t < 16
        ? (block[t] ?? 0)
        : rotl(
            (schedule[t - 3] ?? 0) ^
              (schedule[t - 8] ?? 0) ^
              (schedule[t - 14] ?? 0) ^
              (schedule[t - 16] ?? 0),
            1
          );
  }

  let [a = 0, b = 0, c = 0, d = 0, e = 0] = state;

  for (let t = 0; t < 80; t += 1) {
    const [f, k] = round(t, b, c, d);
    const next = (rotl(a, 5) + f + e + k + (schedule[t] ?? 0)) >>> 0;
    e = d;
    d = c;
    c = rotl(b, 30);
    b = a;
    a = next;
  }

  for (const [i, value] of [a, b, c, d, e].entries()) {
    state[i] = ((state[i] ?? 0) + value) >>> 0;
  }
};

/**
 * The SHA-1 digest of `bytes`, which `.fig` files name their images by. Computed here rather than
 * with `crypto.subtle`, which pages served over plain HTTP don't have. The message is padded with a
 * 1 bit, then zeros, then its length in bits as a big-endian 64-bit number.
 *
 * @param bytes - the bytes to hash
 * @returns the 20-byte digest
 */
export const sha1 = (bytes: Uint8Array) => {
  const blockCount = Math.floor((bytes.length + 8) / 64) + 1;
  const words = new Uint32Array(blockCount * 16);

  for (const [i, byte] of bytes.entries()) {
    words[i >>> 2] = (words[i >>> 2] ?? 0) | (byte << (24 - (i % 4) * 8));
  }

  words[bytes.length >>> 2] =
    (words[bytes.length >>> 2] ?? 0) | (0x80 << (24 - (bytes.length % 4) * 8));
  const bits = bytes.length * 8;
  words[words.length - 2] = Math.floor(bits / 2 ** 32);
  words[words.length - 1] = bits >>> 0;

  const state = [...INITIAL];
  const schedule = new Uint32Array(80);

  for (let block = 0; block < blockCount; block += 1) {
    compress(state, words.subarray(block * 16, block * 16 + 16), schedule);
  }

  const digest = new Uint8Array(20);
  const view = new DataView(digest.buffer);

  for (const [i, value] of state.entries()) {
    view.setUint32(i * 4, value);
  }

  return digest;
};

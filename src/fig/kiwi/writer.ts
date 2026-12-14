const INITIAL_CAPACITY = 1024;

const UTF8 = new TextEncoder();
const FLOAT_BITS = new DataView(new ArrayBuffer(4));

/** Bytes in kiwi's wire encoding, as FigCraft's `craft_kiwi` reads them. */
export class ByteWriter {
  #bytes = new Uint8Array(INITIAL_CAPACITY);
  #length = 0;

  #reserve(count: number) {
    const needed = this.#length + count;

    if (needed <= this.#bytes.length) {
      return;
    }

    const grown = new Uint8Array(Math.max(needed, this.#bytes.length * 2));
    grown.set(this.#bytes.subarray(0, this.#length));
    this.#bytes = grown;
  }

  /**
   * One byte, its low eight bits.
   *
   * @param value - the byte
   */
  byte(value: number) {
    this.#reserve(1);
    this.#bytes[this.#length] = value & 0xff;
    this.#length += 1;
  }

  /**
   * Raw bytes, as they are.
   *
   * @param values - the bytes
   */
  bytes(values: Uint8Array) {
    this.#reserve(values.length);
    this.#bytes.set(values, this.#length);
    this.#length += values.length;
  }

  /**
   * LEB128: seven bits per byte, low bits first, the high bit set on every byte but the last.
   *
   * @param value - an unsigned 32-bit integer
   */
  varUInt(value: number) {
    let rest = value >>> 0;
    this.#reserve(5);

    while (rest > 127) {
      this.#bytes[this.#length] = (rest & 127) | 128;
      this.#length += 1;
      rest >>>= 7;
    }

    this.#bytes[this.#length] = rest;
    this.#length += 1;
  }

  /**
   * Zigzag-encoded so small negative numbers stay short.
   *
   * @param value - a signed 32-bit integer
   */
  varInt(value: number) {
    const int = value | 0;
    this.varUInt(((int << 1) ^ (int >> 31)) >>> 0);
  }

  /**
   * A float32 with its bits rotated right by 23, so the exponent comes first; zero and NaN, which
   * are no value here, are written as that single zero byte, and infinity round-trips as the
   * value the reference reader keeps for its rotated bits.
   *
   * @param value - the number, rounded to float32
   */
  varFloat(value: number) {
    const float = Math.fround(value);

    if (Number.isNaN(float)) {
      this.byte(0);

      return;
    }

    FLOAT_BITS.setFloat32(0, float, true);
    const bits = FLOAT_BITS.getUint32(0, true);
    const rotated = ((bits >>> 23) | (bits << 9)) >>> 0;

    if ((rotated & 0xff) === 0) {
      this.byte(0);

      return;
    }

    this.#reserve(4);
    this.#bytes[this.#length] = rotated & 0xff;
    this.#bytes[this.#length + 1] = (rotated >>> 8) & 0xff;
    this.#bytes[this.#length + 2] = (rotated >>> 16) & 0xff;
    this.#bytes[this.#length + 3] = rotated >>> 24;
    this.#length += 4;
  }

  /**
   * UTF-8 then a NUL terminator; NULs inside the string are dropped.
   *
   * @param value - the string
   */
  string(value: string) {
    this.bytes(
      UTF8.encode(value.includes("\0") ? value.replaceAll("\0", "") : value)
    );
    this.byte(0);
  }

  /**
   * The bytes written so far.
   *
   * @returns a copy of them
   */
  finish() {
    return this.#bytes.slice(0, this.#length);
  }
}

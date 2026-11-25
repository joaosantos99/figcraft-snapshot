/** Bytes in kiwi's wire encoding, as FigCraft's `craft_kiwi` reads them. */
export class ByteWriter {
  readonly #bytes: number[] = [];

  /**
   * One byte, its low eight bits.
   *
   * @param value - the byte
   */
  byte(value: number) {
    this.#bytes.push(value & 0xff);
  }

  /**
   * Raw bytes, as they are.
   *
   * @param values - the bytes
   */
  bytes(values: Uint8Array) {
    for (const value of values) {
      this.#bytes.push(value);
    }
  }

  /**
   * LEB128: seven bits per byte, low bits first, the high bit set on every byte but the last.
   *
   * @param value - an unsigned 32-bit integer
   */
  varUInt(value: number) {
    let rest = value >>> 0;

    for (;;) {
      const part = rest & 127;
      rest >>>= 7;

      if (rest === 0) {
        this.#bytes.push(part);

        return;
      }

      this.#bytes.push(part | 128);
    }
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
   * A float32 with its bits rotated right by 23, so the exponent comes first; a value whose first
   * byte would be 0 (zero, and non-finite values) is written as that single byte.
   *
   * @param value - the number, rounded to float32
   */
  varFloat(value: number) {
    const float = Math.fround(value);

    if (!Number.isFinite(float)) {
      this.byte(0);

      return;
    }

    const view = new DataView(new ArrayBuffer(4));
    view.setFloat32(0, float, true);
    const bits = view.getUint32(0, true);
    const rotated = ((bits >>> 23) | (bits << 9)) >>> 0;

    if ((rotated & 0xff) === 0) {
      this.byte(0);

      return;
    }

    view.setUint32(0, rotated, true);
    this.bytes(new Uint8Array(view.buffer));
  }

  /**
   * UTF-8 then a NUL terminator; NULs inside the string are dropped.
   *
   * @param value - the string
   */
  string(value: string) {
    this.bytes(new TextEncoder().encode(value.replaceAll("\0", "")));
    this.#bytes.push(0);
  }

  /**
   * The bytes written so far.
   *
   * @returns a copy of them
   */
  finish() {
    return new Uint8Array(this.#bytes);
  }
}

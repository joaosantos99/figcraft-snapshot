const CHUNK = 0x80_00;

/**
 * Bytes as base64, built in chunks so large files don't overflow the call stack.
 *
 * @param bytes - the bytes to encode
 * @returns the base64 text
 */
export const toBase64 = (bytes: Uint8Array) => {
  let binary = "";

  for (let at = 0; at < bytes.length; at += CHUNK) {
    binary += String.fromCodePoint(...bytes.subarray(at, at + CHUNK));
  }

  return btoa(binary);
};

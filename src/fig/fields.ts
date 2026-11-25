import type { Affine } from "@/src/fig/geometry";

/** Guid sessions: 0 is the document, layers and pages use LAYERS, grid tracks use AUX. */
export const DOCUMENT_SESSION = 0;
export const LAYERS = 1;
export const AUX = 2;

/** A layer's id: its session and its number within that session. */
// oxlint-disable-next-line typescript/consistent-type-definitions -- kiwi records need the implicit index signature only a type has
export type Guid = {
  readonly sessionID: number;
  readonly localID: number;
};

/**
 * A `GUID` record.
 *
 * @param sessionID - the guid session
 * @param localID - the id within that session
 * @returns the guid
 */
export const guid = (sessionID: number, localID: number) => ({
  sessionID,
  localID,
});

/**
 * A `Color` record, each channel from 0 to 1.
 *
 * @param r - red
 * @param g - green
 * @param b - blue
 * @param a - alpha
 * @returns the colour
 */
export const color = (r: number, g: number, b: number, a: number) => ({
  r,
  g,
  b,
  a,
});

const round3 = (value: number) => Number(value.toFixed(3));

/**
 * A `Vector` record, rounded to thousandths.
 *
 * @param x - the x component
 * @param y - the y component
 * @returns the vector
 */
export const vector = (x: number, y: number) => ({
  x: round3(x),
  y: round3(y),
});

/**
 * A `Matrix` record from an affine.
 *
 * @param m - the affine
 * @returns the matrix
 */
export const matrix = (m: Affine) => ({
  m00: m[0],
  m01: m[2],
  m02: m[4],
  m10: m[1],
  m11: m[3],
  m12: m[5],
});

/**
 * A `Matrix` record that only moves.
 *
 * @param x - the horizontal offset
 * @param y - the vertical offset
 * @returns the matrix
 */
export const translate = (x: number, y: number) => matrix([1, 0, 0, 1, x, y]);

/**
 * A position string (4 base-94 digits from `!`) that sorts as a child's place among its siblings.
 *
 * @param index - the child's index among its siblings
 * @returns the position string
 */
export const position = (index: number) => {
  let rest = index;
  let out = "";

  for (let digit = 0; digit < 4; digit += 1) {
    out = String.fromCodePoint(33 + (rest % 94)) + out;
    rest = Math.floor(rest / 94);
  }

  return out;
};

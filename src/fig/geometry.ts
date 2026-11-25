/** A 2D affine `[a, b, c, d, e, f]`: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Affine = readonly [number, number, number, number, number, number];

export const IDENTITY: Affine = [1, 0, 0, 1, 0, 0];

/** A point `[x, y]`, y down. */
export type Point = readonly [x: number, y: number];

/**
 * The inverse of an affine, or the identity when it can't be inverted.
 *
 * @param m - the affine to invert
 * @returns its inverse
 */
export const invertAffine = ([a, b, c, d, e, f]: Affine) => {
  const det = a * d - b * c;

  if (Math.abs(det) < 1e-12) {
    return IDENTITY;
  }

  return [
    d / det,
    -b / det,
    -c / det,
    a / det,
    (c * f - d * e) / det,
    (b * e - a * f) / det,
  ] satisfies Affine;
};

/**
 * The paint transform for a linear gradient's handles in the unit box (y down), the way FigCraft's
 * exporter writes it (`crates/format/src/fig/export/paint.rs`): the inverse of the affine taking
 * (0, ½) to `from`, (1, ½) to `to` and (0, 1) to `width`, the point that sets the direction of the
 * lines of one colour.
 *
 * @param from - where the gradient starts
 * @param to - where it ends
 * @param width - the point that sets the direction of the lines of one colour
 * @returns the paint transform
 */
export const linearHandles = (from: Point, to: Point, width: Point) => {
  const cx = 2 * (width[0] - from[0]);
  const cy = 2 * (width[1] - from[1]);

  return invertAffine([
    to[0] - from[0],
    to[1] - from[1],
    cx,
    cy,
    from[0] - 0.5 * cx,
    from[1] - 0.5 * cy,
  ]);
};

/**
 * The paint transform for a radial gradient's handles in the unit box, as FigCraft writes it: the
 * inverse of the affine taking the box's centre to `centre`, and the points half a box to its right
 * and below to `to` and `width`, the ends of the two radii.
 *
 * @param centre - the gradient's centre
 * @param to - the end of its horizontal radius
 * @param width - the end of its vertical radius
 * @returns the paint transform
 */
export const radialHandles = (centre: Point, to: Point, width: Point) => {
  const ax = 2 * (to[0] - centre[0]);
  const ay = 2 * (to[1] - centre[1]);
  const cx = 2 * (width[0] - centre[0]);
  const cy = 2 * (width[1] - centre[1]);

  return invertAffine([
    ax,
    ay,
    cx,
    cy,
    centre[0] - 0.5 * (ax + cx),
    centre[1] - 0.5 * (ay + cy),
  ]);
};

const MIN_SIZE = 1e-6;

const toUnit =
  (w: number, h: number) =>
  ([x, y]: Point) =>
    [x / Math.max(w, MIN_SIZE), y / Math.max(h, MIN_SIZE)] satisfies Point;

/**
 * The paint transform for CSS `linear-gradient(<deg>deg, …)` on a `w`×`h` box (0 = to top, 90 =
 * to right). As in CSS, the gradient line runs through the centre at that angle, just long enough
 * for its perpendiculars to touch the far corners, and the colours stay constant along those
 * perpendiculars in the box's pixels, not in a stretched unit square.
 *
 * @param deg - the CSS angle in degrees
 * @param w - the box's width
 * @param h - the box's height
 * @returns the paint transform
 */
export const linearGradientTransform = (deg: number, w: number, h: number) => {
  const angle = (deg * Math.PI) / 180;
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const from: Point = [w / 2 - dx * half, h / 2 - dy * half];
  const to: Point = [w / 2 + dx * half, h / 2 + dy * half];
  const width: Point = [from[0] - dy * half, from[1] + dx * half];
  const scale = toUnit(w, h);

  return linearHandles(scale(from), scale(to), scale(width));
};

/**
 * The paint transform for a radial gradient in pixels of a `w`×`h` box.
 *
 * @param centre - the gradient's centre
 * @param rx - its horizontal radius
 * @param ry - its vertical radius
 * @param w - the box's width
 * @param h - the box's height
 * @returns the paint transform
 */
export const radialGradientTransform = (
  centre: Point,
  rx: number,
  ry: number,
  w: number,
  h: number
) => {
  const scale = toUnit(w, h);

  return radialHandles(
    scale(centre),
    scale([centre[0] + rx, centre[1]]),
    scale([centre[0], centre[1] + ry])
  );
};

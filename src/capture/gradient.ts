import type { GradientStop, Paint, Rgba } from "@/src/capture/model";
import {
  linearGradientTransform,
  radialGradientTransform,
} from "@/src/fig/geometry";
import type { Point } from "@/src/fig/geometry";

export type ResolveColor = (css: string) => Rgba | null;

/** The arguments of the first `name(…)` in `css`, with nested parentheses kept. */
export const functionArguments = (css: string, name: string): string | null => {
  const start = css.indexOf(`${name}(`);
  if (start === -1) {
    return null;
  }
  let depth = 0;
  for (let i = start + name.length; i < css.length; i += 1) {
    if (css[i] === "(") {
      depth += 1;
    } else if (css[i] === ")") {
      depth -= 1;
      if (depth === 0) {
        return css.slice(start + name.length + 1, i);
      }
    }
  }
  return null;
};

/** `list` split at its top-level commas. */
export const splitTopLevel = (list: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of list) {
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
    }
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  if (current.trim() !== "") {
    parts.push(current.trim());
  }
  return parts;
};

/**
 * Colour stops (`red`, `red 40%`, `red 12px`) with the colours resolved; stops without a position
 * spread evenly. `length` is the gradient line's length in pixels, for stops placed in pixels.
 * `null` when fewer than two colours resolve.
 */
export const parseStops = (
  parts: readonly string[],
  resolve: ResolveColor,
  length = 0
): GradientStop[] | null => {
  const stops: { color: Rgba; position: number | null }[] = [];
  for (const part of parts) {
    const match = /(?:^|\s)(?<value>-?[\d.]+)(?<unit>%|px)\s*$/u.exec(part);
    const value = match?.groups?.value;
    const color = resolve(match ? part.slice(0, match.index).trim() : part);
    if (color) {
      let position: number | null = null;
      if (value !== undefined) {
        position =
          match?.groups?.unit === "%"
            ? Number.parseFloat(value) / 100
            : Number.parseFloat(value) / Math.max(length, 1e-6);
      }
      stops.push({ color, position });
    }
  }
  if (stops.length < 2) {
    return null;
  }
  return stops
    .map(({ color, position }, i) => ({
      color,
      position: position ?? i / (stops.length - 1),
    }))
    .toSorted((a, b) => a.position - b.position);
};

const sideOf = (
  words: readonly string[],
  negative: string,
  positive: string
): number => {
  if (words.includes(negative)) {
    return -1;
  }
  return words.includes(positive) ? 1 : 0;
};

/**
 * The angle of a `to …` direction on a `w`×`h` box, in degrees from "to top", clockwise. Towards a
 * corner, CSS turns the gradient so its middle line runs through the other two corners, which
 * depends on the box's shape.
 */
export const directionAngle = (direction: string, w = 1, h = 1): number => {
  const words = direction
    .toLowerCase()
    .replace(/^to\s+/u, "")
    .trim()
    .split(/\s+/u);
  const sx = sideOf(words, "left", "right");
  const sy = sideOf(words, "top", "bottom");
  if (sx === 0 && sy === 0) {
    return 180;
  }
  const dx = sy === 0 ? sx : sx * h;
  const dy = sx === 0 ? sy : sy * w;
  const degrees = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return (degrees + 360) % 360;
};

const ANGLE = /^(?<value>-?[\d.]+)(?<unit>deg|grad|rad|turn)$/iu;

const DEGREES_PER: Readonly<Record<string, number>> = {
  deg: 1,
  grad: 0.9,
  rad: 180 / Math.PI,
  turn: 360,
};

/** A CSS angle in degrees, or `null` when `token` isn't one. */
export const angleOf = (token: string): number | null => {
  const match = ANGLE.exec(token)?.groups;
  if (match?.value === undefined || match.unit === undefined) {
    return null;
  }
  return (
    Number.parseFloat(match.value) *
    (DEGREES_PER[match.unit.toLowerCase()] ?? 1)
  );
};

const linearPaint = (
  args: string,
  resolve: ResolveColor,
  w: number,
  h: number
): Paint | null => {
  const parts = splitTopLevel(args);
  const [first = ""] = parts;
  const degrees = angleOf(first);
  const toward = /^to\s/iu.test(first);
  let angle = 180;
  if (degrees !== null) {
    angle = degrees;
  } else if (toward) {
    angle = directionAngle(first, w, h);
  }
  const radians = (angle * Math.PI) / 180;
  const length =
    Math.abs(w * Math.sin(radians)) + Math.abs(h * Math.cos(radians));
  const stops = parseStops(
    degrees !== null || toward ? parts.slice(1) : parts,
    resolve,
    length
  );
  if (!stops) {
    return null;
  }
  return {
    type: "GRADIENT_LINEAR",
    stops,
    transform: linearGradientTransform(angle, w, h),
    opacity: 1,
  };
};

/** A length in pixels, `%` of `reference`, or `null`. */
const lengthOf = (token: string, reference: number): number | null => {
  const match = /^(?<value>-?[\d.]+)(?<unit>px|%)$/u.exec(token)?.groups;
  if (match?.value === undefined) {
    return null;
  }
  const value = Number.parseFloat(match.value);
  return match.unit === "%" ? (value * reference) / 100 : value;
};

const KEYWORD_SPOT: Readonly<Record<string, number>> = {
  left: 0,
  top: 0,
  center: 50,
  right: 100,
  bottom: 100,
};

/** A position coordinate: a keyword, a length or a percentage of `size`; the centre by default. */
const coordinate = (token: string | undefined, size: number): number => {
  if (token === undefined) {
    return size / 2;
  }
  const spot = KEYWORD_SPOT[token];
  return spot === undefined
    ? (lengthOf(token, size) ?? size / 2)
    : (spot * size) / 100;
};

const isVertical = (token: string | undefined): boolean =>
  token === "top" || token === "bottom";

const isHorizontal = (token: string | undefined): boolean =>
  token === "left" || token === "right";

/** The centre a radial gradient's `at …` names, in pixels of a `w`×`h` box. */
const centreOf = (tokens: readonly string[], w: number, h: number): Point => {
  const [first, second] = tokens;
  if (isVertical(first) || isHorizontal(second)) {
    return [coordinate(second, w), coordinate(first, h)];
  }
  return [coordinate(first, w), coordinate(second, h)];
};

type Extent =
  | "closest-side"
  | "farthest-side"
  | "closest-corner"
  | "farthest-corner";

/** The radii an extent keyword gives from `centre`, as CSS sizes circles and ellipses. */
const radiiOf = (
  extent: Extent,
  circle: boolean,
  [cx, cy]: Point,
  w: number,
  h: number
): Point => {
  const pick = extent.startsWith("closest") ? Math.min : Math.max;
  const sx = pick(cx, w - cx);
  const sy = pick(cy, h - cy);
  if (circle) {
    const radius = extent.endsWith("side") ? pick(sx, sy) : Math.hypot(sx, sy);
    return [radius, radius];
  }
  // An ellipse through the corner keeps the sides' proportions.
  return extent.endsWith("side")
    ? [sx, sy]
    : [sx * Math.SQRT2, sy * Math.SQRT2];
};

/** The centre and radii of `radial-gradient(<spec>, …)`'s ending shape on a `w`×`h` box. */
export const radialShape = (
  spec: string,
  w: number,
  h: number
): { readonly centre: Point; readonly rx: number; readonly ry: number } => {
  const tokens = spec
    .toLowerCase()
    .trim()
    .split(/\s+/u)
    .filter((token) => token !== "");
  const at = tokens.indexOf("at");
  const shape = at === -1 ? tokens : tokens.slice(0, at);
  const centre =
    at === -1
      ? ([w / 2, h / 2] as const)
      : centreOf(tokens.slice(at + 1), w, h);
  // Lengths are the horizontal radius, then the vertical one: percentages of width, then height.
  const lengths = shape
    .filter((token) => lengthOf(token, 1) !== null)
    .map((token, i) => lengthOf(token, i === 0 ? w : h) ?? 0);
  const circle =
    shape.includes("circle") ||
    (lengths.length === 1 && !shape.includes("ellipse"));
  const [first, second] = lengths;
  if (first !== undefined) {
    return { centre, rx: first, ry: circle ? first : (second ?? first) };
  }
  const extent = (
    [
      "closest-side",
      "farthest-side",
      "closest-corner",
      "farthest-corner",
    ] as const
  ).find((keyword) => shape.includes(keyword));
  const [rx, ry] = radiiOf(extent ?? "farthest-corner", circle, centre, w, h);
  return { centre, rx, ry };
};

const SHAPE_SPEC =
  /^(?:circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(?:px|%))/iu;

const radialPaint = (
  args: string,
  resolve: ResolveColor,
  w: number,
  h: number
): Paint | null => {
  const parts = splitTopLevel(args);
  const [first = ""] = parts;
  const hasSpec = SHAPE_SPEC.test(first);
  const { centre, rx, ry } = radialShape(hasSpec ? first : "", w, h);
  const stops = parseStops(hasSpec ? parts.slice(1) : parts, resolve, rx);
  return stops
    ? {
        type: "GRADIENT_RADIAL",
        stops,
        transform: radialGradientTransform(centre, rx, ry, w, h),
        opacity: 1,
      }
    : null;
};

/**
 * The paint for a `background-image` gradient on a `w`×`h` box: the first linear one, else the
 * first radial one, placed and shaped as CSS draws it on that box.
 */
export const gradientPaint = (
  backgroundImage: string,
  resolve: ResolveColor,
  w: number,
  h: number
): Paint | null => {
  const linear = functionArguments(backgroundImage, "linear-gradient");
  if (linear !== null && linear !== "") {
    return linearPaint(linear, resolve, w, h);
  }
  const radial = functionArguments(backgroundImage, "radial-gradient");
  if (radial !== null && radial !== "") {
    return radialPaint(radial, resolve, w, h);
  }
  return null;
};

/** Whether `background-image` holds a gradient, which takes the place of any `url()` image. */
export const hasGradient = (backgroundImage: string): boolean =>
  [
    functionArguments(backgroundImage, "linear-gradient"),
    functionArguments(backgroundImage, "radial-gradient"),
  ].some((args) => args !== null && args !== "");

/** The first `url(…)` in `background-image`. */
export const backgroundUrl = (backgroundImage: string): string | null =>
  /url\((?<quote>['"]?)(?<url>[^'")]+)\k<quote>\)/iu.exec(backgroundImage)
    ?.groups?.url ?? null;

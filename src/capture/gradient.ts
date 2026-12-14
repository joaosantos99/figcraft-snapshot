import type { GradientStop, Paint, Rgba } from "@/src/capture/model";
import {
  conicGradientTransform,
  linearGradientTransform,
  radialGradientTransform,
} from "@/src/fig/geometry";
import type { Point } from "@/src/fig/geometry";

/** Reads a CSS colour as RGBA, `null` when it isn't one or doesn't show. */
export type ResolveColor = (css: string) => Rgba | null;

/**
 * The arguments of the first `name(…)` in `css`, with nested parentheses kept.
 *
 * @param css - A computed value.
 * @param name - The function's name, like `linear-gradient`.
 * @returns The text between its parentheses, or `null` when there is no such call.
 */
export const functionArguments = (css: string, name: string) => {
  // WARNING: `repeating-linear-gradient(` contains `linear-gradient(`; only an occurrence an identifier character doesn't precede is the call itself, else a `repeating-` gradient's arguments would come back for the plain gradient's name and paint as non-repeating.
  let start = css.indexOf(`${name}(`);

  while (start !== -1 && /[\w-]/u.test(css[start - 1] ?? "")) {
    start = css.indexOf(`${name}(`, start + 1);
  }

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

/**
 * `list` split at its top-level commas.
 *
 * @param list - A comma-separated list, commas inside parentheses kept.
 * @returns Its items, trimmed, without a trailing empty one.
 */
export const splitTopLevel = (list: string) => {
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
 * Stop positions as CSS resolves them: the first defaults to 0 and the last to 1, a position
 * before an earlier one moves up to it, and stops without one spread evenly between their
 * neighbours.
 *
 * @param given - Each stop's position from 0 to 1, `null` where it has none.
 * @returns Every stop's position, in order.
 */
export const spreadPositions = (given: readonly (number | null)[]) => {
  const positions = [...given];
  const last = positions.length - 1;
  positions[0] ??= 0;
  positions[last] ??= 1;
  let floor = 0;

  for (const [i, position] of positions.entries()) {
    if (position !== null) {
      floor = Math.max(floor, position);
      positions[i] = floor;
    }
  }

  for (let i = 1; i < last; i += 1) {
    if (positions[i] === null) {
      const start = i - 1;
      let end = i;

      while (positions[end] === null) {
        end += 1;
      }

      const from = positions[start] ?? 0;
      const to = positions[end] ?? 1;

      for (let k = i; k < end; k += 1) {
        positions[k] = from + ((to - from) * (k - start)) / (end - start);
      }
    }
  }

  return positions.map((position) => position ?? 0);
};

const clearLike = (stops: readonly { readonly color: Rgba }[], i: number) => {
  const nearest =
    stops.slice(0, i).findLast(({ color }) => color.a > 0) ??
    stops.slice(i + 1).find(({ color }) => color.a > 0);

  return nearest ? { ...nearest.color, a: 0 } : (stops[i]?.color ?? CLEAR);
};

const CLEAR: Rgba = { r: 0, g: 0, b: 0, a: 0 };

/**
 * Colour stops (`red`, `red 40%`, `red 12px`, a conic gradient's `red 90deg`) with the colours resolved and positions as CSS
 * places them. A transparent stop takes its nearest visible neighbour's colour at no opacity, so
 * the fade stays that colour, as CSS blends it, instead of passing through grey. `length` is the gradient line's length in pixels, for stops placed in pixels.
 * `null` when fewer than two colours resolve.
 *
 * @param parts - The stops, one per item of the gradient's arguments.
 * @param resolve - Reads each stop's colour.
 * @param length - The gradient line's length in pixels.
 * @returns The stops in order of position, or `null`.
 */
export const parseStops = (
  parts: readonly string[],
  resolve: ResolveColor,
  length = 0
) => {
  const stops: { color: Rgba; position: number | null }[] = [];

  for (const part of parts) {
    const match =
      /(?:^|\s)(?<value>-?[\d.]+)(?<unit>%|px|deg|grad|rad|turn)\s*$/iu.exec(
        part
      );

    const value = match?.groups?.value;
    const unit = match?.groups?.unit?.toLowerCase();
    const color = resolve(match ? part.slice(0, match.index).trim() : part);

    if (color) {
      let position: number | null = null;

      if (value !== undefined && unit === "%") {
        position = Number.parseFloat(value) / 100;
      } else if (value !== undefined && unit === "px") {
        position = Number.parseFloat(value) / Math.max(length, 1e-6);
      } else if (value !== undefined && unit !== undefined) {
        position = (angleOf(`${value}${unit}`) ?? 0) / 360;
      }

      stops.push({ color, position });
    }
  }

  if (stops.length < 2) {
    return null;
  }

  const positions = spreadPositions(stops.map(({ position }) => position));

  return stops.map(
    ({ color }, i) =>
      ({
        color: color.a > 0 ? color : clearLike(stops, i),
        position: positions[i] ?? 0,
      }) satisfies GradientStop
  );
};

const sideOf = (
  words: readonly string[],
  negative: string,
  positive: string
) => {
  if (words.includes(negative)) {
    return -1;
  }

  return words.includes(positive) ? 1 : 0;
};

/**
 * The angle of a `to …` direction on a `w`×`h` box, in degrees from "to top", clockwise. Towards a
 * corner, CSS turns the gradient so its middle line runs through the other two corners, which
 * depends on the box's shape.
 *
 * @param direction - A `to …` direction, like `to top right`.
 * @param w - The box's width.
 * @param h - The box's height.
 * @returns The angle in degrees, from 0 to 360.
 */
export const directionAngle = (direction: string, w = 1, h = 1) => {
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

const DEGREES_PER = new Map([
  ["deg", 1],
  ["grad", 0.9],
  ["rad", 180 / Math.PI],
  ["turn", 360],
]);

/**
 * A CSS angle in degrees, or `null` when `token` isn't one.
 *
 * @param token - A CSS token, like `45deg`, `0.25turn` or `1rad`.
 * @returns The angle in degrees, or `null`.
 */
export const angleOf = (token: string) => {
  const match = ANGLE.exec(token)?.groups;

  if (match?.value === undefined || match.unit === undefined) {
    return null;
  }

  return (
    Number.parseFloat(match.value) *
    (DEGREES_PER.get(match.unit.toLowerCase()) ?? 1)
  );
};

const linearPaint = (
  args: string,
  resolve: ResolveColor,
  w: number,
  h: number
) => {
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
  } satisfies Paint;
};

const lengthOf = (token: string, reference: number) => {
  const match = /^(?<value>-?[\d.]+)(?<unit>px|%)$/u.exec(token)?.groups;

  if (match?.value === undefined) {
    return null;
  }

  const value = Number.parseFloat(match.value);

  return match.unit === "%" ? (value * reference) / 100 : value;
};

const KEYWORD_SPOT = new Map([
  ["left", 0],
  ["top", 0],
  ["center", 50],
  ["right", 100],
  ["bottom", 100],
]);

const coordinate = (token: string | undefined, size: number) => {
  if (token === undefined) {
    return size / 2;
  }

  const spot = KEYWORD_SPOT.get(token);

  return spot === undefined
    ? (lengthOf(token, size) ?? size / 2)
    : (spot * size) / 100;
};

const isVertical = (token: string | undefined) =>
  token === "top" || token === "bottom";

const isHorizontal = (token: string | undefined) =>
  token === "left" || token === "right";

/**
 * A CSS `<position>` on a `w`×`h` box: one or two keywords, lengths or percentages, in either
 * order when keywords say which axis they are, with an offset after a keyword counting from its
 * edge (`right 5px` is 5px in from the right edge), the box's centre on an axis without one.
 *
 * @param tokens - The position's words, like `["right", "20px"]` or `["25%", "75%"]`.
 * @param w - The box's width.
 * @param h - The box's height.
 * @returns The point, in pixels of the box.
 */
export const centreOf = (tokens: readonly string[], w: number, h: number) => {
  let x: number | undefined;
  let y: number | undefined;
  const plain: (string | undefined)[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const vertical = isVertical(token);
    const horizontal = isHorizontal(token);

    if (!vertical && !horizontal) {
      plain.push(token);
      continue;
    }

    const size = vertical ? h : w;
    const spot = KEYWORD_SPOT.get(token) ?? 50;
    const offset = tokens[i + 1];

    if (offset !== undefined && !isVertical(offset) && !isHorizontal(offset)) {
      // WARNING: as `offsetOf` reads the same form in background positions, the offset counts from the edge the keyword names, which for right and bottom goes back into the box.
      const by = lengthOf(offset, size) ?? 0;

      if (vertical) {
        y = spot === 100 ? size - by : by;
      } else {
        x = spot === 100 ? size - by : by;
      }

      i += 1;
    } else if (vertical) {
      y = (spot * size) / 100;
    } else {
      x = (spot * size) / 100;
    }
  }

  const [first, second] = plain;

  return [
    x ?? coordinate(first, w),
    y ?? coordinate(second, h),
  ] satisfies Point;
};

type Extent =
  | "closest-side"
  | "farthest-side"
  | "closest-corner"
  | "farthest-corner";

type Radii = readonly [rx: number, ry: number];

const radiiOf = (
  extent: Extent,
  circle: boolean,
  [cx, cy]: Point,
  w: number,
  h: number
) => {
  const pick = extent.startsWith("closest") ? Math.min : Math.max;
  const sx = pick(cx, w - cx);
  const sy = pick(cy, h - cy);

  if (circle) {
    const radius = extent.endsWith("side") ? pick(sx, sy) : Math.hypot(sx, sy);

    return [radius, radius] satisfies Radii;
  }

  return extent.endsWith("side")
    ? ([sx, sy] satisfies Radii)
    : ([sx * Math.SQRT2, sy * Math.SQRT2] satisfies Radii);
};

/**
 * The centre and radii of `radial-gradient(<spec>, …)`'s ending shape on a `w`×`h` box. The centre
 * is a keyword, a length or a percentage per axis, the box's centre by default. Explicit lengths
 * are the horizontal radius, then the vertical one: percentages of the width, then the height. An
 * extent keyword sizes circles and ellipses as CSS does: an ellipse through a corner keeps the
 * proportions of the sides.
 *
 * @param spec - The gradient's first argument when it sizes or places the gradient, else `""`.
 * @param w - The box's width.
 * @param h - The box's height.
 * @returns The centre in pixels of the box, and the horizontal and vertical radii.
 */
export const radialExtent = (spec: string, w: number, h: number) => {
  const tokens = spec
    .toLowerCase()
    .trim()
    .split(/\s+/u)
    .filter((token) => token !== "");

  const at = tokens.indexOf("at");
  const ending = at === -1 ? tokens : tokens.slice(0, at);

  const centre =
    at === -1
      ? ([w / 2, h / 2] as const)
      : centreOf(tokens.slice(at + 1), w, h);

  const lengths = ending
    .filter((token) => lengthOf(token, 1) !== null)
    .map((token, i) => lengthOf(token, i === 0 ? w : h) ?? 0);

  const circle =
    ending.includes("circle") ||
    (lengths.length === 1 && !ending.includes("ellipse"));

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
  ).find((keyword) => ending.includes(keyword));

  const [rx, ry] = radiiOf(extent ?? "farthest-corner", circle, centre, w, h);

  return { centre, rx, ry };
};

const RADIAL_SPEC =
  /^(?:circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(?:px|%))/iu;

const radialPaint = (
  args: string,
  resolve: ResolveColor,
  w: number,
  h: number
) => {
  const parts = splitTopLevel(args);
  const [first = ""] = parts;
  const hasSpec = RADIAL_SPEC.test(first);
  const { centre, rx, ry } = radialExtent(hasSpec ? first : "", w, h);
  const stops = parseStops(hasSpec ? parts.slice(1) : parts, resolve, rx);

  return stops
    ? ({
        type: "GRADIENT_RADIAL",
        stops,
        transform: radialGradientTransform(centre, rx, ry, w, h),
        opacity: 1,
      } satisfies Paint)
    : null;
};

const CONIC_SPEC = /^(?:from|at)\s/iu;

const conicPaint = (
  args: string,
  resolve: ResolveColor,
  w: number,
  h: number
) => {
  const parts = splitTopLevel(args);
  const [first = ""] = parts;
  const hasSpec = CONIC_SPEC.test(first);
  const tokens = hasSpec ? first.toLowerCase().trim().split(/\s+/u) : [];
  const from = tokens[0] === "from" ? angleOf(tokens[1] ?? "") : null;
  const at = tokens.indexOf("at");

  const centre: Point =
    at === -1 ? [w / 2, h / 2] : centreOf(tokens.slice(at + 1), w, h);

  const stops = parseStops(hasSpec ? parts.slice(1) : parts, resolve);

  return stops
    ? ({
        type: "GRADIENT_ANGULAR",
        stops,
        transform: conicGradientTransform(centre, from ?? 0, w, h),
        opacity: 1,
      } satisfies Paint)
    : null;
};

/**
 * The paint for a `background-image` gradient on a `w`×`h` box: the first linear one, else the
 * first radial one, else the first conic one, placed and shaped as CSS draws it on that box.
 *
 * @param backgroundImage - The computed `background-image`.
 * @param resolve - Reads each stop's colour.
 * @param w - The box's width.
 * @param h - The box's height.
 * @returns The gradient paint, or `null` when there is no gradient or it has fewer than two colours.
 */
export const gradientPaint = (
  backgroundImage: string,
  resolve: ResolveColor,
  w: number,
  h: number
) => {
  const linear = functionArguments(backgroundImage, "linear-gradient");

  if (linear !== null && linear !== "") {
    return linearPaint(linear, resolve, w, h);
  }

  const radial = functionArguments(backgroundImage, "radial-gradient");

  if (radial !== null && radial !== "") {
    return radialPaint(radial, resolve, w, h);
  }

  const conic = functionArguments(backgroundImage, "conic-gradient");

  if (conic !== null && conic !== "") {
    return conicPaint(conic, resolve, w, h);
  }

  return null;
};

const escaped = (text: string, at: number) => {
  const hex = /^[\da-f]{1,6}\s?/iu.exec(text.slice(at))?.[0];

  return hex === undefined
    ? { char: text[at] ?? "", length: 1 }
    : {
        char: String.fromCodePoint(Number.parseInt(hex, 16)),
        length: hex.length,
      };
};

const quotedString = (text: string, open: number) => {
  const quote = text[open];
  let value = "";

  for (let i = open + 1; i < text.length; i += 1) {
    const char = text[i];

    if (char === quote) {
      return value;
    }

    if (char === "\\") {
      const escape = escaped(text, i + 1);
      value += escape.char;
      i += escape.length;
    } else {
      value += char;
    }
  }

  return null;
};

/**
 * The first `url(…)` in `background-image`, its CSS escapes undone: the browser serializes it as
 * a double-quoted string, escaping the quotes an inline SVG's markup holds.
 *
 * @param backgroundImage - The computed `background-image`.
 * @returns The URL, or `null` when there is none.
 */
export const backgroundUrl = (backgroundImage: string) => {
  const match = /url\(\s*/iu.exec(backgroundImage);

  if (match === null) {
    return null;
  }

  const open = match.index + match[0].length;
  const first = backgroundImage[open];

  if (first === '"' || first === "'") {
    return quotedString(backgroundImage, open);
  }

  const close = backgroundImage.indexOf(")", open);

  return close === -1 ? null : backgroundImage.slice(open, close).trim();
};

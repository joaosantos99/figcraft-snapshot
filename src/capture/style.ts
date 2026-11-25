import type {
  Radius,
  Rgba,
  ScaleMode,
  Stroke,
  TextStyle,
} from "@/src/capture/model";

const FACE_NAMES = new Map([
  [100, "Thin"],
  [200, "ExtraLight"],
  [300, "Light"],
  [400, "Regular"],
  [500, "Medium"],
  [600, "SemiBold"],
  [700, "Bold"],
  [800, "ExtraBold"],
  [900, "Black"],
]);

/**
 * The face's style name for a weight: `Regular`, `SemiBold`, `Italic`, `Bold Italic`, …
 *
 * @param weight - The CSS font weight, rounded to the nearest hundred.
 * @param italic - Whether the face is italic.
 * @returns The style name, `Regular` for a weight it doesn't know.
 */
export const faceStyle = (weight: number, italic: boolean) => {
  const base = FACE_NAMES.get(Math.round(weight / 100) * 100) ?? "Regular";

  if (!italic) {
    return base;
  }

  return base === "Regular" ? "Italic" : `${base} Italic`;
};

/**
 * A computed `font-weight` as a number.
 *
 * @param fontWeight - The computed `font-weight`.
 * @returns The weight, 400 when it isn't one.
 */
export const fontWeightOf = (fontWeight: string) => {
  if (fontWeight === "bold") {
    return 700;
  }

  if (fontWeight === "normal") {
    return 400;
  }

  const weight = Number.parseFloat(fontWeight);

  return Number.isFinite(weight) ? weight : 400;
};

type TextAlign = TextStyle["alignH"];

type TextCase = TextStyle["case"];

type TextDecoration = TextStyle["decoration"];

const cornerRadius = (value: string, box: number) => {
  const first = value.split(" ")[0] ?? "";
  const px = /^(?<px>[\d.]+)px$/iu.exec(first)?.groups?.px;

  if (px !== undefined) {
    return Number.parseFloat(px);
  }

  const percent = /^(?<percent>[\d.]+)%$/u.exec(first)?.groups?.percent;

  return percent === undefined ? 0 : (box * Number.parseFloat(percent)) / 100;
};

/** The parts of a computed style that round a box's corners. */
export type RadiusStyle = Pick<
  CSSStyleDeclaration,
  | "borderTopLeftRadius"
  | "borderTopRightRadius"
  | "borderBottomRightRadius"
  | "borderBottomLeftRadius"
>;

/**
 * A box's corner radii, from the first value of each corner; percentages resolve against `width`.
 *
 * @param style - The box's computed style.
 * @param width - The box's width.
 * @returns The four radii in pixels.
 */
export const radiusOf = (style: RadiusStyle, width: number) =>
  ({
    tl: cornerRadius(style.borderTopLeftRadius, width),
    tr: cornerRadius(style.borderTopRightRadius, width),
    br: cornerRadius(style.borderBottomRightRadius, width),
    bl: cornerRadius(style.borderBottomLeftRadius, width),
  }) satisfies Radius;

/**
 * How an image fills its layer for an `object-fit`.
 *
 * @param objectFit - The computed `object-fit`.
 * @returns `FIT` for `contain`, `STRETCH` for `fill`, else `FILL`.
 */
export const scaleModeOf = (objectFit: string) => {
  if (objectFit === "contain") {
    return "FIT" satisfies ScaleMode;
  }

  return objectFit === "fill"
    ? ("STRETCH" satisfies ScaleMode)
    : ("FILL" satisfies ScaleMode);
};

/**
 * A text layer's horizontal alignment for a `text-align`.
 *
 * @param textAlign - The computed `text-align`.
 * @returns The alignment, `LEFT` by default.
 */
export const textAlignOf = (textAlign: string) => {
  if (textAlign === "center") {
    return "CENTER" satisfies TextAlign;
  }

  if (textAlign === "right" || textAlign === "end") {
    return "RIGHT" satisfies TextAlign;
  }

  return textAlign === "justify"
    ? ("JUSTIFIED" satisfies TextAlign)
    : ("LEFT" satisfies TextAlign);
};

/**
 * A text layer's case for a `text-transform`.
 *
 * @param textTransform - The computed `text-transform`.
 * @returns The case, `ORIGINAL` by default.
 */
export const textCaseOf = (textTransform: string) => {
  switch (textTransform) {
    case "uppercase": {
      return "UPPER" satisfies TextCase;
    }

    case "lowercase": {
      return "LOWER" satisfies TextCase;
    }

    case "capitalize": {
      return "TITLE" satisfies TextCase;
    }

    default: {
      return "ORIGINAL" satisfies TextCase;
    }
  }
};

/**
 * A text layer's decoration for a `text-decoration-line`; a strikethrough wins over an underline.
 *
 * @param textDecorationLine - The computed `text-decoration-line`.
 * @returns The decoration, `NONE` by default.
 */
export const textDecorationOf = (textDecorationLine: string) => {
  if (textDecorationLine.includes("line-through")) {
    return "STRIKETHROUGH" satisfies TextDecoration;
  }

  return textDecorationLine.includes("underline")
    ? ("UNDERLINE" satisfies TextDecoration)
    : ("NONE" satisfies TextDecoration);
};

/**
 * `text` as `text-transform` shows it. `capitalize` starts a word at a letter with no letter, digit,
 * mark or apostrophe before it: `\b` only knows ASCII, so it would skip "élan" and split "naïve"
 * after the ï.
 *
 * @param text - The text as the page has it.
 * @param textTransform - The computed `text-transform`.
 * @returns The text as shown.
 */
export const transformText = (text: string, textTransform: string) => {
  switch (textTransform) {
    case "uppercase": {
      return text.toUpperCase();
    }

    case "lowercase": {
      return text.toLowerCase();
    }

    case "capitalize": {
      return text.replaceAll(/(?<![\p{L}\p{N}\p{M}'’])\p{Ll}/gu, (char) =>
        char.toUpperCase()
      );
    }

    default: {
      return text;
    }
  }
};

/** One side of a box's border: its width, and its colour (`null` when it can't be read). */
export interface BorderSide {
  readonly width: number;
  readonly color: Rgba | null;
}

/**
 * The stroke for the four border sides (top, right, bottom, left): the first visible side's colour,
 * and each side's own weight, 0 where it has no visible border, so a lone `border-top` stays a top
 * line instead of becoming an outline. `null` when no side shows.
 *
 * @param sides - The top, right, bottom and left sides.
 * @returns The stroke, or `null`.
 */
export const strokeFrom = (sides: readonly BorderSide[]) => {
  const weights = sides.map((side) =>
    side.width > 0 && side.color !== null && side.color.a > 0 ? side.width : 0
  );

  const color = sides.find((_, i) => (weights[i] ?? 0) > 0)?.color;
  const [top = 0, right = 0, bottom = 0, left = 0] = weights;

  if (color === undefined || color === null) {
    return null;
  }

  const weight = Math.max(top, right, bottom, left);

  return {
    color,
    weight,
    independent: [top, right, bottom, left].some((side) => side !== weight),
    weights: [top, right, bottom, left],
  } satisfies Stroke;
};

/**
 * Whether a computed `transform` squashes the box to nothing (`scale(0)`, a 2D determinant of
 * 0), which pages use to hide things they animate in, like a bag's badge. The determinant is of
 * the x and y columns: a b c d in 2D, m11 m12 m21 m22 in 3D.
 *
 * @param transform - The computed `transform`.
 * @returns Whether the box shows nothing.
 */
export const isCollapsed = (transform: string) => {
  const values = /^matrix(?<three>3d)?\((?<args>[^)]*)\)$/u.exec(
    transform.trim()
  );

  const args = values?.groups?.args
    ?.split(",")
    .map((value) => Number.parseFloat(value));

  if (args === undefined) {
    return false;
  }

  const [a = 1, b = 0, c = 0, d = 1] =
    values?.groups?.three === undefined
      ? args
      : [args[0], args[1], args[4], args[5]];

  return Math.abs(a * d - b * c) < 1e-9;
};

/**
 * Whether a computed `transform` (`none`, `matrix(…)` or `matrix3d(…)`) rotates or skews: the box
 * the browser reports for it is then the straight box around it, and the turn is lost. It does
 * when a term that mixes x into y or y into x is set: b and c in 2D, m12 and m21 in 3D.
 *
 * @param transform - The computed `transform`.
 * @returns Whether the box is rotated or skewed.
 */
export const isTurned = (transform: string) => {
  const values = /^matrix(?<three>3d)?\((?<args>[^)]*)\)$/u.exec(
    transform.trim()
  );

  const args = values?.groups?.args
    ?.split(",")
    .map((value) => Number.parseFloat(value));

  if (args === undefined) {
    return false;
  }

  const mixed =
    values?.groups?.three === undefined
      ? [args[1], args[2]]
      : [args[1], args[4]];

  return mixed.some((value) => Math.abs(value ?? 0) > 1e-6);
};

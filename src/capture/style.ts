import type {
  Radius,
  Rgba,
  ScaleMode,
  Stroke,
  TextStyle,
} from "@/src/capture/model";

const FACE_NAMES: Readonly<Record<number, string>> = {
  100: "Thin",
  200: "ExtraLight",
  300: "Light",
  400: "Regular",
  500: "Medium",
  600: "SemiBold",
  700: "Bold",
  800: "ExtraBold",
  900: "Black",
};

/** The face's style name for a weight: `Regular`, `SemiBold`, `Italic`, `Bold Italic`, … */
export const faceStyle = (weight: number, italic: boolean): string => {
  const base = FACE_NAMES[Math.round(weight / 100) * 100] ?? "Regular";
  if (!italic) {
    return base;
  }
  return base === "Regular" ? "Italic" : `${base} Italic`;
};

export const fontWeightOf = (fontWeight: string): number => {
  if (fontWeight === "bold") {
    return 700;
  }
  if (fontWeight === "normal") {
    return 400;
  }
  const weight = Number.parseFloat(fontWeight);
  return Number.isFinite(weight) ? weight : 400;
};

/** The first value of a corner radius, resolved against `box` for percentages. */
const cornerRadius = (value: string, box: number): number => {
  const first = value.split(" ")[0] ?? "";
  const px = /^(?<px>[\d.]+)px$/iu.exec(first)?.groups?.px;
  if (px !== undefined) {
    return Number.parseFloat(px);
  }
  const percent = /^(?<percent>[\d.]+)%$/u.exec(first)?.groups?.percent;
  return percent === undefined ? 0 : (box * Number.parseFloat(percent)) / 100;
};

export type RadiusStyle = Pick<
  CSSStyleDeclaration,
  | "borderTopLeftRadius"
  | "borderTopRightRadius"
  | "borderBottomRightRadius"
  | "borderBottomLeftRadius"
>;

export const radiusOf = (style: RadiusStyle, width: number): Radius => ({
  tl: cornerRadius(style.borderTopLeftRadius, width),
  tr: cornerRadius(style.borderTopRightRadius, width),
  br: cornerRadius(style.borderBottomRightRadius, width),
  bl: cornerRadius(style.borderBottomLeftRadius, width),
});

export const scaleModeOf = (objectFit: string): ScaleMode => {
  if (objectFit === "contain") {
    return "FIT";
  }
  return objectFit === "fill" ? "STRETCH" : "FILL";
};

export const textAlignOf = (textAlign: string): TextStyle["alignH"] => {
  if (textAlign === "center") {
    return "CENTER";
  }
  if (textAlign === "right" || textAlign === "end") {
    return "RIGHT";
  }
  return textAlign === "justify" ? "JUSTIFIED" : "LEFT";
};

export const textCaseOf = (textTransform: string): TextStyle["case"] => {
  switch (textTransform) {
    case "uppercase": {
      return "UPPER";
    }
    case "lowercase": {
      return "LOWER";
    }
    case "capitalize": {
      return "TITLE";
    }
    default: {
      return "ORIGINAL";
    }
  }
};

export const textDecorationOf = (
  textDecorationLine: string
): TextStyle["decoration"] => {
  if (textDecorationLine.includes("line-through")) {
    return "STRIKETHROUGH";
  }
  return textDecorationLine.includes("underline") ? "UNDERLINE" : "NONE";
};

/** `text` as `text-transform` shows it. */
export const transformText = (text: string, textTransform: string): string => {
  switch (textTransform) {
    case "uppercase": {
      return text.toUpperCase();
    }
    case "lowercase": {
      return text.toLowerCase();
    }
    case "capitalize": {
      // A word starts at a letter with no letter, digit, mark or apostrophe before it: `\b` only
      // knows ASCII, so it skipped "élan" and split "naïve" after the ï.
      return text.replaceAll(/(?<![\p{L}\p{N}\p{M}'’])\p{Ll}/gu, (char) =>
        char.toUpperCase()
      );
    }
    default: {
      return text;
    }
  }
};

export interface BorderSide {
  readonly width: number;
  readonly color: Rgba | null;
}

/**
 * The stroke for the four border sides (top, right, bottom, left): the first visible side's colour,
 * and each side's own weight, 0 where it has no visible border, so a lone `border-top` stays a top
 * line instead of becoming an outline. `null` when no side shows.
 */
export const strokeFrom = (sides: readonly BorderSide[]): Stroke | null => {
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
  };
};

/**
 * Whether a computed `transform` squashes the box to nothing (`scale(0)`, a 2D determinant of
 * 0), which pages use to hide things they animate in, like a bag's badge.
 */
export const isCollapsed = (transform: string): boolean => {
  const values = /^matrix(?<three>3d)?\((?<args>[^)]*)\)$/u.exec(
    transform.trim()
  );
  const args = values?.groups?.args
    ?.split(",")
    .map((value) => Number.parseFloat(value));
  if (args === undefined) {
    return false;
  }
  // The x and y columns' terms: a b c d in 2D, m11 m12 m21 m22 in 3D.
  const [a = 1, b = 0, c = 0, d = 1] =
    values?.groups?.three === undefined
      ? args
      : [args[0], args[1], args[4], args[5]];
  return Math.abs(a * d - b * c) < 1e-9;
};

/**
 * Whether a computed `transform` (`none`, `matrix(…)` or `matrix3d(…)`) rotates or skews: the box
 * the browser reports for it is then the straight box around it, and the turn is lost.
 */
export const isTurned = (transform: string): boolean => {
  const values = /^matrix(?<three>3d)?\((?<args>[^)]*)\)$/u.exec(
    transform.trim()
  );
  const args = values?.groups?.args
    ?.split(",")
    .map((value) => Number.parseFloat(value));
  if (args === undefined) {
    return false;
  }
  // The terms that mix x into y and y into x: b and c in 2D, m12 and m21 in 3D.
  const mixed =
    values?.groups?.three === undefined
      ? [args[1], args[2]]
      : [args[1], args[4]];
  return mixed.some((value) => Math.abs(value ?? 0) > 1e-6);
};

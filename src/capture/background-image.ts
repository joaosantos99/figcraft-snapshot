import type { Affine } from "@/src/fig/geometry";

export interface Size {
  readonly w: number;
  readonly h: number;
}

export interface Rect extends Size {
  readonly x: number;
  readonly y: number;
}

/** The first layer of a comma-separated background property. */
export const firstLayer = (value: string): string => {
  let depth = 0;
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
    } else if (char === "," && depth === 0) {
      return value.slice(0, i).trim();
    }
  }
  return value.trim();
};

/** A length in pixels, `%` of `reference`, or `null` (`auto`, `calc()`, …). */
const lengthOf = (
  token: string | undefined,
  reference: number
): number | null => {
  const match = /^(?<value>-?[\d.]+)(?<unit>px|%)$/u.exec(token ?? "")?.groups;
  if (match?.value === undefined) {
    return null;
  }
  const value = Number.parseFloat(match.value);
  return match.unit === "%" ? (value * reference) / 100 : value;
};

/** The image's drawn size for `background-size` in a `box`, as CSS sizes it. */
const drawnSize = (size: string, box: Size, natural: Size): Size => {
  if (size === "cover" || size === "contain") {
    const pick = size === "cover" ? Math.max : Math.min;
    const scale = pick(box.w / natural.w, box.h / natural.h);
    return { w: natural.w * scale, h: natural.h * scale };
  }
  const [first, second] = size.split(/\s+/u);
  const w = lengthOf(first, box.w);
  const h = lengthOf(second, box.h);
  const ratio = natural.w / natural.h;
  if (w !== null && h !== null) {
    return { w, h };
  }
  if (w !== null) {
    return { w, h: w / ratio };
  }
  if (h !== null) {
    return { w: h * ratio, h };
  }
  return natural;
};

/**
 * `calc(P% ± Npx)`, the form browsers report `right 10px` and the like in: P% of the free space,
 * plus or minus N pixels; `null` for anything else.
 */
const calcOffset = (token: string, free: number): number | null => {
  const match =
    /^calc\((?<percent>-?[\d.]+)%\s*(?<sign>[+-])\s*(?<px>[\d.]+)px\)$/u.exec(
      token
    )?.groups;
  if (match?.percent === undefined || match.px === undefined) {
    return null;
  }
  const px = Number.parseFloat(match.px) * (match.sign === "-" ? -1 : 1);
  return (free * Number.parseFloat(match.percent)) / 100 + px;
};

const KEYWORD_PERCENT: Readonly<Record<string, number>> = {
  left: 0,
  top: 0,
  center: 50,
  right: 100,
  bottom: 100,
};

/**
 * One axis of `background-position`: `free` is the space left (box minus image). A percentage
 * aligns that point of the image with that point of the box; `right 10px` counts from the far edge.
 */
const offsetOf = (tokens: readonly string[], free: number): number => {
  const [first, second] = tokens;
  const keyword = first === undefined ? undefined : KEYWORD_PERCENT[first];
  if (keyword !== undefined && second !== undefined) {
    const by = lengthOf(second, free) ?? 0;
    return keyword === 100 ? free - by : by;
  }
  if (keyword !== undefined) {
    return (free * keyword) / 100;
  }
  return lengthOf(first, free) ?? calcOffset(first ?? "", free) ?? free / 2;
};

/** `value` split at the spaces outside parentheses, so `calc(100% - 10px)` stays one token. */
const topLevelTokens = (value: string): string[] => {
  const tokens: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of value.trim()) {
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
    }
    if (/\s/u.test(char) && depth === 0) {
      if (current !== "") {
        tokens.push(current);
      }
      current = "";
    } else {
      current += char;
    }
  }
  return current === "" ? tokens : [...tokens, current];
};

/** `background-position` split into its horizontal and vertical parts. */
const positionAxes = (position: string): [string[], string[]] => {
  const tokens = topLevelTokens(position);
  // `right 10px top 5px`: four tokens, an edge and an offset per axis.
  if (tokens.length === 4) {
    return [tokens.slice(0, 2), tokens.slice(2)];
  }
  const [x = "50%", y = "50%"] = tokens;
  return [[x], [y]];
};

/**
 * Where the browser draws a background image in a `box`, from `background-size`,
 * `background-position` and the image's `natural` size; an image without one fills the box.
 */
export const imageRect = (
  size: string,
  position: string,
  box: Size,
  natural: Size | null
): Rect => {
  const own =
    natural !== null && natural.w > 0 && natural.h > 0 ? natural : box;
  const drawn = drawnSize(size, box, own);
  const [xAxis, yAxis] = positionAxes(position);
  // `+ 0` turns the -0 of 0% of negative free space (an image larger than the box) into 0.
  return {
    x: offsetOf(xAxis, box.w - drawn.w) + 0,
    y: offsetOf(yAxis, box.h - drawn.h) + 0,
    ...drawn,
  };
};

/**
 * The image transform that shows the image at `rect` in a `box`, for FigCraft's crop mode: it maps
 * the layer's unit box to the image's, and what falls outside the image stays empty.
 */
export const cropTransform = (rect: Rect, box: Size): Affine => {
  const w = Math.max(rect.w, 1e-6) / Math.max(box.w, 1e-6);
  const h = Math.max(rect.h, 1e-6) / Math.max(box.h, 1e-6);
  return [1 / w, 0, 0, 1 / h, -rect.x / box.w / w, -rect.y / box.h / h];
};

/** Whether `background-repeat` tiles the image in either direction. */
export const repeats = (repeat: string): boolean =>
  repeat.split(/\s+/u).some((token) => token !== "no-repeat" && token !== "");

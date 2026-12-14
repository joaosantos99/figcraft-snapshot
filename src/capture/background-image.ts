import type { Paint } from "@/src/capture/model";
import { paintInBox } from "@/src/capture/text-clip";
import type { Affine } from "@/src/fig/geometry";

/** A width and height in pixels. */
export interface Size {
  readonly w: number;
  readonly h: number;
}

/** A box in pixels: its top-left corner and size. */
export interface Rect extends Size {
  readonly x: number;
  readonly y: number;
}

/**
 * The layers of a comma-separated background property.
 *
 * @param value - The computed property, its layers separated by commas outside parentheses.
 * @returns Its layers, trimmed, topmost first.
 */
export const backgroundLayers = (value: string) => {
  const layers: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];

    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
    } else if (char === "," && depth === 0) {
      layers.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }

  layers.push(value.slice(start).trim());

  return layers;
};

/**
 * The value a background property gives layer `index`: a list shorter than the images repeats,
 * as CSS repeats it.
 *
 * @param value - The computed property, its layers separated by commas outside parentheses.
 * @param index - The layer, 0 for the topmost.
 * @returns That layer's value, trimmed.
 */
export const layerAt = (value: string, index: number) => {
  const layers = backgroundLayers(value);

  return layers[index % layers.length] ?? "";
};

const lengthOf = (token: string | undefined, reference: number) => {
  const match = /^(?<value>-?[\d.]+)(?<unit>px|%)$/u.exec(token ?? "")?.groups;

  if (match?.value === undefined) {
    return null;
  }

  const value = Number.parseFloat(match.value);

  return match.unit === "%" ? (value * reference) / 100 : value;
};

const drawnSize = (size: string, box: Size, natural: Size) => {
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

const calcOffset = (token: string, free: number) => {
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

const KEYWORD_PERCENT = new Map([
  ["left", 0],
  ["top", 0],
  ["center", 50],
  ["right", 100],
  ["bottom", 100],
]);

const offsetOf = (tokens: readonly string[], free: number) => {
  const [first, second] = tokens;
  const keyword = first === undefined ? undefined : KEYWORD_PERCENT.get(first);

  if (keyword !== undefined && second !== undefined) {
    const by = lengthOf(second, free) ?? 0;

    return keyword === 100 ? free - by : by;
  }

  if (keyword !== undefined) {
    return (free * keyword) / 100;
  }

  return lengthOf(first, free) ?? calcOffset(first ?? "", free) ?? free / 2;
};

const topLevelTokens = (value: string) => {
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

const withoutNegativeZero = (value: number) => value + 0;

const isVertical = (token: string | undefined) =>
  token === "top" || token === "bottom";

const isHorizontal = (token: string | undefined) =>
  token === "left" || token === "right";

const positionAxes = (position: string) => {
  const tokens = topLevelTokens(position);

  if (tokens.length === 4) {
    // WARNING: the pairs may come in either order (`top 20px left 10px` puts the vertical pair first); a vertical keyword, or a horizontal offset, marks the first pair as the y axis's.
    const [a, b] = tokens;

    if (isVertical(a) || isHorizontal(b)) {
      return [tokens.slice(2), tokens.slice(0, 2)] satisfies [
        string[],
        string[],
      ];
    }

    return [tokens.slice(0, 2), tokens.slice(2)] satisfies [string[], string[]];
  }

  const [x = "50%", y = "50%"] = tokens;

  return [[x], [y]] satisfies [string[], string[]];
};

/**
 * Where the browser draws a background image in a `box`, from `background-size`,
 * `background-position` and the image's `natural` size; an image without one fills the box.
 * Each axis of the position places that percentage point of the image on that point of the box;
 * `right 10px` counts from the far edge, and browsers report it as `calc(100% - 10px)`.
 *
 * @param size - The computed `background-size` of one layer.
 * @param position - The computed `background-position` of one layer.
 * @param box - The box the background paints in.
 * @param natural - The image's own size, `null` when it has none.
 * @returns The image's drawn box, relative to `box`.
 */
export const imageRect = (
  size: string,
  position: string,
  box: Size,
  natural: Size | null
) => {
  const own =
    natural !== null && natural.w > 0 && natural.h > 0 ? natural : box;

  const drawn = drawnSize(size, box, own);
  const [xAxis, yAxis] = positionAxes(position);

  return {
    x: withoutNegativeZero(offsetOf(xAxis, box.w - drawn.w)),
    y: withoutNegativeZero(offsetOf(yAxis, box.h - drawn.h)),
    ...drawn,
  } satisfies Rect;
};

/**
 * The image transform that shows the image at `rect` in a `box`, for FigCraft's crop mode: it maps
 * the layer's unit box to the image's, and what falls outside the image stays empty.
 *
 * @param rect - Where the image is drawn, relative to `box`.
 * @param box - The layer's box.
 * @returns The image paint's transform.
 */
export const cropTransform = (rect: Rect, box: Size) => {
  const w = Math.max(rect.w, 1e-6) / Math.max(box.w, 1e-6);
  const h = Math.max(rect.h, 1e-6) / Math.max(box.h, 1e-6);

  return [
    1 / w,
    0,
    0,
    1 / h,
    -rect.x / box.w / w,
    -rect.y / box.h / h,
  ] satisfies Affine;
};

/**
 * Whether `background-repeat` tiles the image in either direction.
 *
 * @param repeat - The computed `background-repeat` of one layer.
 * @returns Whether either axis repeats.
 */
export const repeats = (repeat: string) =>
  repeat.split(/\s+/u).some((token) => token !== "no-repeat" && token !== "");

/**
 * A gradient drawn on one `tile` of a `box`'s background (`background-size` and
 * `background-position`), mapped onto the whole box: `null` when the tile doesn't repeat and
 * misses the box, as hover glows waiting off to one side do.
 *
 * @param gradient - The gradient paint, on the tile's box.
 * @param tile - Where the tile is drawn, relative to `box`.
 * @param box - The box the background paints in.
 * @param tiled - Whether `background-repeat` repeats the tile.
 * @returns The paint on the box, or `null`.
 */
export const gradientOnBox = (
  gradient: Paint,
  tile: Rect,
  box: Size,
  tiled: boolean
) => {
  const misses =
    tile.x >= box.w ||
    tile.y >= box.h ||
    tile.x + tile.w <= 0 ||
    tile.y + tile.h <= 0;

  if (!tiled && misses) {
    return null;
  }

  return paintInBox(
    gradient,
    { x: -tile.x, y: -tile.y, w: box.w, h: box.h },
    tile
  );
};

/**
 * The `background-size` that draws a replaced element's content the way its `object-fit` does,
 * for `imageRect`: `scale-down` shrinks like `contain` only when the content is larger than the
 * box, else keeps its own size like `none`.
 *
 * @param objectFit - The computed `object-fit`.
 * @param natural - The content's own size.
 * @param box - The element's box.
 * @returns The equivalent `background-size`.
 */
export const objectFitSize = (objectFit: string, natural: Size, box: Size) => {
  switch (objectFit) {
    case "contain":
    case "cover": {
      return objectFit;
    }

    case "none": {
      return "auto";
    }

    case "scale-down": {
      return natural.w > box.w || natural.h > box.h ? "contain" : "auto";
    }

    default: {
      return "100% 100%";
    }
  }
};

import type { Rgba } from "@/src/capture/model";

let probe: CanvasRenderingContext2D | null | undefined;

const probeContext = () => {
  if (probe === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    probe = canvas.getContext("2d", { willReadFrequently: true });
  }

  return probe;
};

const RGB =
  /^rgba?\(\s*(?<r>[\d.]+)[\s,]+(?<g>[\d.]+)[\s,]+(?<b>[\d.]+)(?:\s*[,/]\s*(?<a>[\d.]+)(?<percent>%?))?\s*\)$/iu;

const channel = (value: string) =>
  Math.min(255, Number.parseFloat(value)) / 255;

/**
 * An `rgb()` or `rgba()` colour, comma- or space-separated, as RGBA; `null` for anything else.
 * Computed styles give colours this way, so most colours never need the canvas.
 *
 * @param css - A colour as the computed style gives it.
 * @returns Each channel from 0 to 1, or `null`.
 */
export const parseRgb = (css: string) => {
  const groups = RGB.exec(css.trim())?.groups;

  if (
    groups?.r === undefined ||
    groups.g === undefined ||
    groups.b === undefined
  ) {
    return null;
  }

  const alpha =
    groups.a === undefined
      ? 1
      : Number.parseFloat(groups.a) / (groups.percent === "%" ? 100 : 1);

  return {
    r: channel(groups.r),
    g: channel(groups.g),
    b: channel(groups.b),
    a: Math.min(1, alpha),
  } satisfies Rgba;
};

const canvasColor = (css: string) => {
  const context = probeContext();

  if (!context) {
    return null;
  }

  try {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = css;
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;

    return { r: r / 255, g: g / 255, b: b / 255, a: a / 255 } satisfies Rgba;
  } catch {
    return null;
  }
};

/**
 * A CSS colour as RGBA; `null` for none, fully transparent, or what isn't a colour. `CSS.supports`
 * decides what is a colour, so no colour is mistaken for an invalid one.
 *
 * @param value - Any CSS colour: named, hex, `oklch()`, `color()` and the like are read back from a 1×1 canvas.
 * @returns Each channel from 0 to 1, or `null`.
 */
export const cssColor = (value: string) => {
  const css = value.trim();

  if (css === "" || css === "none" || css === "transparent") {
    return null;
  }

  const color =
    parseRgb(css) ?? (CSS.supports("color", css) ? canvasColor(css) : null);

  return color === null || color.a === 0 ? null : color;
};

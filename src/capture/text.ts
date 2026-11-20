import { cssColor } from "@/src/capture/color";
import { snapNode } from "@/src/capture/model";
import type { SnapNode, TextStyle } from "@/src/capture/model";
import {
  faceStyle,
  fontWeightOf,
  textAlignOf,
  textCaseOf,
  textDecorationOf,
  transformText,
} from "@/src/capture/style";

const px = (value: string): number => Number.parseFloat(value) || 0;

/** Input types whose value isn't text. */
const NON_TEXT_INPUTS = new Set([
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "file",
  "image",
  "range",
  "color",
]);

/** What a form control shows as text (its value, else its placeholder), or `null` for other elements. */
export const controlText = (el: Element): string | null => {
  if (el instanceof HTMLSelectElement) {
    return el.selectedOptions[0]?.text ?? "";
  }
  if (el instanceof HTMLTextAreaElement) {
    return el.value || el.placeholder;
  }
  if (el instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(el.type)) {
    return el.type === "password"
      ? "•".repeat(el.value.length)
      : el.value || el.placeholder;
  }
  return null;
};

/** The element's own text nodes that hold more than whitespace. */
export const ownTextNodes = (el: Element): Text[] =>
  [...el.childNodes].filter(
    (node): node is Text =>
      node instanceof Text && (node.nodeValue ?? "").trim() !== ""
  );

export interface TextRun {
  readonly chars: string;
  /** Relative to the element. */
  readonly box: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  };
  /** Whether the browser wrapped it onto more than one line. */
  readonly wraps: boolean;
}

/** A form control's text, placed inside its padding. */
export const controlRun = (
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  control: string
): TextRun => {
  const left = Number.parseFloat(style.paddingLeft) || 0;
  const top = Number.parseFloat(style.paddingTop) || 0;
  return {
    chars: control,
    box: {
      x: left,
      y: top,
      w: Math.max(1, rect.width - left),
      h: rect.height - top,
    },
    wraps: el instanceof HTMLTextAreaElement,
  };
};

/** How many lines the line boxes `rects` sit on. */
export const lineCount = (rects: Iterable<{ readonly top: number }>): number =>
  new Set(Array.from(rects, ({ top }) => Math.round(top))).size;

/** A text node as the browser laid it out, or `null` when it has no box (as in a `<textarea>`). */
export const textNodeRun = (
  node: Text,
  style: CSSStyleDeclaration,
  rect: DOMRect
): TextRun | null => {
  const range = node.ownerDocument.createRange();
  range.selectNodeContents(node);
  const box = range.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) {
    return null;
  }
  const wraps = lineCount(range.getClientRects()) > 1;
  // Wrapped text fills the element's content box: its widest line is narrower than the width it
  // wraps in, and in that narrower box FigCraft would wrap it again.
  const left = px(style.borderLeftWidth) + px(style.paddingLeft);
  const right = px(style.borderRightWidth) + px(style.paddingRight);
  return {
    chars: transformText(node.nodeValue ?? "", style.textTransform),
    box: {
      x: wraps ? left : box.left - rect.left,
      y: box.top - rect.top,
      w: wraps ? rect.width - left - right : box.width,
      h: box.height,
    },
    wraps,
  };
};

const firstFamily = (fontFamily: string): string => {
  const [first = ""] = (fontFamily === "" ? "sans-serif" : fontFamily).split(
    ","
  );
  const family = first.trim().replaceAll(/["']/gu, "");
  return family === "" ? "Inter" : family;
};

const length = (
  value: string,
  fallback: TextStyle["lineHeight"]
): TextStyle["lineHeight"] => {
  const number = Number.parseFloat(value);
  return Number.isFinite(number)
    ? { value: number, units: "PIXELS" }
    : fallback;
};

const BLACK = { r: 0, g: 0, b: 0, a: 1 };

export const textStyleOf = (
  chars: string,
  style: CSSStyleDeclaration,
  wraps: boolean
): TextStyle => ({
  chars,
  paragraphs: Math.max(1, chars.split("\n").length),
  // FigCraft may draw the text in a wider font than the page: a single line grows instead of
  // wrapping, and wrapped text grows taller instead of overflowing its box.
  autoResize: wraps ? "HEIGHT" : "WIDTH_AND_HEIGHT",
  family: firstFamily(style.fontFamily),
  style: faceStyle(
    fontWeightOf(style.fontWeight),
    style.fontStyle === "italic" || style.fontStyle === "oblique"
  ),
  size: Number.parseFloat(style.fontSize) || 16,
  lineHeight: length(style.lineHeight, { value: 100, units: "PERCENT" }),
  letterSpacing: length(style.letterSpacing, { value: 0, units: "PIXELS" }),
  case: textCaseOf(style.textTransform),
  decoration: textDecorationOf(style.textDecorationLine),
  alignH: textAlignOf(style.textAlign),
  color: cssColor(style.color) ?? BLACK,
});

/** A text layer for `run` in the element's style; `null` when it is only whitespace. */
export const textLayer = (
  run: TextRun,
  style: CSSStyleDeclaration
): SnapNode | null => {
  const chars = run.chars.replaceAll(/\s+/gu, " ").trim();
  if (chars === "") {
    return null;
  }
  return snapNode({
    kind: "TEXT",
    name: chars.slice(0, 60),
    x: run.box.x,
    y: run.box.y,
    w: run.box.w || 1,
    h: run.box.h || 1,
    text: textStyleOf(chars, style, run.wraps),
  });
};

/**
 * The layer for an element that only holds text, given its text layers as children: the text layer
 * itself when there is one, a frame holding them when there are several (lines split by `<br>`),
 * since text layers can't have children, and `null` when none was laid out.
 */
export const textElementLayer = (node: SnapNode): SnapNode | null => {
  const [only, ...more] = node.children;
  if (only === undefined) {
    return null;
  }
  if (more.length > 0) {
    node.kind = "FRAME";
    return node;
  }
  only.name = node.name;
  only.x += node.x;
  only.y += node.y;
  return only;
};

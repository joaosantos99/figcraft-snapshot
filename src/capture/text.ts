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
}

/**
 * The text the element shows: its control text placed inside its padding, or one run per text
 * node, measured where the browser laid it out.
 */
export const textRuns = (
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  control: string | null,
  textNodes: readonly Text[]
): TextRun[] => {
  if (control !== null && textNodes.length === 0) {
    const left = Number.parseFloat(style.paddingLeft) || 0;
    const top = Number.parseFloat(style.paddingTop) || 0;
    return [
      {
        chars: control,
        box: {
          x: left,
          y: top,
          w: Math.max(1, rect.width - left),
          h: rect.height - top,
        },
      },
    ];
  }
  const range = el.ownerDocument.createRange();
  const runs: TextRun[] = [];
  for (const node of textNodes) {
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (box.width !== 0 || box.height !== 0) {
      runs.push({
        chars: transformText(node.nodeValue ?? "", style.textTransform),
        box: {
          x: box.left - rect.left,
          y: box.top - rect.top,
          w: box.width,
          h: box.height,
        },
      });
    }
  }
  return runs;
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
  style: CSSStyleDeclaration
): TextStyle => ({
  chars,
  paragraphs: Math.max(1, chars.split("\n").length),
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
    text: textStyleOf(chars, style),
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

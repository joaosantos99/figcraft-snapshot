import { cssColor } from "@/src/capture/color";
import {
  boxChildren,
  isInput,
  isSelect,
  isText,
  isTextArea,
} from "@/src/capture/dom";
import { isFontAvailable, pickFamily, platformOf } from "@/src/capture/fonts";
import { snapNode } from "@/src/capture/model";
import type {
  CharacterStyle,
  LengthValue,
  Rgba,
  SnapNode,
  TextStyle,
} from "@/src/capture/model";
import {
  faceStyle,
  fontWeightOf,
  textAlignOf,
  textCaseOf,
  textDecorationOf,
} from "@/src/capture/style";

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

/**
 * What a form control shows as text (its value, else its placeholder), or `null` for other elements.
 *
 * @param el - Any element.
 * @returns The text, or `null` for an element that isn't a text control.
 */
export const controlText = (el: Element) => {
  if (isSelect(el)) {
    return el.selectedOptions[0]?.text ?? "";
  }

  if (isTextArea(el)) {
    return el.value || el.placeholder;
  }

  if (isInput(el) && !NON_TEXT_INPUTS.has(el.type)) {
    return el.type === "password"
      ? "•".repeat(el.value.length)
      : el.value || el.placeholder;
  }

  return null;
};

/**
 * The text of a form control that shows on the page, or `null` when it shows none. A placeholder
 * counts only when the browser draws it: a form can hide it (opacity 0) and stand the field's
 * label over the input instead, as GitHub's sign-up form does.
 *
 * @param el - Any element.
 * @returns The text shown, or `null`.
 */
export const controlTextShown = (el: Element) => {
  if (isSelect(el)) {
    return el.selectedOptions[0]?.text ?? "";
  }

  const control = controlText(el);

  if (control === null || control === "") {
    return null;
  }

  const hasValue = isTextArea(el)
    ? el.value !== ""
    : isInput(el) && el.value !== "";

  if (hasValue) {
    return control;
  }

  const placeholder = (el.ownerDocument.defaultView ?? window).getComputedStyle(
    el,
    "::placeholder"
  );

  const opacity = Number.parseFloat(placeholder.opacity);

  return placeholder.visibility !== "hidden" && opacity !== 0 ? control : null;
};

/**
 * The text nodes laid out in the element's own box that hold more than whitespace.
 *
 * @param el - Any element.
 * @returns Its non-blank text nodes, through shadow roots and slots.
 */
export const ownTextNodes = (el: Element) =>
  boxChildren(el).filter(
    (node): node is Text => isText(node) && (node.nodeValue ?? "").trim() !== ""
  );

/** The text an element shows, as one text layer: its characters, box and styled stretches. */
export interface TextRun {
  readonly chars: string;
  /** Relative to the element. */
  readonly box: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  };
  /** Whether FigCraft wraps it to its width, as a `<textarea>` does; else its lines end in breaks. */
  readonly wraps: boolean;
  /** Per UTF-16 unit: 0 for the element's style, else 1 + an index in `characterStyles`. */
  readonly characterStyleIds: readonly number[];
  readonly characterStyles: readonly CharacterStyle[];
}

/**
 * A form control's text, placed inside its padding.
 *
 * @param el - The form control.
 * @param style - Its computed style.
 * @param rect - Its border box.
 * @param control - The text it shows.
 * @returns The run, its whitespace collapsed; a `<textarea>`'s wraps.
 */
export const controlRun = (
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  control: string
) => {
  const left = Number.parseFloat(style.paddingLeft) || 0;
  const top = Number.parseFloat(style.paddingTop) || 0;

  return {
    chars: control.replaceAll(/\s+/gu, " ").trim(),
    box: {
      x: left,
      y: top,
      w: Math.max(1, rect.width - left),
      h: rect.height - top,
    },
    wraps: isTextArea(el),
    characterStyleIds: [],
    characterStyles: [],
  } satisfies TextRun;
};

/**
 * How many lines the line boxes `rects` sit on.
 *
 * @param rects - The boxes, by their tops.
 * @returns How many distinct rounded tops they have.
 */
export const lineCount = (rects: Iterable<{ readonly top: number }>) =>
  new Set(Array.from(rects, ({ top }) => Math.round(top))).size;

const lengthOf = (value: string, fallback: LengthValue) => {
  const number = Number.parseFloat(value);

  return Number.isFinite(number)
    ? ({ value: number, units: "PIXELS" } satisfies LengthValue)
    : fallback;
};

const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };

/**
 * The parts of a computed style that can change inside one text layer.
 *
 * @param style - An element's computed style.
 * @param doc - The element's document, whose fonts apply.
 * @returns The character style.
 */
export const characterStyleOf = (style: CSSStyleDeclaration, doc: Document) =>
  ({
    family: pickFamily(
      style.fontFamily,
      platformOf(navigator.userAgent),
      (family) => isFontAvailable(family, doc)
    ),
    style: faceStyle(
      fontWeightOf(style.fontWeight),
      style.fontStyle === "italic" || style.fontStyle === "oblique"
    ),
    size: Number.parseFloat(style.fontSize) || 16,
    letterSpacing: lengthOf(style.letterSpacing, { value: 0, units: "PIXELS" }),
    case: textCaseOf(style.textTransform),
    decoration: textDecorationOf(style.textDecorationLine),
    color: cssColor(style.color) ?? BLACK,
  }) satisfies CharacterStyle;

/**
 * The style of a text layer for `run`. FigCraft may draw the text in a wider font than the page:
 * lines grow instead of wrapping, and only text FigCraft must wrap itself keeps its width and
 * grows taller.
 *
 * @param run - The text.
 * @param style - The element's computed style.
 * @param doc - The element's document, whose fonts apply.
 * @returns The text layer's style.
 */
export const textStyleOf = (
  run: TextRun,
  style: CSSStyleDeclaration,
  doc: Document
) =>
  ({
    ...characterStyleOf(style, doc),
    chars: run.chars,
    paragraphs: Math.max(1, run.chars.split("\n").length),
    autoResize: run.wraps ? "HEIGHT" : "WIDTH_AND_HEIGHT",
    lineHeight: lengthOf(style.lineHeight, { value: 100, units: "PERCENT" }),
    alignH: textAlignOf(style.textAlign),
    characterStyleIds: run.characterStyleIds,
    characterStyles: run.characterStyles,
  }) satisfies TextStyle;

/**
 * A text layer for `run` in the element's style; `null` when it has no characters.
 *
 * @param run - The text.
 * @param style - The element's computed style.
 * @param doc - The element's document, whose fonts apply.
 * @returns The layer, or `null`.
 */
export const textLayer = (
  run: TextRun,
  style: CSSStyleDeclaration,
  doc: Document
) => {
  if (run.chars === "") {
    return null;
  }

  return snapNode({
    kind: "TEXT",
    name: (run.chars.split("\n")[0] ?? "").slice(0, 60),
    x: run.box.x,
    y: run.box.y,
    w: run.box.w || 1,
    h: run.box.h || 1,
    text: textStyleOf(run, style, doc),
  });
};

const spills = (child: SnapNode, node: SnapNode) =>
  child.x < 0 ||
  child.y < 0 ||
  child.x + child.w > node.w + 0.5 ||
  child.y + child.h > node.h + 0.5;

/**
 * The layer for an element that only holds text, given its text layers as children: the text layer
 * itself when there is one, taking the element's place, opacity, positioning and paint order; a
 * frame holding them when there are several (lines split by `<br>`), since text layers can't have
 * children, or when the element clips text that spills out of it; and `null` when none was laid
 * out.
 *
 * @param node - The element's layer, its text layers as children; changed in place.
 * @returns The layer to keep, or `null`.
 */
export const textElementLayer = (node: SnapNode) => {
  const [only, ...more] = node.children;

  if (only === undefined) {
    return null;
  }

  if (more.length > 0 || (node.clip && spills(only, node))) {
    node.kind = "FRAME";

    return node;
  }

  only.name = node.name;
  only.x += node.x;
  only.y += node.y;
  only.opacity *= node.opacity;
  only.positioned = node.positioned;
  only.paintOrder = node.paintOrder;

  return only;
};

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

const BUTTON_INPUTS = new Set(["button", "submit", "reset"]);

/**
 * Whether `el` is an `<input>` drawn as a button, its value the centred label.
 *
 * @param el - Any element.
 * @returns Whether it is a button, submit or reset input.
 */
export const isButtonInput = (el: Element): el is HTMLInputElement =>
  isInput(el) && BUTTON_INPUTS.has(el.type);

const NON_TEXT_INPUTS = new Set([
  "checkbox",
  "radio",
  ...BUTTON_INPUTS,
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

  if (isButtonInput(el)) {
    return el.value;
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
 * @param children - Its children as laid out, when already read.
 * @returns Its non-blank text nodes, through shadow roots and slots.
 */
export const ownTextNodes = (
  el: Element,
  children: readonly Node[] = boxChildren(el)
) =>
  children.filter(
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
  /** The address of the link all of it sits in, when it does. */
  readonly link?: string;
  /** The computed `line-height` its lines are drawn at, when it isn't the element's own. */
  readonly lineHeight?: string;
}

const px = (value: string) => Number.parseFloat(value) || 0;

/** The parts of a computed style that place a form control's text. */
export type ControlBoxStyle = Pick<
  CSSStyleDeclaration,
  | "borderTopWidth"
  | "borderBottomWidth"
  | "borderLeftWidth"
  | "paddingTop"
  | "paddingBottom"
  | "paddingLeft"
  | "fontSize"
  | "lineHeight"
>;

/**
 * A form control's text, placed inside its border and padding: a `<textarea>`'s from the top, a
 * single line centred in the content box, where the browser draws it.
 *
 * @param el - The form control.
 * @param style - Its computed style.
 * @param rect - Its border box.
 * @param control - The text it shows.
 * @param textStyle - The computed style its text is drawn in, whose font and line height place it.
 * @returns The run, its whitespace collapsed; a `<textarea>`'s wraps.
 */
export const controlRun = (
  el: Element,
  style: ControlBoxStyle,
  rect: Pick<DOMRect, "width" | "height">,
  control: string,
  textStyle: Pick<CSSStyleDeclaration, "fontSize" | "lineHeight"> = style
) => {
  const left = px(style.borderLeftWidth) + px(style.paddingLeft);
  const top = px(style.borderTopWidth) + px(style.paddingTop);
  const bottom = px(style.borderBottomWidth) + px(style.paddingBottom);
  const content = Math.max(0, rect.height - top - bottom);
  const wraps = isTextArea(el);
  const size = Number.parseFloat(textStyle.fontSize) || 16;

  const line = Math.min(
    content,
    Number.parseFloat(textStyle.lineHeight) || size * 1.2
  );

  return {
    chars: control.replaceAll(/\s+/gu, " ").trim(),
    box: {
      x: left,
      y: wraps ? top : top + (content - line) / 2,
      w: Math.max(1, rect.width - left),
      h: wraps ? content : line,
    },
    wraps,
    characterStyleIds: [],
    characterStyles: [],
  } satisfies TextRun;
};

/**
 * The style a form control draws its text in: its `::placeholder`'s while it shows its
 * placeholder, which pages colour apart from typed text, else its own.
 *
 * @param el - The form control.
 * @param style - Its computed style.
 * @returns The computed style its text is drawn in.
 */
export const controlTextStyle = (el: Element, style: CSSStyleDeclaration) => {
  const showsPlaceholder =
    (isInput(el) || isTextArea(el)) && el.value === "" && el.placeholder !== "";

  return showsPlaceholder
    ? (el.ownerDocument.defaultView ?? window).getComputedStyle(
        el,
        "::placeholder"
      )
    : style;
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

const TRANSPARENT: Rgba = { r: 0, g: 0, b: 0, a: 0 };

const isTransparent = (color: string | undefined) =>
  color !== undefined && color.trim() !== "" && cssColor(color) === null;

const shownDecoration = (
  style: Pick<CSSStyleDeclaration, "textDecorationLine" | "textDecorationColor">
) =>
  isTransparent(style.textDecorationColor)
    ? "NONE"
    : textDecorationOf(style.textDecorationLine);

const fillColor = (
  style: Pick<CSSStyleDeclaration, "color" | "webkitTextFillColor">
) => {
  const fill = style.webkitTextFillColor || style.color;

  return isTransparent(fill) ? TRANSPARENT : (cssColor(fill) ?? BLACK);
};

/** The parts of a computed style a character style reads. */
export type CharacterStyleSource = Pick<
  CSSStyleDeclaration,
  | "fontFamily"
  | "fontWeight"
  | "fontStyle"
  | "fontSize"
  | "letterSpacing"
  | "textTransform"
  | "textDecorationLine"
  | "textDecorationColor"
  | "color"
  | "webkitTextFillColor"
>;

/**
 * The parts of a computed style that can change inside one text layer.
 *
 * @param style - An element's computed style.
 * @param doc - The element's document, whose fonts apply.
 * @returns The character style.
 */
export const characterStyleOf = (style: CharacterStyleSource, doc: Document) =>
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
    decoration: shownDecoration(style),
    color: fillColor(style),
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
    maxLines: 0,
    lineHeight: lengthOf(run.lineHeight ?? style.lineHeight, {
      value: 100,
      units: "PERCENT",
    }),
    alignH: textAlignOf(style.textAlign),
    characterStyleIds: run.characterStyleIds,
    characterStyles: run.characterStyles,
    ...(run.link !== undefined && { link: run.link }),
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

/** The parts of a computed style that end overflowing text in an ellipsis. */
export type EllipsisStyle = Pick<
  CSSStyleDeclaration,
  | "textOverflow"
  | "overflowX"
  | "direction"
  | "paddingRight"
  | "borderRightWidth"
>;

/**
 * Ends an element's single line of text in an ellipsis where the browser does
 * (`text-overflow: ellipsis` on an element clipping its overflow): a line that runs past the
 * element's right content edge is cut there and kept to one line, which FigCraft ends in "…".
 * Text that fits, wraps, sits beside other layers or runs right to left is left as it is.
 *
 * @param node - The element's layer, its text layer as only child, relative to it; changed in place.
 * @param style - The element's computed style.
 * @param scale - The element's scale.
 */
export const ellipsize = (
  node: SnapNode,
  style: EllipsisStyle,
  scale: number
) => {
  const [only, ...more] = node.children;

  if (
    style.textOverflow !== "ellipsis" ||
    style.overflowX === "visible" ||
    style.direction === "rtl" ||
    more.length > 0 ||
    only?.text?.autoResize !== "WIDTH_AND_HEIGHT"
  ) {
    return;
  }

  const right =
    node.w - (px(style.paddingRight) + px(style.borderRightWidth)) * scale;

  if (only.x + only.w <= right + 0.5) {
    return;
  }

  only.w = Math.max(1, right - only.x);
  only.text = { ...only.text, autoResize: "HEIGHT", maxLines: 1 };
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
  only.blend = node.blend;
  only.positioned = node.positioned;
  only.paintOrder = node.paintOrder;

  return only;
};

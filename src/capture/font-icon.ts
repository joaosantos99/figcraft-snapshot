import { boxChildren, isElement, isText, styleOf } from "@/src/capture/dom";
import { familyList } from "@/src/capture/fonts";
import { pngBytes } from "@/src/capture/images";

const PRIVATE_USE =
  /^[\uE000-\uF8FF\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}]$/u;

const QUOTED_GLYPH = /^(?<quote>["'])(?<glyph>[\s\S])\k<quote>$/u;

/**
 * Recognizes a single private-use character in computed CSS content.
 * @param content - The computed `content` value.
 * @returns The character, or `null` for other generated content.
 */
export const privateUseGlyph = (content: string) => {
  const glyph = QUOTED_GLYPH.exec(content)?.groups?.glyph;

  return glyph !== undefined && PRIVATE_USE.test(glyph) ? glyph : null;
};

const hasContent = (style: CSSStyleDeclaration) =>
  style.display !== "none" &&
  !["", "none", "normal", '""'].includes(style.content);

/**
 * Finds a lone in-flow font icon on a dedicated host.
 * @param el - The candidate host.
 * @returns The glyph and pseudo style, or `null` for an unsupported host.
 */
export const fontIconOf = (el: Element) => {
  if (
    boxChildren(el).some(
      (child) =>
        isElement(child) ||
        (isText(child) && (child.nodeValue ?? "").trim() !== "")
    )
  ) {
    return null;
  }

  const before = styleOf(el, "::before");
  const after = styleOf(el, "::after");
  const hasBefore = hasContent(before);

  if (hasBefore === hasContent(after)) {
    return null;
  }

  const style = hasBefore ? before : after;
  const glyph = privateUseGlyph(style.content);

  return glyph !== null &&
    style.visibility === "visible" &&
    Number(style.opacity) > 0 &&
    style.position === "static" &&
    style.transform === "none" &&
    style.clipPath === "none" &&
    ["inline", "inline-block"].includes(style.display)
    ? { glyph, style }
    : null;
};

const px = (value: string) => Number.parseFloat(value) || 0;

const canvasFont = (style: CSSStyleDeclaration) =>
  `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

const lineBaseline = (metric: TextMetrics, lineHeight: string) => {
  const ascent = metric.fontBoundingBoxAscent;
  const descent = metric.fontBoundingBoxDescent;
  const height = lineHeight === "normal" ? ascent + descent : px(lineHeight);

  return (height + ascent - descent) / 2;
};

const inkMetrics = (context: CanvasRenderingContext2D, glyph: string) => {
  const m = context.measureText(glyph);

  return [
    m.width,
    m.actualBoundingBoxLeft,
    m.actualBoundingBoxRight,
    m.actualBoundingBoxAscent,
    m.actualBoundingBoxDescent,
  ];
};

const textStart = (host: CSSStyleDeclaration, free: number) => {
  const align = host.textAlign;
  const rtl = host.direction === "rtl";

  const alignRight =
    align === "right" ||
    (align === "end" && !rtl) ||
    (align === "start" && rtl);

  return align === "center" ? free / 2 : Number(alignRight) * free;
};

/**
 * Renders a loaded icon glyph as a PNG, cropped to its measured ink bounds.
 * @param el - The dedicated icon host.
 * @param host - Its computed style.
 * @param rect - Its on-page box.
 * @param scale - Its effective CSS scale.
 * @returns A PNG source and its placement relative to the host, or `null`.
 */
export const fontIconImage = (
  el: Element,
  host: CSSStyleDeclaration,
  rect: DOMRect,
  scale: number
) => {
  const icon = fontIconOf(el);

  if (
    icon === null ||
    rect.width <= 0 ||
    rect.height <= 0 ||
    host.transform !== "none" ||
    !["inline", "inline-block", "block"].includes(host.display) ||
    host.writingMode !== "horizontal-tb"
  ) {
    return null;
  }

  const { glyph, style } = icon;
  const doc = el.ownerDocument;
  const [family] = familyList(style.fontFamily);

  if (
    family === undefined ||
    ![...doc.fonts].some(
      (face) =>
        face.status === "loaded" &&
        familyList(face.family)[0]?.toLowerCase() === family.toLowerCase()
    )
  ) {
    return null;
  }

  const preferred = canvasFont(style);

  if (!doc.fonts.check(preferred, glyph)) {
    return null;
  }

  const canvas = doc.createElement("canvas");
  const context = canvas.getContext("2d");

  if (context === null) {
    return null;
  }

  context.font = preferred;
  // WARNING: A literal U+FFFF in the minified script makes Chrome reject content script injection.
  const missingGlyph = inkMetrics(context, String.fromCodePoint(0xff_ff));

  if (
    inkMetrics(context, glyph).every(
      (metric, index) => metric === missingGlyph.at(index)
    )
  ) {
    return null;
  }

  const metric = context.measureText(glyph);
  const left = Math.floor(-metric.actualBoundingBoxLeft);
  const right = Math.ceil(metric.actualBoundingBoxRight);
  const top = Math.floor(-metric.actualBoundingBoxAscent);
  const bottom = Math.ceil(metric.actualBoundingBoxDescent);
  const w = right - left;
  const h = bottom - top;

  if (!(w > 0 && h > 0 && w <= 512 && h <= 512)) {
    return null;
  }

  const insetLeft = px(host.paddingLeft) + px(host.borderLeftWidth);
  const insetRight = px(host.paddingRight) + px(host.borderRightWidth);
  const insetTop = px(host.paddingTop) + px(host.borderTopWidth);
  const insetBottom = px(host.paddingBottom) + px(host.borderBottomWidth);

  const spacing = [
    style.marginLeft,
    style.paddingLeft,
    style.borderLeftWidth,
    style.marginRight,
    style.paddingRight,
    style.borderRightWidth,
  ];

  if (spacing.some((value) => !value.endsWith("px"))) {
    return null;
  }

  const pseudoLeft =
    px(style.marginLeft) + px(style.paddingLeft) + px(style.borderLeftWidth);

  const pseudoRight =
    px(style.marginRight) + px(style.paddingRight) + px(style.borderRightWidth);

  const free = Math.max(
    0,
    rect.width / scale -
      insetLeft -
      insetRight -
      pseudoLeft -
      pseudoRight -
      metric.width
  );

  const start = textStart(host, free);

  context.font = canvasFont(host);

  const baseline =
    insetTop +
    (host.display === "inline"
      ? (rect.height / scale -
          insetTop -
          insetBottom +
          metric.fontBoundingBoxAscent -
          metric.fontBoundingBoxDescent) /
        2
      : Math.max(
          lineBaseline(metric, style.lineHeight),
          lineBaseline(context.measureText(" "), host.lineHeight)
        ));

  if (!Number.isFinite(baseline)) {
    return null;
  }

  return {
    x: (insetLeft + start + pseudoLeft + left) * scale,
    y: (baseline + top) * scale,
    w: w * scale,
    h: h * scale,
    source: async () => {
      canvas.width = w * 2;
      canvas.height = h * 2;
      context.scale(2, 2);
      context.font = preferred;
      context.textAlign = "left";
      context.fillStyle = style.color;
      context.globalAlpha = Number(style.opacity);
      context.fillText(glyph, -left, -top);

      return await pngBytes(canvas);
    },
  };
};

import { autoLayoutOf } from "@/src/capture/autolayout";
import {
  ancestorBackgrounds,
  nearestColor,
  onBackground,
  pageCanvasColor,
} from "@/src/capture/background";
import {
  cropTransform,
  backgroundLayers,
  gradientOnBox,
  objectFitSize,
  layerAt,
  imageRect,
  repeats,
} from "@/src/capture/background-image";
import type { Size } from "@/src/capture/background-image";
import { clipPathOutline, UNREADABLE } from "@/src/capture/clip-path";
import { cssColor, stopColor } from "@/src/capture/color";
import {
  boxChildren,
  isCanvas,
  isElement,
  isIframe,
  isImage,
  isText,
  isVideo,
  styleOf,
} from "@/src/capture/dom";
import { filterEffects } from "@/src/capture/filter";
import { holdsFixed, liftedLayer } from "@/src/capture/fixed";
import { fontIconImage } from "@/src/capture/font-icon";
import { textWidth } from "@/src/capture/fonts";
import { backgroundUrl, gradientPaint } from "@/src/capture/gradient";
import type { ImageSource } from "@/src/capture/images";
import {
  ImageStore,
  canvasSource,
  imageElementSource,
  inlineSvgSource,
  maskedColorSource,
  naturalSize,
  standaloneSvgElement,
  videoSource,
} from "@/src/capture/images";
import { inlineItems, inlineRuns } from "@/src/capture/inline";
import { layoutOf, markFlow, paddingOf } from "@/src/capture/layout";
import { listOrdinal, markerText } from "@/src/capture/marker";
import { maskedBy } from "@/src/capture/mask";
import { snapNode } from "@/src/capture/model";
import type {
  Effect,
  Layout,
  NodeKind,
  Paint,
  SnapNode,
  Stroke,
} from "@/src/capture/model";
import { pseudoBox } from "@/src/capture/pseudo";
import { revealPage, scrolledTo } from "@/src/capture/reveal";
import { ringStroke, shadowEffects } from "@/src/capture/shadow";
import {
  isStackingContext,
  ownPaintOrder,
  paintOrderOf,
  paintOrdered,
  standAsideEmpty,
} from "@/src/capture/stacking";
import {
  blendOf,
  isCollapsed,
  outlineStroke,
  radiusOf,
  scaleModeOf,
  sizeLimits,
  strokeFrom,
} from "@/src/capture/style";
import {
  isSvgRoot,
  outlineLayer,
  svgMarkup,
  svgMarkupNodes,
  svgSourceLooksLikeSvg,
  trySpriteVectorNodes,
  trySvgVectorNodes,
} from "@/src/capture/svg-vector";
import {
  characterStyleOf,
  controlRun,
  controlTextStyle,
  controlTextShown,
  ownTextNodes,
  ellipsize,
  textElementLayer,
  textLayer,
} from "@/src/capture/text";
import { clipsToText, fillTextWith } from "@/src/capture/text-clip";
import {
  hasInlineStyle,
  turnLayer,
  turnOf,
  turnsUnshown,
  unturn,
} from "@/src/capture/turn";
import {
  ancestorScale,
  isScaled,
  ownScale,
  scaleTextLayer,
  scaledLayout,
  scaledPadding,
  scaledRadius,
  scaledStroke,
} from "@/src/capture/zoom";
import type { ArchiveImage } from "@/src/fig/archive";

const PICKER_OVERLAY_TAG = "FIGCRAFT-SNAPSHOT";

const DEBUG_PANEL_TAG = "FIGCRAFT-SNAPSHOT-DEBUG";

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "LINK",
  "META",
  "TITLE",
  "TEMPLATE",
  "BASE",
  "HEAD",
  "BR",
  "SOURCE",
  "TRACK",
  "WBR",
  "AREA",
  "MAP",
  "OBJECT",
  "EMBED",
  "PARAM",
  "COL",
  "COLGROUP",
  PICKER_OVERLAY_TAG,
  DEBUG_PANEL_TAG,
]);

const MAX_DEPTH = 100;

const px = (value: string) => Number.parseFloat(value) || 0;

const TOO_DEEP = `layers nested more than ${MAX_DEPTH} deep were left out`;

/** The warning for iframes whose page can't be read: from another site, without permission. */
export const OTHER_SITE_FRAME = "iframes from other sites were left out";

const TURNED = "rotated or skewed elements were pasted straight";

const CLIP_LEFT_OUT =
  "clip paths other than circle, ellipse, inset, polygon and path were left out";

const MASK_FILL: Paint = {
  type: "SOLID",
  color: { r: 0, g: 0, b: 0, a: 1 },
  opacity: 1,
};

const FILTER_LEFT_OUT = "filters other than blur and drop-shadow were left out";

const CANVAS_LEFT_OUT =
  "a canvas was left out (blank or WebGL, which the browser doesn't keep to read)";

const IMAGE_LEFT_OUT =
  "an image was left out (cross-origin without CORS, or too slow)";

/** What a pick captured: the layer tree, the images its fills point to, and what was left out. */
export interface Capture {
  readonly root: SnapNode;
  readonly images: ImageStore;
  /** What was left out, once each. */
  readonly warnings: readonly string[];
}

/**
 * Names an element's layer: its id, else its tag; the page's title for the whole page.
 *
 * @param el - The element.
 * @returns The name, at most 120 characters.
 */
export const layerName = (el: Element) => {
  const doc = el.ownerDocument;

  if (el === doc.documentElement) {
    return (doc.title.trim() || doc.location.hostname || "Page").slice(0, 120);
  }

  return (el.id || el.tagName.toLowerCase()).slice(0, 120);
};

const strokeOf = (style: CSSStyleDeclaration) =>
  strokeFrom(
    [
      [style.borderTopWidth, style.borderTopColor, style.borderTopStyle],
      [style.borderRightWidth, style.borderRightColor, style.borderRightStyle],
      [
        style.borderBottomWidth,
        style.borderBottomColor,
        style.borderBottomStyle,
      ],
      [style.borderLeftWidth, style.borderLeftColor, style.borderLeftStyle],
    ].map(([width = "", color = "", lineStyle = ""]) => ({
      width: Number.parseFloat(width) || 0,
      color: cssColor(color),
      style: lineStyle,
    }))
  );

const pseudoLayer = async (
  walker: Walker,
  el: Element,
  host: CSSStyleDeclaration,
  rect: DOMRect,
  which: "::before" | "::after"
) => {
  const style = styleOf(el, which);

  const box = pseudoBox(style, {
    w: rect.width,
    h: rect.height,
    borderTop: px(host.borderTopWidth),
    borderRight: px(host.borderRightWidth),
    borderBottom: px(host.borderBottomWidth),
    borderLeft: px(host.borderLeftWidth),
  });

  if (
    box === null ||
    style.visibility === "hidden" ||
    isCollapsed(style.transform)
  ) {
    return null;
  }

  const stroke = strokeOf(style);
  const opacity = Number.parseFloat(style.opacity);

  if (opacity === 0) {
    return null;
  }

  const fills = await walker.backgroundFills(style, box);

  if (fills.length === 0 && stroke === null) {
    return null;
  }

  return snapNode({
    kind: "ROUNDED_RECTANGLE",
    name: which,
    ...box,
    opacity: Number.isFinite(opacity) ? opacity : 1,
    radius: radiusOf(style, box.w, box.h),
    fills,
    stroke,
    positioned: true,
    paintOrder: ownPaintOrder(style, false),
  });
};

const markerLayer = (
  el: Element,
  style: CSSStyleDeclaration,
  doc: Document
) => {
  if (
    style.display !== "list-item" ||
    style.listStylePosition !== "outside" ||
    style.listStyleImage !== "none"
  ) {
    return null;
  }

  const text = markerText(style.listStyleType, listOrdinal(el));
  const marker = styleOf(el, "::marker");

  if (text === null || marker.content === "none") {
    return null;
  }

  const chars = text.trimEnd();
  const size = Number.parseFloat(marker.fontSize) || 16;
  const lineHeight = px(marker.lineHeight) || size * 1.2;

  const run = {
    chars,
    box: {
      x:
        px(style.borderLeftWidth) +
        px(style.paddingLeft) -
        (textWidth(text, marker, doc) ?? size * text.length * 0.5),
      y: px(style.borderTopWidth) + px(style.paddingTop),
      w: textWidth(chars, marker, doc) ?? size * chars.length * 0.5,
      h: lineHeight,
    },
    wraps: false,
    characterStyleIds: [],
    characterStyles: [],
  };

  const layer = textLayer(run, marker, doc);

  if (layer) {
    layer.name = "::marker";
    layer.positioned = true;
  }

  return layer;
};

const generatedLayers = async (
  walker: Walker,
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  scale: number
) => {
  const positioned = style.position !== "static";
  const marker = markerLayer(el, style, el.ownerDocument);

  const before = positioned
    ? await pseudoLayer(walker, el, style, rect, "::before")
    : null;

  const after = positioned
    ? await pseudoLayer(walker, el, style, rect, "::after")
    : null;

  const icon = fontIconImage(el, style, rect, scale);

  const paint =
    icon === null ? null : await walker.images.paint(icon.source, "STRETCH");

  const glyph =
    icon !== null && paint !== null
      ? snapNode({
          kind: "ROUNDED_RECTANGLE",
          name: "Font icon",
          x: icon.x,
          y: icon.y,
          w: icon.w,
          h: icon.h,
          fills: [paint],
        })
      : null;

  return {
    under: [marker, before, glyph].filter((layer) => layer !== null),
    over: after ? [after] : [],
  };
};

const canvasFill = (doc: Document) => {
  const color =
    doc.body === null ? null : cssColor(styleOf(doc.body).backgroundColor);

  const fills: Paint[] = color
    ? [{ type: "SOLID", color: { ...color, a: 1 }, opacity: color.a }]
    : [];

  return fills;
};

const fillViewport = (page: SnapNode, width: number, height: number) => {
  page.w = Math.max(page.w, width);
  page.h = Math.max(page.h, height);

  return page;
};

/** The parts of an iframe's style that edge the page it shows. */
export type FrameStyle = Pick<
  CSSStyleDeclaration,
  | "borderTopWidth"
  | "borderRightWidth"
  | "borderBottomWidth"
  | "borderLeftWidth"
  | "paddingTop"
  | "paddingRight"
  | "paddingBottom"
  | "paddingLeft"
>;

/**
 * Sizes an iframe's layer to hold its whole page, so what its scroll was hiding pastes too.
 *
 * @param style - The iframe's border and padding widths.
 * @param content - How far the page inside reaches (its scroll extent).
 * @returns The layer's size: the content with the iframe's border and padding around it.
 */
export const frameFit = (
  style: FrameStyle,
  content: { readonly w: number; readonly h: number }
) => ({
  w:
    px(style.borderLeftWidth) +
    px(style.paddingLeft) +
    content.w +
    px(style.paddingRight) +
    px(style.borderRightWidth),
  h:
    px(style.borderTopWidth) +
    px(style.paddingTop) +
    content.h +
    px(style.paddingBottom) +
    px(style.borderBottomWidth),
});

const childElements = (el: Element, children = boxChildren(el)) =>
  children.filter(
    (child): child is Element =>
      isElement(child) && !SKIP_TAGS.has(child.tagName)
  );

const isSizeless = (rect: DOMRect) => rect.width === 0 && rect.height === 0;

const clipsOverflow = (style: CSSStyleDeclaration) =>
  style.overflowX !== "visible" || style.overflowY !== "visible";

/** The parts of an element that say whether its layer clips its content. */
export interface ClipBox {
  readonly overflowX: string;
  readonly overflowY: string;
  readonly scrollWidth: number;
  readonly scrollHeight: number;
  readonly clientWidth: number;
  readonly clientHeight: number;
}

/**
 * Decides whether an element's layer clips its content: any `overflow` but `visible` (`hidden`,
 * `clip`, `auto`, `scroll`). A layer clips both ways, so an element clipping one axis only
 * (`overflow-x: clip`) clips when that hides more than it cuts: less spills past it along the
 * other axis than it hides.
 *
 * @param box - The element's overflow and scroll and client sizes.
 * @returns Whether the layer clips.
 */
export const clipsContent = (box: ClipBox) => {
  const x = box.overflowX !== "visible";
  const y = box.overflowY !== "visible";
  const spillX = Math.max(0, box.scrollWidth - box.clientWidth);
  const spillY = Math.max(0, box.scrollHeight - box.clientHeight);

  if (x && y) {
    return true;
  }

  if (x) {
    return spillY < spillX;
  }

  if (y) {
    return spillX < spillY;
  }

  return false;
};

/**
 * The two properties a hiding `clip` comes from, read off a computed style (`clip` is deprecated,
 * but the screen-reader-only rules that use it still reach the page).
 */
export interface ClipStyle {
  readonly clip: string;
  readonly clipPath: string;
}

/**
 * Spots a `clip` or `clip-path` that shows nothing of the element, whatever its size: the
 * screen-reader-only pattern (`clip: rect(0, 0, 0, 0)`, `clip-path: inset(50%)` or more on every
 * side, a circle or ellipse of radius 0), where the box is still laid out and its text reports
 * full rectangles.
 *
 * @param style - The element's computed `clip` and `clip-path`.
 * @returns Whether the element is clipped away entirely.
 */
export const clippedAway = (style: ClipStyle) => {
  const rect = /^rect\((?<sides>[^)]*)\)$/u.exec(style.clip)?.groups?.sides;

  if (rect !== undefined) {
    const sides = rect.split(/[\s,]+/u).map((side) => Number.parseFloat(side));

    if (sides.length === 4 && sides.every((side) => side === 0)) {
      return true;
    }
  }

  if (/^(?:circle|ellipse)\(\s*0(?![\d.])/u.test(style.clipPath)) {
    return true;
  }

  const inset = /^inset\((?<sides>[^)]+)\)$/u.exec(style.clipPath)?.groups
    ?.sides;

  if (inset?.includes("%") !== true) {
    return false;
  }

  const sides = inset
    .trim()
    .split(/[\s,]+/u)
    .map((side) => Number.parseFloat(side));

  return sides.length > 0 && sides.every((side) => side >= 50);
};

const isShown = (el: Element, style: CSSStyleDeclaration, rect: DOMRect) =>
  !SKIP_TAGS.has(el.tagName) &&
  style.display !== "none" &&
  style.visibility !== "hidden" &&
  Number.parseFloat(style.opacity) !== 0 &&
  !isCollapsed(style.transform) &&
  !clippedAway(style) &&
  (el.checkVisibility?.({
    contentVisibilityAuto: true,
    opacityProperty: true,
    visibilityProperty: true,
  }) ??
    true) &&
  (!isSizeless(rect) ||
    (!clipsOverflow(style) && childElements(el).length > 0));

const drawnRadius = (
  style: CSSStyleDeclaration,
  rect: DOMRect,
  scale: number
) =>
  isScaled(scale)
    ? scaledRadius(
        radiusOf(style, rect.width / scale, rect.height / scale),
        scale
      )
    : radiusOf(style, rect.width, rect.height);

const inlineOf = (
  el: Element,
  style: CSSStyleDeclaration,
  control: string | null,
  children: readonly Node[]
) => (control === null ? inlineItems(el, style, children) : null);

const outlineOf = (style: CSSStyleDeclaration) =>
  outlineStroke({
    width: Number.parseFloat(style.outlineWidth) || 0,
    color: cssColor(style.outlineColor),
    style: style.outlineStyle,
  });

const drawnStroke = (
  style: CSSStyleDeclaration,
  scale: number,
  border: Stroke | null
) =>
  scaledStroke(
    border ?? ringStroke(style.boxShadow) ?? outlineOf(style),
    scale
  );

const backdropFilterOf = (style: CSSStyleDeclaration) =>
  style.backdropFilter ||
  style.getPropertyValue("-webkit-backdrop-filter") ||
  "none";

const scaledEffect = (effect: Effect, scale: number) =>
  "radius" in effect
    ? ({ ...effect, radius: effect.radius * scale } satisfies Effect)
    : ({
        ...effect,
        x: effect.x * scale,
        y: effect.y * scale,
        blur: effect.blur * scale,
        spread: effect.spread * scale,
      } satisfies Effect);

const drawnEffects = (
  style: CSSStyleDeclaration,
  scale: number,
  border: Stroke | null
) =>
  [
    ...shadowEffects(style.boxShadow, border === null),
    ...filterEffects(style.filter, backdropFilterOf(style)).effects,
  ].map((effect) => (isScaled(scale) ? scaledEffect(effect, scale) : effect));

const paintsEffect = (effects: readonly Effect[]) =>
  effects.some((effect) => effect.type !== "FOREGROUND_BLUR");

const placement = (
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  parent: DOMRect,
  parentLayout: Layout | null,
  scale: number,
  border: Stroke | null
) => {
  const opacity = Number.parseFloat(style.opacity);

  const positioned =
    style.position === "absolute" || style.position === "fixed";

  return {
    x: rect.left - parent.left,
    y: rect.top - parent.top,
    w: rect.width,
    h: rect.height,
    opacity: Number.isFinite(opacity) ? opacity : 1,
    blend: blendOf(style.mixBlendMode),
    radius: drawnRadius(style, rect, scale),
    effects: drawnEffects(style, scale, border),
    limits: sizeLimits(style, scale),
    clip: clipsContent({
      overflowX: style.overflowX,
      overflowY: style.overflowY,
      scrollWidth: el.scrollWidth,
      scrollHeight: el.scrollHeight,
      clientWidth: el.clientWidth,
      clientHeight: el.clientHeight,
    }),
    positioned,
    paintOrder: ownPaintOrder(style, parentLayout !== null),
    ...flexChild(style, positioned ? null : parentLayout),
  };
};

const alignControlText = (
  text: SnapNode,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  textStyle: CSSStyleDeclaration,
  doc: Document
) => {
  const align = style.textAlign;
  const centred = align === "center" || align === "-webkit-center";

  if (
    (!centred && align !== "right" && align !== "end") ||
    text.text?.autoResize !== "WIDTH_AND_HEIGHT"
  ) {
    return;
  }

  const width = textWidth(text.text.chars, textStyle, doc);

  if (width === null) {
    return;
  }

  const left = px(style.borderLeftWidth) + px(style.paddingLeft);
  const right = px(style.borderRightWidth) + px(style.paddingRight);
  const content = Math.max(0, rect.width - left - right);
  text.x = left + (centred ? (content - width) / 2 : content - width);
  text.w = width;
};

const inlineTextLayers = (
  el: Element,
  inline: Parameters<typeof inlineRuns>[0],
  style: CSSStyleDeclaration,
  rect: DOMRect,
  scale: number
) => {
  const doc = el.ownerDocument;

  return inlineRuns(
    inline,
    style,
    rect,
    (inner) => characterStyleOf(inner, doc),
    true
  ).flatMap((run) => {
    const layer = textLayer(run, style, doc);

    return layer ? scaleTextLayer(layer, scale) : [];
  });
};

const backgroundColorFill = (style: CSSStyleDeclaration) => {
  const background = cssColor(style.backgroundColor);

  return background
    ? [
        {
          type: "SOLID",
          color: { ...background, a: 1 },
          opacity: background.a,
        } satisfies Paint,
      ]
    : [];
};

const contentBox = (style: CSSStyleDeclaration, rect: DOMRect) => {
  const [top, right, bottom, left] = paddingOf(style);

  return {
    x: left,
    y: top,
    width: Math.max(0, rect.width - left - right),
    height: Math.max(0, rect.height - top - bottom),
  };
};

const placedIn = (
  nodes: readonly SnapNode[],
  box: { readonly x: number; readonly y: number }
) => nodes.map((node) => ({ ...node, x: node.x + box.x, y: node.y + box.y }));

const svgImageLayer = async (el: HTMLImageElement, parent: DOMRect) => {
  const src = el.currentSrc || el.src;

  const markup =
    src.length > 0 && svgSourceLooksLikeSvg(src) ? await svgMarkup(src) : null;

  if (markup === null) {
    return null;
  }

  const rect = el.getBoundingClientRect();
  const style = styleOf(el);
  const content = contentBox(style, rect);
  const vectors = svgMarkupNodes(markup, content);
  const border = strokeOf(style);

  if (vectors === null || vectors.length === 0) {
    return null;
  }

  const alt = el.getAttribute("alt")?.trim() ?? "";

  return snapNode({
    kind: "FRAME",
    name: alt === "" ? layerName(el) : alt,
    ...placement(el, style, rect, parent, null, 1, border),
    fills: backgroundColorFill(style),
    stroke: drawnStroke(style, 1, border),
    layout: null,
    children: placedIn(vectors, content),
  });
};

interface Contents {
  readonly isRoot: boolean;
  readonly hasElementChildren: boolean;
  readonly hasPaint: boolean;
  readonly hasLayout: boolean;
  readonly hasText: boolean;
}

const kindOf = (contents: Contents) => {
  const { isRoot, hasElementChildren, hasPaint, hasLayout, hasText } = contents;
  let kind: NodeKind | null = hasPaint ? "ROUNDED_RECTANGLE" : null;

  if (hasText) {
    kind = "TEXT";
  }

  if (isRoot || hasElementChildren || ((hasPaint || hasLayout) && hasText)) {
    kind = "FRAME";
  }

  return kind;
};

const flexChild = (style: CSSStyleDeclaration, parentLayout: Layout | null) => {
  if (parentLayout === null || parentLayout.mode === "GRID") {
    return { grow: false, stretch: false };
  }

  return {
    grow: (Number.parseFloat(style.flexGrow) || 0) > 0,
    stretch:
      style.alignSelf === "stretch" ||
      (style.alignSelf === "auto" && parentLayout.stretchChildren),
  };
};

interface ParentContext {
  readonly style: CSSStyleDeclaration;
  readonly rect: DOMRect;
  readonly scale: number;
  readonly children: readonly Node[];
  readonly textNodes: readonly Text[];
  readonly depth: number;
}

interface FixedHolder {
  readonly depth: number;
  readonly rect: DOMRect;
  readonly lifted: SnapNode[];
}

const isFixedHolder = (
  el: Element,
  style: CSSStyleDeclaration,
  depth: number
) =>
  depth === 0 ||
  el === el.ownerDocument.documentElement ||
  style.position === "fixed" ||
  holdsFixed(style);

interface Mask {
  readonly url: string;
  readonly size: string;
  readonly position: string;
}

const maskProperty = (style: CSSStyleDeclaration, name: string) =>
  style.getPropertyValue(`mask-${name}`) ||
  style.getPropertyValue(`-webkit-mask-${name}`);

const maskOf = (style: CSSStyleDeclaration) => {
  const layers = backgroundLayers(maskProperty(style, "image"));
  const layer = layers.findIndex((image) => backgroundUrl(image) !== null);
  const url = backgroundUrl(layers[layer] ?? "");

  return url === null
    ? null
    : ({
        url,
        size: layerAt(maskProperty(style, "size"), layer),
        position: layerAt(maskProperty(style, "position"), layer),
      } satisfies Mask);
};

const fadeOf = (style: CSSStyleDeclaration, size: Size) => {
  const layers = backgroundLayers(maskProperty(style, "image"));
  const [only] = layers;

  if (layers.length !== 1 || only === undefined) {
    return null;
  }

  const tile = imageRect(
    layerAt(maskProperty(style, "size"), 0),
    layerAt(maskProperty(style, "position"), 0),
    size,
    null
  );

  const gradient = gradientPaint(only, stopColor, tile.w, tile.h);

  return (
    gradient &&
    gradientOnBox(
      gradient,
      tile,
      size,
      repeats(layerAt(maskProperty(style, "repeat"), 0))
    )
  );
};

const paintsSomething = (paint: Paint) =>
  paint.opacity > 0 &&
  (paint.type === "SOLID" ||
    paint.type === "IMAGE" ||
    paint.stops.some((stop) => stop.color.a > 0));

class Walker {
  readonly images = new ImageStore();
  readonly #warnings: string[] = [];
  readonly #readFrame: ReadFrame | undefined;
  readonly #holders: FixedHolder[] = [];
  readonly #opacities: number[] = [];
  readonly #transforms: number[] = [];

  constructor(readFrame?: ReadFrame) {
    this.#readFrame = readFrame;
  }

  scaleOf(el: Element, style: CSSStyleDeclaration, depth: number) {
    const inherited =
      depth === 0 ? ancestorScale(el) : (this.#transforms[depth - 1] ?? 1);

    const transforms = inherited * ownScale(style);
    this.#transforms[depth] = transforms;

    return transforms * (el.currentCSSZoom ?? 1);
  }

  get warnings() {
    return [...new Set(this.#warnings)];
  }

  async backgroundImage(
    url: string,
    style: CSSStyleDeclaration,
    size: Size,
    layer: number
  ) {
    const paint = await this.images.paint(
      async () => await this.images.file(url),
      "STRETCH"
    );

    if (!paint) {
      this.#warnings.push(IMAGE_LEFT_OUT);

      return null;
    }

    const natural =
      (await naturalSize(url)) ?? (await this.images.pixelSize(paint.hashHex));

    const rect = imageRect(
      layerAt(style.backgroundSize, layer),
      layerAt(style.backgroundPosition, layer),
      size,
      natural
    );

    if (repeats(layerAt(style.backgroundRepeat, layer))) {
      const pixels = await this.images.pixelSize(paint.hashHex);

      return {
        ...paint,
        scaleMode: "TILE",
        scale: pixels ? rect.w / pixels.w : 1,
      } satisfies Paint;
    }

    return { ...paint, transform: cropTransform(rect, size) } satisfies Paint;
  }

  async backgroundFills(style: CSSStyleDeclaration, size: Size) {
    const fills: Paint[] = [];
    const background = cssColor(style.backgroundColor);
    const mask = maskOf(style);

    if (background && mask !== null) {
      const paint = await this.images.paint(
        maskedColorSource(
          this.images.fetched(mask.url),
          background,
          size,
          (natural) => imageRect(mask.size, mask.position, size, natural)
        ),
        "STRETCH"
      );

      if (paint) {
        fills.push(paint);
      } else {
        this.#warnings.push(IMAGE_LEFT_OUT);
      }
    } else if (background) {
      fills.push({
        type: "SOLID",
        color: { ...background, a: 1 },
        opacity: background.a,
      });
    }

    const { backgroundImage } = style;

    if (backgroundImage !== "" && backgroundImage !== "none") {
      fills.push(...(await this.backgroundPaints(style, size)));
    }

    return fills;
  }

  async fills(el: Element, style: CSSStyleDeclaration, rect: DOMRect) {
    const fills = await this.backgroundFills(style, {
      w: rect.width,
      h: rect.height,
    });

    const content = await this.contentPaint(el, style);

    if (content) {
      fills.push(content);
    }

    if (fills.length === 0 && el === el.ownerDocument.documentElement) {
      return canvasFill(el.ownerDocument);
    }

    return fills;
  }

  warnStyleLosses(style: CSSStyleDeclaration) {
    if (turnsUnshown(style)) {
      this.#warnings.push(TURNED);
    }

    if (filterEffects(style.filter, backdropFilterOf(style)).leftOut) {
      this.#warnings.push(FILTER_LEFT_OUT);
    }
  }

  async layerPaint(
    image: string,
    style: CSSStyleDeclaration,
    size: Size,
    layer: number
  ) {
    const tile = imageRect(
      layerAt(style.backgroundSize, layer),
      layerAt(style.backgroundPosition, layer),
      size,
      null
    );

    const gradient = gradientPaint(image, stopColor, tile.w, tile.h);

    if (gradient !== null) {
      return gradientOnBox(
        gradient,
        tile,
        size,
        repeats(layerAt(style.backgroundRepeat, layer))
      );
    }

    const url = backgroundUrl(image);

    return url === null
      ? null
      : await this.backgroundImage(url, style, size, layer);
  }

  async backgroundPaints(style: CSSStyleDeclaration, size: Size) {
    const paints: Paint[] = [];
    const layers = backgroundLayers(style.backgroundImage);

    for (const [layer, image] of layers.entries()) {
      // WARNING: one at a time so images enter the archive in document order (stable bytes).
      // oxlint-disable-next-line no-await-in-loop
      const paint = await this.layerPaint(image, style, size, layer);

      if (paint !== null && paintsSomething(paint)) {
        paints.unshift(paint);
      }
    }

    return paints;
  }

  async objectPaint(
    el: HTMLImageElement | HTMLVideoElement,
    source: ImageSource,
    style: CSSStyleDeclaration
  ) {
    const paint = await this.images.paint(source, "STRETCH");

    if (!paint) {
      return null;
    }

    const rect = el.getBoundingClientRect();
    const box = { w: rect.width, h: rect.height };

    const own = isVideo(el)
      ? { w: el.videoWidth, h: el.videoHeight }
      : { w: el.naturalWidth, h: el.naturalHeight };

    const natural =
      own.w > 0 && own.h > 0 ? own : await this.images.pixelSize(paint.hashHex);

    if (natural === null) {
      return {
        ...paint,
        scaleMode: scaleModeOf(style.objectFit),
      } satisfies Paint;
    }

    const drawn = imageRect(
      objectFitSize(style.objectFit, natural, box),
      style.objectPosition,
      box,
      natural
    );

    return { ...paint, transform: cropTransform(drawn, box) } satisfies Paint;
  }

  async contentPaint(el: Element, style: CSSStyleDeclaration) {
    if (isImage(el)) {
      const paint = await this.objectPaint(
        el,
        imageElementSource(el, this.images.file),
        style
      );

      if (!paint) {
        this.#warnings.push(IMAGE_LEFT_OUT);
      }

      return paint;
    }

    if (isCanvas(el)) {
      const paint = await this.images.paint(canvasSource(el), "FILL");

      if (!paint) {
        this.#warnings.push(CANVAS_LEFT_OUT);
      }

      return paint;
    }

    if (isVideo(el)) {
      const paint = await this.objectPaint(
        el,
        videoSource(el, this.images.file),
        style
      );

      if (!paint && (el.poster !== "" || el.readyState > 0)) {
        this.#warnings.push(IMAGE_LEFT_OUT);
      }

      return paint;
    }

    return null;
  }

  async walk(
    el: Element,
    parent: DOMRect,
    depth: number,
    parentLayout: Layout | null
  ) {
    const holder = this.#holders.at(-1);
    const layer = await this.turnedLayerOf(el, parent, depth, parentLayout);

    if (
      layer === null ||
      holder === undefined ||
      holder.depth >= depth - 1 ||
      styleOf(el).position !== "fixed"
    ) {
      return layer;
    }

    holder.lifted.push(
      liftedLayer(
        layer,
        parent,
        holder.rect,
        this.#opacities.slice(holder.depth + 1, depth)
      )
    );

    return null;
  }

  async turnedLayerOf(
    el: Element,
    parent: DOMRect,
    depth: number,
    parentLayout: Layout | null
  ) {
    const turn = hasInlineStyle(el) ? turnOf(styleOf(el)) : null;

    if (turn === null || !hasInlineStyle(el)) {
      return await this.maskedLayerOf(el, parent, depth, parentLayout);
    }

    const drawn = el.getBoundingClientRect();
    const restore = unturn(el, turn);

    try {
      const box = el.getBoundingClientRect();
      const layer = await this.maskedLayerOf(el, parent, depth, parentLayout);

      return layer === null
        ? null
        : turnLayer(layer, turn.degrees, { box, drawn, parent });
    } finally {
      restore();
    }
  }

  async maskedLayerOf(
    el: Element,
    parent: DOMRect,
    depth: number,
    parentLayout: Layout | null
  ) {
    const layer = await this.layerOf(el, parent, depth, parentLayout);

    if (layer === null) {
      return null;
    }

    const style = styleOf(el);
    const rect = el.getBoundingClientRect();
    const scale = (this.#transforms[depth] ?? 1) * (el.currentCSSZoom ?? 1);
    const size = { w: rect.width, h: rect.height };

    const box = {
      x: rect.left - parent.left,
      y: rect.top - parent.top,
      ...size,
    };

    const fade = fadeOf(style, size);

    const faded =
      fade === null
        ? layer
        : maskedBy(
            layer,
            snapNode({
              kind: "ROUNDED_RECTANGLE",
              name: "mask-image",
              ...size,
              fills: [fade],
            }),
            box
          );

    const outline = clipPathOutline(style.clipPath, size.w, size.h, scale);

    if (outline === UNREADABLE) {
      this.#warnings.push(CLIP_LEFT_OUT);
    }

    const mask =
      outline === null || outline === UNREADABLE
        ? null
        : outlineLayer(outline.subs, "clip-path", MASK_FILL, outline.nonZero);

    return mask === null ? faded : maskedBy(faded, mask, box);
  }

  async layerOf(
    el: Element,
    parent: DOMRect,
    depth: number,
    parentLayout: Layout | null
  ) {
    const style = styleOf(el);
    const rect = el.getBoundingClientRect();

    if (!isShown(el, style, rect)) {
      return null;
    }

    if (depth > MAX_DEPTH) {
      this.#warnings.push(TOO_DEEP);

      return null;
    }

    const scale = this.scaleOf(el, style, depth);
    const svg = await this.svgLayer(el, parent);

    if (svg) {
      return svg;
    }

    const painted = await this.fills(el, style, rect);
    const textClip = clipsToText(style);
    const fills = textClip ? [] : painted;
    const border = strokeOf(style);
    const stroke = drawnStroke(style, scale, border);
    const control = controlTextShown(el);
    const children = boxChildren(el);
    const textNodes = ownTextNodes(el, children);
    const inline = inlineOf(el, style, control, children);
    const layout = scaledLayout(layoutOf(style), scale);
    const generated = await generatedLayers(this, el, style, rect, scale);

    const placed = placement(
      el,
      style,
      rect,
      parent,
      parentLayout,
      scale,
      border
    );

    const kind = kindOf({
      isRoot: depth === 0,
      hasElementChildren:
        isIframe(el) ||
        generated.under.length + generated.over.length > 0 ||
        (inline === null && childElements(el, children).length > 0),
      hasPaint:
        fills.length > 0 || stroke !== null || paintsEffect(placed.effects),
      hasLayout: layout !== null,
      hasText: inline !== null || textNodes.length > 0 || control !== null,
    });

    if (kind === null) {
      return null;
    }

    this.warnStyleLosses(style);

    const node = snapNode({
      kind,
      name: layerName(el),
      ...placed,
      fills,
      stroke,
      layout,
    });

    this.#opacities[depth] = node.opacity;

    if (isIframe(el)) {
      await this.walkFrame(el, style, depth, node);

      return node;
    }

    if (inline === null) {
      await this.walkContents(
        el,
        { style, rect, scale, children, textNodes, depth },
        control,
        node
      );
    } else {
      node.children.push(...inlineTextLayers(el, inline, style, rect, scale));
    }

    node.children = [
      ...generated.under.map((layer) => scaleTextLayer(layer, scale)),
      ...node.children,
      ...generated.over,
    ];

    if (textClip) {
      fillTextWith(node.children, painted, { w: rect.width, h: rect.height });
    }

    ellipsize(node, style, scale);

    if (kind === "TEXT") {
      return textElementLayer(node);
    }

    if (isSizeless(rect)) {
      node.layout = null;

      return node.children.length > 0 ? node : null;
    }

    if (kind === "FRAME") {
      node.layout = autoLayoutOf(
        node,
        layout,
        scaledPadding(paddingOf(style), scale)
      );
      standAsideEmpty(node.children, node.layout);
      node.children = paintOrdered(node.children, node.layout !== null);
    }

    node.paintOrder = paintOrderOf(
      node.paintOrder,
      isStackingContext(style, parentLayout !== null),
      node.children
    );

    return node;
  }

  async walkFrame(
    frame: HTMLIFrameElement,
    style: CSSStyleDeclaration,
    depth: number,
    node: SnapNode
  ) {
    node.clip = true;
    const left = px(style.borderLeftWidth) + px(style.paddingLeft);
    const top = px(style.borderTopWidth) + px(style.paddingTop);
    const doc = frame.contentDocument;
    const root = doc?.documentElement;

    if (root) {
      const win = frame.contentWindow;
      const scroller = doc?.scrollingElement ?? root;
      let back: (() => void) | undefined;

      if (win && scroller.scrollHeight > win.innerHeight) {
        await revealPage(win);
        back = scrolledTo(win, 0, 0);
      }

      let page: SnapNode | null;

      try {
        page = await this.walk(
          root,
          new DOMRect(-left, -top, 0, 0),
          depth + 1,
          null
        );
      } finally {
        back?.();
      }

      if (page) {
        node.children.push(
          fillViewport(page, frame.clientWidth, frame.clientHeight)
        );
      }

      const fit = frameFit(style, {
        w: scroller.scrollWidth,
        h: scroller.scrollHeight,
      });

      node.w = Math.max(node.w, fit.w);
      node.h = Math.max(node.h, fit.h);

      return;
    }

    const remote = this.#readFrame
      ? await this.#readFrame(frame)
      : OTHER_SITE_FRAME;

    if (!isFramePage(remote)) {
      this.#warnings.push(remote);

      return;
    }

    remote.root.x += left;
    remote.root.y += top;
    node.children.push(remote.root);
    const fit = frameFit(style, remote.content);
    node.w = Math.max(node.w, fit.w);
    node.h = Math.max(node.h, fit.h);

    for (const image of remote.images) {
      this.images.add(image);
    }

    this.#warnings.push(...remote.warnings);
  }

  async svgLayer(el: Element, parent: DOMRect) {
    if (isSvgRoot(el)) {
      return await this.walkSvgRoot(el, parent);
    }

    if (isImage(el)) {
      return await svgImageLayer(el, parent);
    }

    return null;
  }

  async walkSvgRoot(el: Element, parent: DOMRect) {
    const style = styleOf(el);
    const rect = el.getBoundingClientRect();
    const content = contentBox(style, rect);
    const direct = trySvgVectorNodes(el, content);

    const standalone =
      direct === null && el.querySelector("use") !== null
        ? await standaloneSvgElement(el, rect)
        : null;

    const vectors =
      direct ??
      (standalone?.canVectorize === true
        ? trySpriteVectorNodes(standalone.element, content)
        : null);

    const fills: Paint[] = backgroundColorFill(style);
    const border = strokeOf(style);

    if (vectors === null) {
      const paint = await this.images.paint(
        inlineSvgSource(el, standalone?.element),
        "FILL"
      );

      if (paint) {
        fills.push(paint);
      } else {
        this.#warnings.push("an inline SVG could not be rasterized");
      }
    }

    return snapNode({
      kind: "FRAME",
      name: layerName(el),
      ...placement(el, style, rect, parent, null, 1, border),
      fills,
      stroke: drawnStroke(style, 1, border),
      layout: null,
      children: vectors ? placedIn(vectors, content) : [],
    });
  }

  async walkContents(
    el: Element,
    parent: ParentContext,
    control: string | null,
    node: SnapNode
  ) {
    if (control !== null && parent.textNodes.length === 0) {
      const textStyle = controlTextStyle(el, parent.style);

      const text = textLayer(
        controlRun(el, parent.style, parent.rect, control, textStyle),
        textStyle,
        el.ownerDocument
      );

      if (text) {
        scaleTextLayer(text, parent.scale);
        alignControlText(
          text,
          parent.style,
          parent.rect,
          textStyle,
          el.ownerDocument
        );
        node.children.push(text);
      }
    }

    if (!isFixedHolder(el, parent.style, parent.depth)) {
      await this.walkChildren(el, parent, node);

      return;
    }

    const holder: FixedHolder = {
      depth: parent.depth,
      rect: parent.rect,
      lifted: [],
    };

    this.#holders.push(holder);
    await this.walkChildren(el, parent, node);
    this.#holders.pop();
    node.children.push(...holder.lifted);
  }

  async walkChildren(el: Element, parent: ParentContext, node: SnapNode) {
    const texts = new Set<Node>(parent.textNodes);

    for (const child of parent.children) {
      let layer: SnapNode | null = null;

      if (isText(child) && texts.has(child)) {
        const doc = el.ownerDocument;

        const runs = inlineRuns(
          [{ node: child, style: parent.style }],
          parent.style,
          parent.rect,
          (inner) => characterStyleOf(inner, doc)
        );

        node.children.push(
          ...runs.flatMap((run) => {
            const text = textLayer(run, parent.style, doc);

            return text ? scaleTextLayer(text, parent.scale) : [];
          })
        );
      } else if (isElement(child)) {
        // WARNING: walked one at a time so images enter the archive in document order (stable bytes).
        // oxlint-disable-next-line no-await-in-loop
        layer = await this.walk(
          child,
          parent.rect,
          parent.depth + 1,
          node.layout
        );
      }

      if (layer) {
        node.children.push(layer);
      }
    }
  }
}

/**
 * Reads the page in an iframe from another site, which this page can't, or says why it couldn't:
 * the warning for leaving it out.
 */
export type ReadFrame = (
  frame: HTMLIFrameElement
) => Promise<FramePage | string>;

/** A page captured in its own frame, to be placed in the iframe that shows it. */
export interface FramePage {
  /** The page's root, placed from the top of its content. */
  readonly root: SnapNode;
  /** How far the page's content reaches, to grow the iframe's layer to all of it. */
  readonly content: { readonly w: number; readonly h: number };
  readonly images: readonly ArchiveImage[];
  readonly warnings: readonly string[];
}

const isFramePage = (page: FramePage | string): page is FramePage =>
  typeof page !== "string";

/**
 * Captures an element and what it contains as layers, with their auto layout and images. Without
 * a background of its own, the element pastes on the one it sits on in the page. A page's root
 * stands as tall as its content and its viewport, even where its own box doesn't (a page laid out
 * in fixed containers reports a 0-height `<html>`).
 *
 * @param el - The picked element.
 * @param readFrame - Reads the page of an iframe from another site; without it those are left out.
 * @returns The layer tree, its images and the warnings for what was left out.
 */
export const captureElement = async (el: Element, readFrame?: ReadFrame) => {
  const walker = new Walker(readFrame);
  const layer = await walker.walk(el, el.getBoundingClientRect(), 0, null);

  if (!layer) {
    throw new Error("nothing to capture");
  }

  const behind = nearestColor([
    ...ancestorBackgrounds(el),
    pageCanvasColor(el.ownerDocument),
  ]);

  const root = behind === null ? layer : onBackground(layer, behind);
  root.name = layerName(el);

  if (el === el.ownerDocument.documentElement) {
    const view = el.ownerDocument.defaultView;
    const scroller = el.ownerDocument.scrollingElement ?? el;
    root.w = Math.max(root.w, scroller.scrollWidth, view?.innerWidth ?? 0);
    root.h = Math.max(root.h, scroller.scrollHeight, view?.innerHeight ?? 0);
  }

  markFlow(root, null);

  return {
    root,
    images: walker.images,
    warnings: walker.warnings,
  } satisfies Capture;
};

/**
 * Captures this frame's whole page for the iframe that shows it, placed from the top of its
 * content with how far that content reaches.
 *
 * @param doc - The frame's document.
 * @param readFrame - Reads the pages of iframes from other sites nested in this one.
 * @returns The page, or `null` when its root paints nothing.
 */
export const captureFramePage = async (
  doc: Document,
  readFrame?: ReadFrame
) => {
  const walker = new Walker(readFrame);

  const root = await walker.walk(
    doc.documentElement,
    new DOMRect(0, 0, 0, 0),
    0,
    null
  );

  const view = doc.defaultView;
  const scroller = doc.scrollingElement ?? doc.documentElement;

  return root
    ? ({
        root: fillViewport(root, view?.innerWidth ?? 0, view?.innerHeight ?? 0),
        content: { w: scroller.scrollWidth, h: scroller.scrollHeight },
        images: [...walker.images.values()],
        warnings: walker.warnings,
      } satisfies FramePage)
    : null;
};

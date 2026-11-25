import { autoLayoutOf } from "@/src/capture/autolayout";
import {
  ancestorBackgrounds,
  nearestColor,
  onBackground,
} from "@/src/capture/background";
import {
  cropTransform,
  firstLayer,
  imageRect,
  repeats,
} from "@/src/capture/background-image";
import { cssColor } from "@/src/capture/color";
import {
  boxChildren,
  isCanvas,
  isElement,
  isIframe,
  isImage,
  isText,
  styleOf,
} from "@/src/capture/dom";
import { textWidth } from "@/src/capture/fonts";
import {
  backgroundUrl,
  gradientPaint,
  hasGradient,
} from "@/src/capture/gradient";
import {
  ImageStore,
  canvasSource,
  imageElementSource,
  inlineSvgSource,
  naturalSize,
  urlSource,
} from "@/src/capture/images";
import { inlineItems, inlineRun } from "@/src/capture/inline";
import { layoutOf, markFlow, paddingOf } from "@/src/capture/layout";
import { listOrdinal, markerText } from "@/src/capture/marker";
import { snapNode } from "@/src/capture/model";
import type {
  Layout,
  NodeKind,
  Paint,
  SnapNode,
  Stroke,
} from "@/src/capture/model";
import { pseudoBox } from "@/src/capture/pseudo";
import { revealPage, scrolledTo } from "@/src/capture/reveal";
import {
  isStackingContext,
  ownPaintOrder,
  paintOrderOf,
  paintOrdered,
} from "@/src/capture/stacking";
import {
  isCollapsed,
  isTurned,
  radiusOf,
  scaleModeOf,
  strokeFrom,
} from "@/src/capture/style";
import {
  isSvgRoot,
  svgMarkup,
  svgMarkupNodes,
  svgSourceLooksLikeSvg,
  trySvgVectorNodes,
} from "@/src/capture/svg-vector";
import {
  characterStyleOf,
  controlRun,
  controlTextShown,
  ownTextNodes,
  textElementLayer,
  textLayer,
} from "@/src/capture/text";
import type { ArchiveImage } from "@/src/fig/archive";

/** Elements that never paint. */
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
  // The picker's own overlay, which sits in the page while it captures.
  "FIGCRAFT-SNAPSHOT",
]);

const MAX_DEPTH = 100;

const px = (value: string): number => Number.parseFloat(value) || 0;

/** The warning for what the walk cuts off below `MAX_DEPTH`. */
const TOO_DEEP = `layers nested more than ${MAX_DEPTH} deep were left out`;

/** The warning for iframes whose page can't be read: from another site, without permission. */
export const OTHER_SITE_FRAME = "iframes from other sites were left out";

/** The warning for elements whose rotation or skew is lost: they paste at their straight box. */
const TURNED = "rotated or skewed elements were pasted straight";

/** The warning for an image that couldn't be read: blocked cross-origin, or too slow. */
const IMAGE_LEFT_OUT =
  "an image was left out (cross-origin without CORS, or too slow)";

export interface Capture {
  readonly root: SnapNode;
  readonly images: ImageStore;
  /** What was left out, once each. */
  readonly warnings: readonly string[];
}

/** The layer name for an element: its id, else its tag; the page's title for the whole page. */
export const layerName = (el: Element): string => {
  const doc = el.ownerDocument;
  if (el === doc.documentElement) {
    return (doc.title.trim() || doc.location.hostname || "Page").slice(0, 120);
  }
  return (el.id || el.tagName.toLowerCase()).slice(0, 120);
};

const strokeOf = (style: CSSStyleDeclaration): Stroke | null =>
  strokeFrom(
    [
      [style.borderTopWidth, style.borderTopColor],
      [style.borderRightWidth, style.borderRightColor],
      [style.borderBottomWidth, style.borderBottomColor],
      [style.borderLeftWidth, style.borderLeftColor],
    ].map(([width = "", color = ""]) => ({
      width: Number.parseFloat(width) || 0,
      color: cssColor(color),
    }))
  );

/**
 * The layer for a painted `::before` or `::after` box whose place CSS alone gives (absolutely
 * positioned in its host), like a carousel's dots; `null` for any other.
 */
const pseudoLayer = (
  el: Element,
  host: CSSStyleDeclaration,
  rect: DOMRect,
  which: "::before" | "::after"
): SnapNode | null => {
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
  const fills: Paint[] = [];
  const background = cssColor(style.backgroundColor);
  if (background) {
    fills.push({
      type: "SOLID",
      color: { ...background, a: 1 },
      opacity: background.a,
    });
  }
  const gradient = gradientPaint(style.backgroundImage, cssColor, box.w, box.h);
  if (gradient) {
    fills.push(gradient);
  }
  const stroke = strokeOf(style);
  const opacity = Number.parseFloat(style.opacity);
  if ((fills.length === 0 && stroke === null) || opacity === 0) {
    return null;
  }
  return snapNode({
    kind: "ROUNDED_RECTANGLE",
    name: which,
    ...box,
    opacity: Number.isFinite(opacity) ? opacity : 1,
    radius: radiusOf(style, box.w),
    fills,
    stroke,
    positioned: true,
    paintOrder: ownPaintOrder(style, false),
  });
};

/**
 * A list item's marker (`1.`, `•`) as a text layer where the browser draws it outside the item:
 * ending where the item's first line starts. `null` without one, or for an image or inside marker.
 */
const markerLayer = (
  el: Element,
  style: CSSStyleDeclaration,
  doc: Document
): SnapNode | null => {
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

/**
 * The layers CSS generates around an element's content: its list marker and `::before` under it,
 * its `::after` over it. Only a positioned element holds absolutely positioned pseudo-elements.
 */
const generatedLayers = (
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect
): { under: SnapNode[]; over: SnapNode[] } => {
  const positioned = style.position !== "static";
  const marker = markerLayer(el, style, el.ownerDocument);
  const before = positioned ? pseudoLayer(el, style, rect, "::before") : null;
  const after = positioned ? pseudoLayer(el, style, rect, "::after") : null;
  return {
    under: [marker, before].filter((layer) => layer !== null),
    over: after ? [after] : [],
  };
};

/**
 * The page's background when its root element has none: `<body>`'s, which the browser paints
 * over the whole viewport, not just the body's box.
 */
const canvasFill = (doc: Document): Paint[] => {
  const color = cssColor(styleOf(doc.body).backgroundColor);
  return color
    ? [{ type: "SOLID", color: { ...color, a: 1 }, opacity: color.a }]
    : [];
};

/** A page's root at least as large as the viewport showing it, as its background covers it. */
const fillViewport = (
  page: SnapNode,
  width: number,
  height: number
): SnapNode => {
  page.w = Math.max(page.w, width);
  page.h = Math.max(page.h, height);
  return page;
};

/**
 * How big an iframe's layer must be to hold its whole page: the page's scroll extent, with the
 * frame's own border and padding around it, so what its scroll was hiding pastes too.
 */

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

export const frameFit = (
  style: FrameStyle,
  content: { readonly w: number; readonly h: number }
): { readonly w: number; readonly h: number } => ({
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

/** The elements laid out in `el`'s box that may paint. */
const childElements = (el: Element): Element[] =>
  boxChildren(el).filter(
    (child): child is Element =>
      isElement(child) && !SKIP_TAGS.has(child.tagName)
  );

const isSizeless = (rect: DOMRect): boolean =>
  rect.width === 0 && rect.height === 0;

/** Whether the element hides what overflows its box. */
const clipsOverflow = (style: CSSStyleDeclaration): boolean =>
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
 * Whether the layer clips its content: any `overflow` but `visible` (`hidden`, `clip`, `auto`,
 * `scroll`). A layer clips both ways, so an element clipping one axis only (`overflow-x: clip`)
 * clips when that hides more than it cuts: less spills past it along the other axis than it hides.
 */
export const clipsContent = (box: ClipBox): boolean => {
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
 * A `clip` or `clip-path` that shows nothing of the element, whatever its size: the
 * screen-reader-only pattern (`clip: rect(0, 0, 0, 0)`, `clip-path: inset(50%)`, a shape of
 * radius 0), where the box is still laid out and its text reports full rectangles.
 */
export const clippedAway = (style: ClipStyle): boolean => {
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
  // All sides cut by half the box or more leave nothing at any size.
  const sides = inset
    .trim()
    .split(/[\s,]+/u)
    .map((side) => Number.parseFloat(side));
  return sides.length > 0 && sides.every((side) => side >= 50);
};

/** Whether the element shows at all: not a non-painting tag, not hidden, not fully transparent.
 * A box without size still shows what overflows it: canvases put their content in one. */
const isShown = (
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect
): boolean =>
  !SKIP_TAGS.has(el.tagName) &&
  style.display !== "none" &&
  style.visibility !== "hidden" &&
  Number.parseFloat(style.opacity) !== 0 &&
  !isCollapsed(style.transform) &&
  !clippedAway(style) &&
  // What the element's own style can't tell: `content-visibility: hidden` on a closed
  // `<details>`' content, or a hiding rule of a layer the walk's own checks don't read.
  (el.checkVisibility?.({
    contentVisibilityAuto: true,
    opacityProperty: true,
    visibilityProperty: true,
  }) ??
    true) &&
  (!isSizeless(rect) ||
    (!clipsOverflow(style) && childElements(el).length > 0));

/** Where the element's layer goes in its parent's, and how it looks there apart from paint. */
const placement = (
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  parent: DOMRect,
  parentLayout: Layout | null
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
    radius: radiusOf(style, rect.width),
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
    ...(positioned ? {} : flexChild(style, parentLayout)),
  };
};

/** The one text layer for an element that holds only inline text, with its styled runs. */
const inlineTextLayer = (
  el: Element,
  inline: Parameters<typeof inlineRun>[0],
  style: CSSStyleDeclaration,
  rect: DOMRect
): SnapNode | null => {
  const doc = el.ownerDocument;
  const run = inlineRun(
    inline,
    style,
    rect,
    (inner) => characterStyleOf(inner, doc),
    true
  );
  return run && textLayer(run, style, doc);
};

/**
 * An `<img>` showing an SVG: its markup becomes vector layers in the image's box. `null` when the
 * source isn't an SVG the capture can read, and the image fill takes over.
 */
const svgImageLayer = async (
  el: HTMLImageElement,
  parent: DOMRect
): Promise<SnapNode | null> => {
  const src = el.currentSrc || el.src;
  const markup =
    src.length > 0 && svgSourceLooksLikeSvg(src) ? await svgMarkup(src) : null;
  if (markup === null) {
    return null;
  }
  const rect = el.getBoundingClientRect();
  const vectors = svgMarkupNodes(markup, rect);
  if (vectors === null || vectors.length === 0) {
    return null;
  }
  const alt = el.getAttribute("alt")?.trim() ?? "";
  return snapNode({
    kind: "FRAME",
    name: alt === "" ? layerName(el) : alt,
    ...placement(el, styleOf(el), rect, parent, null),
    fills: [],
    stroke: null,
    layout: null,
    children: [...vectors],
  });
};

interface Contents {
  readonly isRoot: boolean;
  readonly hasElementChildren: boolean;
  readonly hasPaint: boolean;
  readonly hasLayout: boolean;
  readonly hasText: boolean;
}

/** What the element becomes: a frame when it holds layers, else text, else a shape, else nothing. */
const kindOf = (contents: Contents): NodeKind | null => {
  const { isRoot, hasElementChildren, hasPaint, hasLayout, hasText } = contents;
  if (isRoot || hasElementChildren || ((hasPaint || hasLayout) && hasText)) {
    return "FRAME";
  }
  if (hasText) {
    return "TEXT";
  }
  return hasPaint ? "ROUNDED_RECTANGLE" : null;
};

/** How a child in a flex parent grows and stretches, from its own style. */
const flexChild = (
  style: CSSStyleDeclaration,
  parentLayout: Layout | null
): Pick<SnapNode, "grow" | "stretch"> => {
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

/** What an element's children are laid out in. */
interface ParentContext {
  readonly style: CSSStyleDeclaration;
  readonly rect: DOMRect;
  readonly textNodes: readonly Text[];
  readonly depth: number;
}

class Walker {
  readonly images = new ImageStore();
  readonly #warnings: string[] = [];
  readonly #readFrame: ReadFrame | undefined;

  constructor(readFrame?: ReadFrame) {
    this.#readFrame = readFrame;
  }

  get warnings(): readonly string[] {
    return [...new Set(this.#warnings)];
  }

  /**
   * A `background-image: url()` as an image fill at its CSS size and position (tiled when it
   * repeats), counted as left out when it can't be read.
   */
  async backgroundImage(
    url: string,
    style: CSSStyleDeclaration,
    box: DOMRect
  ): Promise<Paint | null> {
    const paint = await this.images.paint(urlSource(url), "STRETCH");
    if (!paint) {
      this.#warnings.push(IMAGE_LEFT_OUT);
      return null;
    }
    // Placed where `background-size` and `background-position` put it, as CSS draws it.
    const size = { w: box.width, h: box.height };
    const natural =
      (await naturalSize(url)) ?? (await this.images.pixelSize(paint.hashHex));
    const rect = imageRect(
      firstLayer(style.backgroundSize),
      firstLayer(style.backgroundPosition),
      size,
      natural
    );
    if (repeats(firstLayer(style.backgroundRepeat))) {
      const pixels = await this.images.pixelSize(paint.hashHex);
      return {
        ...paint,
        scaleMode: "TILE",
        scale: pixels ? rect.w / pixels.w : 1,
      };
    }
    return { ...paint, transform: cropTransform(rect, size) };
  }

  /** Background colour, then background gradient or image, then replaced content. */
  async fills(el: Element, style: CSSStyleDeclaration): Promise<Paint[]> {
    // Paints stack from the first, at the bottom: the colour under the background image, as CSS
    // paints them, and the element's own content on top.
    const fills: Paint[] = [];
    const background = cssColor(style.backgroundColor);
    if (background) {
      fills.push({
        type: "SOLID",
        color: { ...background, a: 1 },
        opacity: background.a,
      });
    }
    const { backgroundImage } = style;
    if (backgroundImage !== "" && backgroundImage !== "none") {
      const box = el.getBoundingClientRect();
      const gradient = gradientPaint(
        backgroundImage,
        cssColor,
        box.width,
        box.height
      );
      const url = hasGradient(backgroundImage)
        ? null
        : backgroundUrl(backgroundImage);
      const paint =
        gradient ??
        (url === null ? null : await this.backgroundImage(url, style, box));
      if (paint) {
        fills.push(paint);
      }
    }
    const content = await this.contentPaint(el, style);
    if (content) {
      fills.push(content);
    }
    // A page's root without a background shows the one the browser paints from <body>.
    if (fills.length === 0 && el === el.ownerDocument.documentElement) {
      return canvasFill(el.ownerDocument);
    }
    return fills;
  }

  async contentPaint(
    el: Element,
    style: CSSStyleDeclaration
  ): Promise<Paint | null> {
    if (isImage(el)) {
      const paint = await this.images.paint(
        imageElementSource(el),
        scaleModeOf(style.objectFit)
      );
      if (!paint) {
        this.#warnings.push(IMAGE_LEFT_OUT);
      }
      return paint;
    }
    if (isCanvas(el)) {
      return await this.images.paint(canvasSource(el), "FILL");
    }
    return null;
  }

  /** The layer for `el`, placed relative to `parent`, or `null` when it paints nothing. */
  async walk(
    el: Element,
    parent: DOMRect,
    depth: number,
    parentLayout: Layout | null
  ): Promise<SnapNode | null> {
    const style = styleOf(el);
    const rect = el.getBoundingClientRect();
    if (!isShown(el, style, rect)) {
      return null;
    }
    if (depth > MAX_DEPTH) {
      this.#warnings.push(TOO_DEEP);
      return null;
    }
    const svg = await this.svgLayer(el, parent);
    if (svg) {
      return svg;
    }

    const fills = await this.fills(el, style);
    const stroke = strokeOf(style);
    const control = controlTextShown(el);
    const textNodes = ownTextNodes(el);
    // Content that is only inline text (spans, links, <br>) becomes one text layer with styled
    // runs, so FigCraft lays it out as one block of text.
    const inline = control === null ? inlineItems(el, style) : null;
    const layout = layoutOf(style);
    const generated = generatedLayers(el, style, rect);
    const kind = kindOf({
      isRoot: depth === 0,
      hasElementChildren:
        isIframe(el) ||
        generated.under.length + generated.over.length > 0 ||
        (inline === null && childElements(el).length > 0),
      hasPaint: fills.length > 0 || stroke !== null,
      hasLayout: layout !== null,
      hasText: inline !== null || textNodes.length > 0 || control !== null,
    });
    if (kind === null) {
      return null;
    }

    if (isTurned(style.transform)) {
      this.#warnings.push(TURNED);
    }

    const node = snapNode({
      kind,
      name: layerName(el),
      ...placement(el, style, rect, parent, parentLayout),
      fills,
      stroke,
      layout,
    });

    if (isIframe(el)) {
      // The page inside keeps its own layout: no auto layout on the frame around it.
      await this.walkFrame(el, style, depth, node);
      return node;
    }
    if (inline === null) {
      await this.walkContents(
        el,
        { style, rect, textNodes, depth },
        control,
        node
      );
    } else {
      const text = inlineTextLayer(el, inline, style, rect);
      if (text) {
        node.children.push(text);
      }
    }

    node.children = [...generated.under, ...node.children, ...generated.over];

    if (kind === "TEXT") {
      return textElementLayer(node);
    }
    if (isSizeless(rect)) {
      // Only there for what overflows it, which keeps its measured place.
      node.layout = null;
      return node.children.length > 0 ? node : null;
    }
    if (kind === "FRAME") {
      node.layout = autoLayoutOf(node, layout, paddingOf(style));
      node.children = paintOrdered(node.children, node.layout !== null);
    }
    node.paintOrder = paintOrderOf(
      node.paintOrder,
      isStackingContext(style, parentLayout !== null),
      node.children
    );
    return node;
  }

  /**
   * The page in an iframe, inside the iframe's frame and clipped to it. A frame that scrolls is
   * revealed like a whole page first, then captured whole from the top of its content, its layer
   * grown to all of it, and the scroll goes back where the user had it. Another site's page comes
   * from `readFrame`, sent the same way by the extension's script in it; when it can't, the frame
   * stays empty.
   */
  async walkFrame(
    frame: HTMLIFrameElement,
    style: CSSStyleDeclaration,
    depth: number,
    node: SnapNode
  ): Promise<void> {
    node.clip = true;
    // The page measures its boxes from the iframe's viewport, inside its border and padding.
    const left = px(style.borderLeftWidth) + px(style.paddingLeft);
    const top = px(style.borderTopWidth) + px(style.paddingTop);
    const doc = frame.contentDocument;
    const root = doc?.documentElement;
    if (root) {
      const win = frame.contentWindow;
      const scroller = doc?.scrollingElement ?? root;
      let back: (() => void) | undefined;
      if (win && scroller.scrollHeight > win.innerHeight) {
        // What only shows on the frame's own scroll (lazy images) is loaded by scrolling
        // through it, then the whole content is captured from its top, however far it was
        // scrolled when the user picked.
        await revealPage(win);
        back = scrolledTo(win, 0, 0);
      }
      const page = await this.walk(
        root,
        new DOMRect(-left, -top, 0, 0),
        depth + 1,
        null
      );
      back?.();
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
    // Another site's page: only a script in that frame can read it.
    const remote = this.#readFrame
      ? await this.#readFrame(frame)
      : OTHER_SITE_FRAME;
    if (typeof remote === "string") {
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

  /**
   * An SVG's own vector layer, standing in before the ordinary walk: an inline `<svg>` root, or an
   * `<img>` showing an SVG. `null` when neither, and the element walks like any other.
   */
  async svgLayer(el: Element, parent: DOMRect): Promise<SnapNode | null> {
    if (isSvgRoot(el)) {
      return await this.walkSvgRoot(el, parent);
    }
    if (isImage(el)) {
      return await svgImageLayer(el, parent);
    }
    return null;
  }

  /**
   * An inline `<svg>`: its shapes become vector layers placed in the svg's box. What the networks
   * can't hold (text, filters, masks) rasterizes as the page draws it, like before.
   */
  async walkSvgRoot(el: Element, parent: DOMRect): Promise<SnapNode> {
    const style = styleOf(el);
    const rect = el.getBoundingClientRect();
    const vectors = trySvgVectorNodes(el, rect);
    const fills: Paint[] = [];
    const background = cssColor(style.backgroundColor);
    if (background) {
      fills.push({
        type: "SOLID",
        color: { ...background, a: 1 },
        opacity: background.a,
      });
    }
    if (vectors === null) {
      const paint = await this.images.paint(inlineSvgSource(el), "FILL");
      if (paint) {
        fills.push(paint);
      } else {
        this.#warnings.push("an inline SVG could not be rasterized");
      }
    }
    return snapNode({
      kind: "FRAME",
      name: layerName(el),
      ...placement(el, style, rect, parent, null),
      fills,
      stroke: strokeOf(style),
      layout: null,
      children: vectors ? [...vectors] : [],
    });
  }

  /** A form control's text, else the element's text and child elements, as layers. */
  async walkContents(
    el: Element,
    parent: ParentContext,
    control: string | null,
    node: SnapNode
  ): Promise<void> {
    if (control !== null && parent.textNodes.length === 0) {
      const text = textLayer(
        controlRun(el, parent.style, parent.rect, control),
        parent.style,
        el.ownerDocument
      );
      if (text) {
        node.children.push(text);
      }
    }
    await this.walkChildren(el, parent, node);
  }

  /**
   * The element's text and child elements as layers, in page order, so auto layout places them
   * as the browser did (an icon before its label stays before it).
   */
  async walkChildren(
    el: Element,
    parent: ParentContext,
    node: SnapNode
  ): Promise<void> {
    const texts = new Set<Node>(parent.textNodes);
    for (const child of boxChildren(el)) {
      let layer: SnapNode | null = null;
      if (isText(child) && texts.has(child)) {
        const doc = el.ownerDocument;
        const run = inlineRun(
          [{ node: child, style: parent.style }],
          parent.style,
          parent.rect,
          (inner) => characterStyleOf(inner, doc)
        );
        layer = run ? textLayer(run, parent.style, doc) : null;
      } else if (isElement(child)) {
        // One at a time, so images enter the archive in document order and the bytes don't
        // depend on which fetch finishes first.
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

/** Capture `el` and what it contains as layers, with their auto layout and images. */
export const captureElement = async (
  el: Element,
  readFrame?: ReadFrame
): Promise<Capture> => {
  const walker = new Walker(readFrame);
  const layer = await walker.walk(el, el.getBoundingClientRect(), 0, null);
  if (!layer) {
    throw new Error("nothing to capture");
  }
  // Without a background of its own, the element pastes on the one it sits on in the page.
  const behind = nearestColor(ancestorBackgrounds(el));
  const root = behind === null ? layer : onBackground(layer, behind);
  root.name = layerName(el);
  // A page's root stands as tall as its content and its viewport, even where its own box
  // doesn't (a page laid out in fixed containers reports a 0-height <html>).
  if (el === el.ownerDocument.documentElement) {
    const view = el.ownerDocument.defaultView;
    const scroller = el.ownerDocument.scrollingElement ?? el;
    root.w = Math.max(root.w, scroller.scrollWidth, view?.innerWidth ?? 0);
    root.h = Math.max(root.h, scroller.scrollHeight, view?.innerHeight ?? 0);
  }
  markFlow(root, null);
  return { root, images: walker.images, warnings: walker.warnings };
};

/**
 * Capture this frame's whole page for the iframe that shows it, placed from the top of its
 * content with how far that content reaches.
 */
export const captureFramePage = async (
  doc: Document,
  readFrame?: ReadFrame
): Promise<FramePage | null> => {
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
    ? {
        root: fillViewport(root, view?.innerWidth ?? 0, view?.innerHeight ?? 0),
        content: { w: scroller.scrollWidth, h: scroller.scrollHeight },
        images: [...walker.images.values()],
        warnings: walker.warnings,
      }
    : null;
};

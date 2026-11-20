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
import { snapNode } from "@/src/capture/model";
import type {
  Layout,
  NodeKind,
  Paint,
  SnapNode,
  Stroke,
} from "@/src/capture/model";
import {
  isTurned,
  radiusOf,
  scaleModeOf,
  strokeFrom,
} from "@/src/capture/style";
import {
  characterStyleOf,
  controlRun,
  controlText,
  ownTextNodes,
  textElementLayer,
  textLayer,
} from "@/src/capture/text";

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

/** The warning for what the walk cuts off below `MAX_DEPTH`. */
const TOO_DEEP = `layers nested more than ${MAX_DEPTH} deep were left out`;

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

/** Whether the element shows at all: not a non-painting tag, not hidden, not fully transparent. */
const isShown = (
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect
): boolean =>
  !SKIP_TAGS.has(el.tagName) &&
  style.display !== "none" &&
  style.display !== "contents" &&
  style.visibility !== "hidden" &&
  Number.parseFloat(style.opacity) !== 0 &&
  (rect.width > 0 || rect.height > 0);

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
    return fills;
  }

  async contentPaint(
    el: Element,
    style: CSSStyleDeclaration
  ): Promise<Paint | null> {
    if (el instanceof HTMLImageElement) {
      const paint = await this.images.paint(
        imageElementSource(el),
        scaleModeOf(style.objectFit)
      );
      if (!paint) {
        this.#warnings.push(IMAGE_LEFT_OUT);
      }
      return paint;
    }
    if (el instanceof HTMLCanvasElement) {
      return await this.images.paint(canvasSource(el), "FILL");
    }
    if (el.tagName === "svg") {
      const paint = await this.images.paint(inlineSvgSource(el), "FILL");
      if (!paint) {
        this.#warnings.push("an inline SVG could not be rasterized");
      }
      return paint;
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
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (!isShown(el, style, rect)) {
      return null;
    }
    if (depth > MAX_DEPTH) {
      this.#warnings.push(TOO_DEEP);
      return null;
    }

    const fills = await this.fills(el, style);
    const stroke = strokeOf(style);
    const control = controlText(el);
    const textNodes = ownTextNodes(el);
    // Content that is only inline text (spans, links, <br>) becomes one text layer with styled
    // runs, so FigCraft lays it out as one block of text.
    const inline = control === null ? inlineItems(el, style) : null;
    const layout = layoutOf(style);
    const kind = kindOf({
      isRoot: depth === 0,
      hasElementChildren:
        inline === null &&
        [...el.children].some((child) => !SKIP_TAGS.has(child.tagName)),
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

    const opacity = Number.parseFloat(style.opacity);
    const positioned =
      style.position === "absolute" || style.position === "fixed";
    const node = snapNode({
      kind,
      name: layerName(el),
      x: rect.left - parent.left,
      y: rect.top - parent.top,
      w: rect.width,
      h: rect.height,
      opacity: Number.isFinite(opacity) ? opacity : 1,
      fills,
      stroke,
      radius: radiusOf(style, rect.width),
      clip: [style.overflowX, style.overflowY, style.overflow].includes(
        "hidden"
      ),
      layout,
      positioned,
      ...(positioned ? {} : flexChild(style, parentLayout)),
    });

    if (inline === null) {
      await this.walkContents(
        el,
        { style, rect, textNodes, depth },
        control,
        node
      );
    } else {
      const run = inlineRun(inline, style, rect, characterStyleOf, true);
      const text = run && textLayer(run, style);
      if (text) {
        node.children.push(text);
      }
    }

    if (kind === "TEXT") {
      return textElementLayer(node);
    }
    if (kind === "FRAME") {
      node.layout = autoLayoutOf(node, layout, paddingOf(style));
    }
    return node;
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
        parent.style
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
    for (const child of [
      ...el.childNodes,
      ...(el.shadowRoot?.childNodes ?? []),
    ]) {
      let layer: SnapNode | null = null;
      if (child instanceof Text && texts.has(child)) {
        const run = inlineRun(
          [{ node: child, style: parent.style }],
          parent.style,
          parent.rect,
          characterStyleOf
        );
        layer = run ? textLayer(run, parent.style) : null;
      } else if (child instanceof Element) {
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

/** Capture `el` and what it contains as layers, with their auto layout and images. */
export const captureElement = async (el: Element): Promise<Capture> => {
  const walker = new Walker();
  const layer = await walker.walk(el, el.getBoundingClientRect(), 0, null);
  if (!layer) {
    throw new Error("nothing to capture");
  }
  // Without a background of its own, the element pastes on the one it sits on in the page.
  const behind = nearestColor(ancestorBackgrounds(el));
  const root = behind === null ? layer : onBackground(layer, behind);
  root.name = layerName(el);
  markFlow(root, null);
  return { root, images: walker.images, warnings: walker.warnings };
};

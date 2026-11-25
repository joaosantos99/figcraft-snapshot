import { cssColor } from "@/src/capture/color";
import { isElement, styleOf } from "@/src/capture/dom";
import { dataUriBytes, IMAGE_TIMEOUT_MS } from "@/src/capture/images";
import { NO_RADIUS, snapNode } from "@/src/capture/model";
import type {
  Paint,
  SnapNode,
  Stroke,
  VectorSegment,
  VectorVertex,
} from "@/src/capture/model";
import {
  applyAffine,
  boundsOf,
  compose,
  parseTransform,
  elementPath,
  transformSubpaths,
} from "@/src/capture/svg-geometry";
import type { Bounds, Subpath } from "@/src/capture/svg-geometry";
import { linearHandles, radialHandles } from "@/src/fig/geometry";
import type { Affine, Point } from "@/src/fig/geometry";

class UnsupportedError extends Error {
  override name = "UnsupportedError";
}

const UNSUPPORTED_ELEMENT =
  "text, tspan, textPath, foreignObject, image, filter, mask, clipPath, " +
  "pattern, marker, switch, animate, animateMotion, animateTransform, set, script";

const GEOMETRY_TAGS = new Set([
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polygon",
  "polyline",
]);

const SKIPPED_TAGS = new Set([
  "defs",
  "title",
  "desc",
  "metadata",
  "style",
  "lineargradient",
  "radialgradient",
]);

const MAX_SEGMENTS = 100_000;

const DEFAULT_FILL = "rgb(0, 0, 0)";

const HAIRLINE = 0.001;

const number = (value: string, fallback: number) => {
  const parsed = Number.parseFloat(value);

  return Number.isFinite(parsed) ? parsed : fallback;
};

const attr = (el: Element, name: string) =>
  number(el.getAttribute(name) ?? "", 0);

const length = (
  el: Element,
  name: string,
  dimension: number,
  fallback: number
) => {
  const raw = el.getAttribute(name)?.trim();

  if (raw === undefined || raw === "") {
    return fallback;
  }

  if (raw.endsWith("%")) {
    return (Number.parseFloat(raw) / 100) * dimension;
  }

  const value = Number.parseFloat(raw);

  return Number.isFinite(value) ? value : fallback;
};

const viewBoxOf = (svg: Element) => {
  const parts = (svg.getAttribute("viewBox") ?? "")
    .match(/[-+]?[\d.]+(?:[eE][-+]?\d+)?/gu)
    ?.map(Number.parseFloat);

  if (!parts || parts.length !== 4) {
    return null;
  }

  const [x, y, w, h] = parts;

  if (
    x === undefined ||
    y === undefined ||
    w === undefined ||
    h === undefined
  ) {
    return null;
  }

  return !(w > 0) || !(h > 0) ? null : { x, y, w, h };
};

const viewportMap = (
  viewBox: Bounds | null,
  w: number,
  h: number,
  slice: boolean | null,
  alignX: number,
  alignY: number
) => {
  if (!viewBox) {
    return [1, 0, 0, 1, 0, 0] satisfies Affine;
  }

  if (slice === null) {
    const sx = w / viewBox.w;
    const sy = h / viewBox.h;

    return [sx, 0, 0, sy, -viewBox.x * sx, -viewBox.y * sy] satisfies Affine;
  }

  const scale = slice
    ? Math.max(w / viewBox.w, h / viewBox.h)
    : Math.min(w / viewBox.w, h / viewBox.h);

  return [
    scale,
    0,
    0,
    scale,
    (w - viewBox.w * scale) * alignX - viewBox.x * scale,
    (h - viewBox.h * scale) * alignY - viewBox.y * scale,
  ] satisfies Affine;
};

const align = (side: string) => {
  if (side === "Min") {
    return 0;
  }

  return side === "Max" ? 1 : 0.5;
};

const preserveAspectRatioOf = (svg: Element) => {
  const raw = svg.getAttribute("preserveAspectRatio")?.trim() ?? "";

  if (raw === "none") {
    return { slice: null, alignX: 0.5, alignY: 0.5 };
  }

  const match =
    /^(?:x(?<x>Min|Mid|Max)Y(?<y>Min|Mid|Max))(?:\s+(?<method>meet|slice))?$/u.exec(
      raw
    );

  return {
    slice: match?.groups?.method === "slice",
    alignX: align(match?.groups?.x ?? "Mid"),
    alignY: align(match?.groups?.y ?? "Mid"),
  };
};

const groupOpacity = (el: Element) => {
  const opacity = number(presentation(el, styleOf(el), "opacity") || "1", 1);

  return Math.min(Math.max(opacity, 0), 1);
};

const presentation = (
  el: Element,
  style: CSSStyleDeclaration,
  name: string
) => {
  const computed = style.getPropertyValue(name);

  if (computed !== "") {
    return computed;
  }

  let source: Element | null = el;
  let found = source.getAttribute(name);

  while (
    found === null &&
    source !== null &&
    source.tagName.toLowerCase() !== "svg"
  ) {
    source = source.parentElement;
    found = source?.getAttribute(name) ?? null;
  }

  return found ?? "";
};

const gradientStops = (grad: Element) => {
  const mine = [...grad.querySelectorAll("stop")].map((stop) => {
    const style = styleOf(stop);
    const raw = presentation(stop, style, "stop-color") || "#000000";
    const rgb = cssColor(raw);

    if (!rgb) {
      throw new UnsupportedError();
    }

    const alpha = number(presentation(stop, style, "stop-opacity") || "1", 1);
    const offsetRaw = stop.getAttribute("offset") ?? "0";

    const offset = offsetRaw.endsWith("%")
      ? Number.parseFloat(offsetRaw) / 100
      : number(offsetRaw, 0);

    return {
      color: { ...rgb, a: rgb.a * alpha },
      position: Math.min(Math.max(offset, 0), 1),
    };
  });

  if (mine.length > 0) {
    return mine;
  }

  const href = grad.getAttribute("href") ?? grad.getAttribute("xlink:href");

  if (href === null || href === "") {
    return [];
  }

  if (!href.startsWith("#")) {
    throw new UnsupportedError();
  }

  const inherited = grad
    .closest("svg")
    ?.querySelector(`#${CSS.escape(href.slice(1))}`);

  if (!inherited) {
    throw new UnsupportedError();
  }

  return gradientStops(inherited);
};

const gradientPaint = (
  id: string,
  ref: Element,
  userBox: Bounds,
  m: Affine,
  box: Bounds
) => {
  const svg = ref.closest("svg");
  const grad = svg?.querySelector(`#${CSS.escape(id)}`);

  if (!grad) {
    throw new UnsupportedError();
  }

  const tag = grad.tagName.toLowerCase();

  if (tag !== "lineargradient" && tag !== "radialgradient") {
    throw new UnsupportedError();
  }

  if ((grad.getAttribute("spreadMethod") ?? "pad").toLowerCase() !== "pad") {
    throw new UnsupportedError();
  }

  const stops = gradientStops(grad);

  const gradientTransform = parseTransform(
    grad.getAttribute("gradientTransform")
  );

  const userSpace = grad.getAttribute("gradientUnits") === "userSpaceOnUse";

  if (!userSpace && (userBox.w <= 0 || userBox.h <= 0)) {
    return null;
  }

  const coord = (name: string, fallback: number) => {
    const raw = grad.getAttribute(name)?.trim();

    if (raw === undefined || raw === "") {
      return fallback;
    }

    if (raw.endsWith("%")) {
      return Number.parseFloat(raw) / 100;
    }

    const value = Number.parseFloat(raw);

    return Number.isFinite(value) ? value : fallback;
  };

  const toBox = (p: Point) =>
    applyAffine(
      m,
      applyAffine(
        gradientTransform,
        userSpace
          ? p
          : [userBox.x + p[0] * userBox.w, userBox.y + p[1] * userBox.h]
      )
    );

  const unit = (p: Point) =>
    [
      (p[0] - box.x) / Math.max(box.w, 1e-6),
      (p[1] - box.y) / Math.max(box.h, 1e-6),
    ] satisfies Point;

  if (tag === "lineargradient") {
    const from = unit(toBox([coord("x1", 0), coord("y1", 0)]));
    const to = unit(toBox([coord("x2", 1), coord("y2", 0)]));

    if (from[0] === to[0] && from[1] === to[1]) {
      return null;
    }

    const width: Point = [
      from[0] - (to[1] - from[1]),
      from[1] + (to[0] - from[0]),
    ];

    return {
      type: "GRADIENT_LINEAR",
      stops,
      transform: linearHandles(from, to, width),
      opacity: 1,
    } satisfies Paint;
  }

  const cx = coord("cx", 0.5);
  const cy = coord("cy", 0.5);
  const radius = coord("r", 0.5);

  if (!(radius > 0)) {
    return null;
  }

  const centreUser: Point = userSpace
    ? [cx, cy]
    : [userBox.x + cx * userBox.w, userBox.y + cy * userBox.h];

  const radiusUser = userSpace
    ? radius
    : radius * Math.sqrt((userBox.w * userBox.w + userBox.h * userBox.h) / 2);

  const centre = unit(toBox(centreUser));
  const across = unit(toBox([centreUser[0] + radiusUser, centreUser[1]]));
  const below = unit(toBox([centreUser[0], centreUser[1] + radiusUser]));

  return {
    type: "GRADIENT_RADIAL",
    stops,
    transform: radialHandles(centre, across, below),
    opacity: 1,
  } satisfies Paint;
};

const STROKE_CAPS = {
  butt: "NONE",
  round: "ROUND",
  square: "SQUARE",
} as const satisfies Record<string, Stroke["cap"]>;

const STROKE_JOINS = {
  miter: "MITER",
  bevel: "BEVEL",
  round: "ROUND",
} as const satisfies Record<string, Stroke["join"]>;

const hasKey = <T extends object>(
  map: T,
  key: string
): key is Extract<keyof T, string> => Object.hasOwn(map, key);

const scaleOf = ([a, b, c, d]: Affine) => Math.sqrt(Math.abs(a * d - b * c));

const gradientRef = (value: string) =>
  /^url\(["']?#(?<id>[^)"']+)["']?\)/u.exec(value)?.groups?.id ?? null;

const fillOf = (
  el: Element,
  style: CSSStyleDeclaration,
  userBox: Bounds,
  m: Affine,
  box: Bounds
) => {
  const fillValue = presentation(el, style, "fill") || DEFAULT_FILL;
  const fillAlpha = number(presentation(el, style, "fill-opacity") || "1", 1);

  if (fillValue === "none" || fillAlpha <= 0) {
    return null;
  }

  const id = gradientRef(fillValue);

  if (id !== null) {
    return gradientPaint(id, el, userBox, m, box);
  }

  const rgb = cssColor(fillValue);

  return rgb && rgb.a > 0
    ? ({
        type: "SOLID",
        color: { ...rgb, a: 1 },
        opacity: rgb.a * fillAlpha,
      } satisfies Paint)
    : null;
};

const strokeOf = (
  el: Element,
  style: CSSStyleDeclaration,
  userBox: Bounds,
  m: Affine
) => {
  const strokeValue = presentation(el, style, "stroke");

  const strokeAlpha = number(
    presentation(el, style, "stroke-opacity") || "1",
    1
  );

  if (strokeValue === "" || strokeValue === "none" || strokeAlpha <= 0) {
    return null;
  }

  if (gradientRef(strokeValue) !== null) {
    throw new UnsupportedError();
  }

  const weight =
    number(presentation(el, style, "stroke-width") || "1", 1) * scaleOf(m);

  const rgb = cssColor(strokeValue);

  if (!(weight > 0) || !rgb || !(rgb.a > 0)) {
    return null;
  }

  const dash = presentation(el, style, "stroke-dasharray") || "none";
  const cap = presentation(el, style, "stroke-linecap") || "butt";
  const join = presentation(el, style, "stroke-linejoin") || "miter";

  const dashes =
    dash === "" || dash === "none"
      ? undefined
      : [...dash.matchAll(/[\d.]+(?:[eE][-+]?\d+)?/gu)].flatMap((value) => {
          const scaled = Number.parseFloat(value[0]) * scaleOf(m);

          return scaled > 0 ? [scaled] : [];
        });

  const stroke = {
    color: rgb,
    weight,
    independent: false,
    weights: null,
    cap: hasKey(STROKE_CAPS, cap) ? STROKE_CAPS[cap] : "NONE",
    join: hasKey(STROKE_JOINS, join) ? STROKE_JOINS[join] : "MITER",
  } satisfies Stroke;

  return dashes !== undefined && dashes.length > 0
    ? { ...stroke, dash: dashes }
    : stroke;
};

const paintsOf = (
  el: Element,
  style: CSSStyleDeclaration,
  userBox: Bounds,
  m: Affine,
  box: Bounds
) => ({
  fill: fillOf(el, style, userBox, m, box),
  stroke: strokeOf(el, style, userBox, m),
});

const networkOf = (
  subs: readonly Subpath[],
  box: Bounds,
  fill: Paint | null
) => {
  const vertices: VectorVertex[] = [];
  const segments: VectorSegment[] = [];
  const loops: number[][] = [];

  const vertexAt = (p: Point) => {
    vertices.push({ x: p[0] - box.x, y: p[1] - box.y });

    return vertices.length - 1;
  };

  for (const sub of subs) {
    const points: Point[] = [sub.start, ...sub.cubics.map((c) => c.to)];
    const indices = points.map(vertexAt);
    const loop: number[] = [];

    for (const [i, cubic] of sub.cubics.entries()) {
      const from = points[i];
      const fromIndex = indices[i];
      const toIndex = indices[i + 1];

      if (
        from === undefined ||
        fromIndex === undefined ||
        toIndex === undefined
      ) {
        continue;
      }

      loop.push(segments.length);
      segments.push({
        a: fromIndex,
        ta: [cubic.c1[0] - from[0], cubic.c1[1] - from[1]],
        b: toIndex,
        tb: [cubic.c2[0] - cubic.to[0], cubic.c2[1] - cubic.to[1]],
      });
    }

    const lastIndex = indices.at(-1);
    const [firstIndex] = indices;

    if (
      sub.cubics.length > 0 &&
      lastIndex !== undefined &&
      firstIndex !== undefined &&
      (sub.closed || fill)
    ) {
      loop.push(segments.length);
      segments.push({ a: lastIndex, ta: [0, 0], b: firstIndex, tb: [0, 0] });
    }

    loops.push(loop);
  }

  return { vertices, segments, loops };
};

const shift = (nodes: SnapNode[], dx: number, dy: number) => {
  for (const node of nodes) {
    node.x -= dx;
    node.y -= dy;
    shift(node.children, dx, dy);
  }
};

const geometryNode = (el: Element, m0: Affine, opacity: number) => {
  const tag = el.tagName.toLowerCase();

  if (!GEOMETRY_TAGS.has(tag)) {
    throw new UnsupportedError();
  }

  const style = styleOf(el);
  const user = elementPath(tag, (name) => el.getAttribute(name));

  if (
    user === null &&
    tag === "path" &&
    (el.getAttribute("d") ?? "").trim() !== ""
  ) {
    throw new UnsupportedError();
  }

  if (!user || user.length === 0) {
    return null;
  }

  const m = compose(m0, parseTransform(el.getAttribute("transform")));
  const userBox = boundsOf(user);
  const boxSubs = transformSubpaths(user, m);
  const box = boundsOf(boxSubs);
  const { fill, stroke } = paintsOf(el, style, userBox, m, box);

  if (!fill && !stroke) {
    return null;
  }

  const count = boxSubs.reduce((sum, sub) => sum + sub.cubics.length, 0);

  if (count > MAX_SEGMENTS) {
    throw new UnsupportedError();
  }

  const w = Math.max(box.w, HAIRLINE);
  const h = Math.max(box.h, HAIRLINE);

  const nonZero =
    (presentation(el, style, "fill-rule") || "nonzero") !== "evenodd";

  const { vertices, segments, loops } = networkOf(
    boxSubs,
    { x: box.x, y: box.y, w, h },
    fill
  );

  return snapNode({
    kind: "VECTOR",
    name: el.id || tag,
    x: box.x,
    y: box.y,
    w,
    h,
    opacity,
    fills: fill ? [fill] : [],
    stroke,
    radius: NO_RADIUS,
    network: {
      vertices,
      segments,
      regions: fill && loops.length > 0 ? [{ nonZero, loops }] : [],
      size: { w, h },
    },
  });
};

const useContent = (
  el: Element,
  m: Affine,
  opacity: number,
  viewport: { readonly w: number; readonly h: number },
  seen: ReadonlySet<Element>,
  depth: number
) => {
  const href = el.getAttribute("href") ?? el.getAttribute("xlink:href") ?? "";

  if (!href.startsWith("#")) {
    throw new UnsupportedError();
  }

  const target = el
    .closest("svg")
    ?.querySelector(`#${CSS.escape(href.slice(1))}`);

  if (!target || seen.has(target)) {
    throw new UnsupportedError();
  }

  const seenNow = new Set([...seen, target]);
  const x = attr(el, "x");
  const y = attr(el, "y");
  const here = compose(m, [1, 0, 0, 1, x, y]);
  const own = compose(here, parseTransform(el.getAttribute("transform")));

  if (target.tagName.toLowerCase() === "symbol") {
    const w = length(el, "width", viewport.w, viewport.w);
    const h = length(el, "height", viewport.h, viewport.h);

    if (!(w > 0) || !(h > 0)) {
      throw new UnsupportedError();
    }

    const preserve = preserveAspectRatioOf(target);

    const map = compose(
      here,
      viewportMap(
        viewBoxOf(target),
        w,
        h,
        preserve.slice,
        preserve.alignX,
        preserve.alignY
      )
    );

    const nodes = walkContent(
      target,
      map,
      opacity * groupOpacity(el),
      { w, h },
      seenNow,
      depth + 1
    );

    const origin = applyAffine(m, [x, y]);
    const corner = applyAffine(m, [x + w, y + h]);
    shift(
      nodes,
      Math.min(origin[0], corner[0]),
      Math.min(origin[1], corner[1])
    );

    return nodes;
  }

  if (GEOMETRY_TAGS.has(target.tagName.toLowerCase())) {
    const node = geometryNode(target, own, opacity * groupOpacity(el));

    return node ? [node] : [];
  }

  return walkContent(
    target,
    own,
    opacity * groupOpacity(el),
    viewport,
    seenNow,
    depth + 1
  );
};

const nestedSvg = (
  el: Element,
  m: Affine,
  opacity: number,
  viewport: { readonly w: number; readonly h: number },
  seen: ReadonlySet<Element>,
  depth: number
) => {
  const x = length(el, "x", viewport.w, 0);
  const y = length(el, "y", viewport.h, 0);
  const w = length(el, "width", viewport.w, viewport.w);
  const h = length(el, "height", viewport.h, viewport.h);

  if (!(w > 0) || !(h > 0)) {
    throw new UnsupportedError();
  }

  const preserve = preserveAspectRatioOf(el);

  const map = compose(
    compose(m, [1, 0, 0, 1, x, y]),
    viewportMap(
      viewBoxOf(el),
      w,
      h,
      preserve.slice,
      preserve.alignX,
      preserve.alignY
    )
  );

  const nodes = walkContent(
    el,
    map,
    opacity * groupOpacity(el),
    { w, h },
    new Set(seen),
    depth + 1
  );

  const origin = applyAffine(m, [x, y]);
  const corner = applyAffine(m, [x + w, y + h]);

  const box = {
    x: Math.min(origin[0], corner[0]),
    y: Math.min(origin[1], corner[1]),
    w: Math.abs(corner[0] - origin[0]),
    h: Math.abs(corner[1] - origin[1]),
  };

  shift(nodes, box.x, box.y);

  return snapNode({
    kind: "FRAME",
    name: el.id || "svg",
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    opacity,
    fills: [],
    stroke: null,
    radius: NO_RADIUS,
    children: nodes,
  });
};

const walkContent = (
  el: Element,
  m: Affine,
  opacity: number,
  viewport: { readonly w: number; readonly h: number },
  seen: ReadonlySet<Element>,
  depth: number
) => {
  if (depth > 50) {
    throw new UnsupportedError();
  }

  const nodes: SnapNode[] = [];

  for (const child of el.childNodes) {
    if (!isElement(child)) {
      continue;
    }

    const tag = child.tagName.toLowerCase();

    if (SKIPPED_TAGS.has(tag)) {
      continue;
    }

    if (tag === "g") {
      nodes.push(
        ...walkContent(
          child,
          compose(m, parseTransform(child.getAttribute("transform"))),
          opacity * groupOpacity(child),
          viewport,
          seen,
          depth + 1
        )
      );
      continue;
    }

    if (tag === "svg") {
      nodes.push(nestedSvg(child, m, opacity, viewport, seen, depth + 1));
      continue;
    }

    if (tag === "use") {
      nodes.push(...useContent(child, m, opacity, viewport, seen, depth));
      continue;
    }

    const node = geometryNode(child, m, opacity);

    if (node) {
      nodes.push(node);
    }
  }

  return nodes;
};

/**
 * Tells an `<svg>` element, inline or the root of a parsed document, from other elements.
 *
 * @param el - The element to check.
 * @returns Whether it is an `<svg>`.
 */
export const isSvgRoot = (el: Element) => el.tagName.toLowerCase() === "svg";

/**
 * Turns an inline `<svg>`'s content into vector layers placed in its box, in document order.
 * Anything a vector network can't hold (text, filters, masks, animations, gradient strokes, an
 * element of more than 100 000 segments, where FigCraft caps at 200 000, or one it doesn't know)
 * throws, and callers rasterize the whole SVG as the page draws it. Paint properties come from the
 * computed style, falling back to presentation attributes inherited through the `g`s and the
 * `svg` when the style comes up empty (some test DOMs, or a property nothing sets).
 *
 * @param svg - The `<svg>` element.
 * @param box - The svg's laid-out size, which its viewBox maps onto.
 * @returns The layers, positioned from the svg's origin.
 */
export const svgVectorNodes = (
  svg: Element,
  box: { readonly width: number; readonly height: number }
) => {
  if (svg.querySelector(UNSUPPORTED_ELEMENT)) {
    throw new UnsupportedError();
  }

  const viewBox = viewBoxOf(svg);
  const preserve = preserveAspectRatioOf(svg);

  const map = viewportMap(
    viewBox,
    box.width,
    box.height,
    preserve.slice,
    preserve.alignX,
    preserve.alignY
  );

  return walkContent(
    svg,
    map,
    1,
    viewBox ?? { w: box.width, h: box.height },
    new Set(),
    0
  );
};

/**
 * Runs `svgVectorNodes`, turning its throw into `null`.
 *
 * @param svg - The `<svg>` element.
 * @param box - The svg's laid-out size.
 * @returns The vector layers, or `null` when the SVG rasterizes instead.
 */
export const trySvgVectorNodes = (
  svg: Element,
  box: { readonly width: number; readonly height: number }
) => {
  try {
    return svgVectorNodes(svg, box);
  } catch {
    return null;
  }
};

/**
 * Guesses from its address whether an `<img>` shows an SVG; a fetch of the markup decides the rest.
 *
 * @param src - The image's address.
 * @returns Whether it is an SVG `data:` URI or ends in `.svg`.
 */
export const svgSourceLooksLikeSvg = (src: string) =>
  /^data:image\/svg\+xml/iu.test(src) || /\.svg(?:[?#]|$)/iu.test(src);

const looksLikeSvgMarkup = (text: string) => {
  const head = text.slice(0, 1000).trimStart();

  return head.startsWith("<") && /<svg[\s>]/iu.test(head);
};

/**
 * Reads an SVG's markup from a `data:` URI or a same-origin or CORS-fetchable address.
 *
 * @param src - The image's address.
 * @returns The markup, or `null` when it can't be read in time or isn't SVG.
 */
export const svgMarkup = async (src: string) => {
  try {
    if (src.startsWith("data:")) {
      const text = new TextDecoder().decode(dataUriBytes(src));

      return looksLikeSvgMarkup(text) ? text : null;
    }

    const response = await fetch(src, {
      mode: "cors",
      credentials: "omit",
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    });

    if (!response.ok) {
      return null;
    }

    const text = await response.text();

    return looksLikeSvgMarkup(text) ? text : null;
  } catch {
    return null;
  }
};

/**
 * Parses an SVG document's markup into vector layers, for `<img>` elements showing SVGs whose
 * bytes the page already has or the capture can read.
 *
 * @param markup - The SVG document's text.
 * @param box - The image's laid-out size.
 * @returns The vector layers, or `null` when it isn't an SVG or rasterizes.
 */
export const svgMarkupNodes = (
  markup: string,
  box: { readonly width: number; readonly height: number }
) => {
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  const root = doc.documentElement;

  if (root === null || root.querySelector("parsererror") !== null) {
    return null;
  }

  return trySvgVectorNodes(root, box);
};

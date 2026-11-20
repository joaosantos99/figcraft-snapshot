import type {
  CrossAlign,
  FlexLayout,
  Layout,
  MainAlign,
  Padding,
  SnapNode,
  TrackSpan,
} from "@/src/capture/model";

export type LayoutStyle = Pick<
  CSSStyleDeclaration,
  | "display"
  | "paddingTop"
  | "paddingRight"
  | "paddingBottom"
  | "paddingLeft"
  | "borderTopWidth"
  | "borderRightWidth"
  | "borderBottomWidth"
  | "borderLeftWidth"
  | "columnGap"
  | "rowGap"
  | "gridTemplateColumns"
  | "gridTemplateRows"
  | "flexDirection"
  | "justifyContent"
  | "alignItems"
  | "flexWrap"
>;

const MAIN_ALIGN: Readonly<Partial<Record<string, MainAlign>>> = {
  "flex-start": "MIN",
  start: "MIN",
  left: "MIN",
  center: "CENTER",
  "flex-end": "MAX",
  end: "MAX",
  right: "MAX",
  "space-between": "SPACE_BETWEEN",
  "space-around": "SPACE_AROUND",
  "space-evenly": "SPACE_EVENLY_CSS",
};

const CROSS_ALIGN: Readonly<Partial<Record<string, CrossAlign>>> = {
  "flex-start": "MIN",
  start: "MIN",
  center: "CENTER",
  "flex-end": "MAX",
  end: "MAX",
  baseline: "BASELINE",
};

const MAX_TRACKS = 1000;

const px = (value: string): number => Number.parseFloat(value) || 0;

/** A computed `grid-template-*`, which the browser resolves to pixels, as track sizes. */
const trackSizes = (value: string): number[] =>
  value
    .trim()
    .split(/\s+/u)
    .filter((track) => track !== "")
    .map(px)
    .slice(0, MAX_TRACKS);

/** The auto layout for a flex or grid container, or `null` for any other display. */
export const layoutOf = (style: LayoutStyle): Layout | null => {
  const { display } = style;
  const isFlex = display === "flex" || display === "inline-flex";
  const isGrid = display === "grid" || display === "inline-grid";
  if (!isFlex && !isGrid) {
    return null;
  }
  // FigCraft measures padding from the frame's edge, which is outside the CSS border.
  const padding = [
    px(style.paddingTop) + px(style.borderTopWidth),
    px(style.paddingRight) + px(style.borderRightWidth),
    px(style.paddingBottom) + px(style.borderBottomWidth),
    px(style.paddingLeft) + px(style.borderLeftWidth),
  ] as const;
  const columnGap = px(style.columnGap);
  const rowGap = px(style.rowGap);

  if (isGrid) {
    const cols = trackSizes(style.gridTemplateColumns);
    const rows = trackSizes(style.gridTemplateRows);
    if (cols.length === 0 || rows.length === 0) {
      return null;
    }
    return {
      mode: "GRID",
      gap: columnGap,
      crossGap: rowGap,
      padding,
      cols,
      rows,
    };
  }

  const column = style.flexDirection.includes("column");
  return {
    mode: column ? "VERTICAL" : "HORIZONTAL",
    gap: column ? rowGap : columnGap,
    crossGap: column ? columnGap : rowGap,
    padding,
    mainAlign: MAIN_ALIGN[style.justifyContent] ?? "MIN",
    crossAlign: CROSS_ALIGN[style.alignItems] ?? "MIN",
    stretchChildren:
      style.alignItems === "stretch" || style.alignItems === "normal",
    wrap: style.flexWrap !== "nowrap" && style.flexWrap !== "",
    hug: display === "inline-flex",
  };
};

/**
 * The tracks a box from `from` to `to` covers in one axis of a grid whose first track starts at
 * `start`: the first one it overlaps by more than half a pixel, and how many.
 */
export const gridSpan = (
  sizes: readonly number[],
  gap: number,
  start: number,
  from: number,
  to: number
): TrackSpan => {
  let at = start;
  let first = -1;
  let span = 0;
  for (const [i, size] of sizes.entries()) {
    const end = at + size;
    if (from < end - 0.5 && to > at + 0.5) {
      if (first === -1) {
        first = i;
      }
      span += 1;
    }
    at = end + gap;
  }
  return { index: Math.max(0, first), span: Math.max(1, span) };
};

/** Mark which layers flow in their parent's auto layout, and anchor grid children to tracks. */
export const markFlow = (node: SnapNode, parentLayout: Layout | null): void => {
  node.flow = parentLayout !== null && !node.positioned;
  if (parentLayout?.mode === "GRID" && node.flow) {
    const { 0: top, 3: left } = parentLayout.padding;
    node.gridAnchor = {
      col: gridSpan(
        parentLayout.cols,
        parentLayout.gap,
        left,
        node.x,
        node.x + node.w
      ),
      row: gridSpan(
        parentLayout.rows,
        parentLayout.crossGap,
        top,
        node.y,
        node.y + node.h
      ),
    };
  }
  for (const child of node.children) {
    markFlow(child, node.layout);
  }
};

/** How far apart children may sit and still count as evenly spaced, in pixels. */
const EVEN = 0.5;

const round2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * Fit a flex layout's gap and main-axis padding to where the browser put the children in `frame`.
 * Auto layout spaces children with one gap and has no margins, so spacing that comes from margins
 * is lost unless it is measured. `null` when the children aren't evenly spaced: no single gap can
 * place them, so the frame keeps them where they are instead. Wrapping layouts keep their CSS.
 */
export const fitFlexSpacing = (
  layout: FlexLayout,
  frame: Pick<SnapNode, "w" | "h">,
  children: readonly SnapNode[]
): FlexLayout | null => {
  if (layout.wrap) {
    return layout;
  }
  const horizontal = layout.mode === "HORIZONTAL";
  const spans = children
    .filter((child) => !child.positioned)
    .map((child) =>
      horizontal
        ? { start: child.x, end: child.x + child.w }
        : { start: child.y, end: child.y + child.h }
    );
  const [first] = spans;
  const last = spans.at(-1);
  if (first === undefined || last === undefined) {
    return layout;
  }
  const gaps = spans
    .slice(1)
    .map((span, i) => span.start - (spans[i]?.end ?? 0));
  if (gaps.length > 0 && Math.max(...gaps) - Math.min(...gaps) > EVEN) {
    return null;
  }
  const gap =
    gaps.length === 0
      ? layout.gap
      : gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
  const before = round2(first.start);
  const after = round2((horizontal ? frame.w : frame.h) - last.end);
  const [top, right, bottom, left] = layout.padding;
  const padding: Padding = horizontal
    ? [top, after, bottom, before]
    : [before, right, after, left];
  return { ...layout, gap: round2(gap), padding };
};

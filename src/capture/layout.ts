import type {
  CrossAlign,
  GridLayout,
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

export type PaddingStyle = Pick<
  LayoutStyle,
  | "paddingTop"
  | "paddingRight"
  | "paddingBottom"
  | "paddingLeft"
  | "borderTopWidth"
  | "borderRightWidth"
  | "borderBottomWidth"
  | "borderLeftWidth"
>;

/** Padding as FigCraft measures it: from the frame's edge, which is outside the CSS border. */
export const paddingOf = (style: PaddingStyle): Padding => [
  px(style.paddingTop) + px(style.borderTopWidth),
  px(style.paddingRight) + px(style.borderRightWidth),
  px(style.paddingBottom) + px(style.borderBottomWidth),
  px(style.paddingLeft) + px(style.borderLeftWidth),
];

/** The grid auto layout for a grid container's style, or `null` when it has no readable tracks. */
const gridLayoutOf = (
  style: LayoutStyle,
  padding: Padding,
  columnGap: number,
  rowGap: number
): Layout | null => {
  const colsValue = style.gridTemplateColumns;
  const rowsValue = style.gridTemplateRows;
  // A subgrid's tracks are the parent grid's, for the tracks of it the element spans; they
  // resolve once the element's place in its parent is known (in `markFlow`).
  const subgridCols = colsValue.trim().startsWith("subgrid");
  const subgridRows = rowsValue.trim().startsWith("subgrid");
  const cols = subgridCols ? [] : trackSizes(colsValue);
  const rows = subgridRows ? [] : trackSizes(rowsValue);
  if (
    (cols.length === 0 && !subgridCols) ||
    (rows.length === 0 && !subgridRows)
  ) {
    return null;
  }
  return {
    mode: "GRID",
    gap: columnGap,
    crossGap: rowGap,
    padding,
    cols,
    rows,
    ...(subgridCols ? { subgridCols: true } : {}),
    ...(subgridRows ? { subgridRows: true } : {}),
  };
};

/** The auto layout for a flex or grid container, or `null` for any other display. */
export const layoutOf = (style: LayoutStyle): Layout | null => {
  const { display } = style;
  const isFlex = display === "flex" || display === "inline-flex";
  const isGrid = display === "grid" || display === "inline-grid";
  if (!isFlex && !isGrid) {
    return null;
  }
  const padding = paddingOf(style);
  const columnGap = px(style.columnGap);
  const rowGap = px(style.rowGap);

  if (isGrid) {
    return gridLayoutOf(style, padding, columnGap, rowGap);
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
 * `start`: the one it covers most of (a line's glyph boxes reach a little into the track before
 * theirs), and how many it overlaps at all.
 */
export const gridSpan = (
  sizes: readonly number[],
  gap: number,
  start: number,
  from: number,
  to: number
): TrackSpan => {
  let at = start;
  let index = -1;
  let best = 0;
  let span = 0;
  for (const [i, size] of sizes.entries()) {
    const end = at + size;
    if (from < end - 0.5 && to > at + 0.5) {
      const overlap = Math.min(to, end) - Math.max(from, at);
      if (index === -1 || overlap > best) {
        index = i;
        best = overlap;
      }
      span += 1;
    }
    at = end + gap;
  }
  return { index: Math.max(0, index), span: Math.max(1, span) };
};

/**
 * The tracks of `sizes` the subgrid at `index` spans, `span` of them, with the subgrid's own
 * `before` / `after` padding taken off the end tracks, where the spec puts it.
 */
const trackRange = (
  sizes: readonly number[],
  index: number,
  span: number,
  before: number,
  after: number
): number[] => {
  const range = sizes.slice(index, index + span);
  if (range.length === 0) {
    return [];
  }
  const tracks = [...range];
  const [first] = tracks;
  const last = tracks.at(-1);
  tracks[0] = Math.max(0, (first ?? 0) - before);
  tracks[tracks.length - 1] = Math.max(0, (last ?? 0) - after);
  return tracks;
};

/**
 * A subgrid's tracks are the parent grid's own, for the tracks of it the element spans, now that
 * its place in that parent is measured. Without a place (a subgrid picked as the whole capture)
 * the tracks stay as they were read: empty.
 */
const resolveSubgrid = (node: SnapNode, parentLayout: GridLayout): void => {
  const { layout, gridAnchor } = node;
  if (layout?.mode !== "GRID" || gridAnchor === null) {
    return;
  }
  const [top, right, bottom, left] = layout.padding;
  node.layout = {
    ...layout,
    cols:
      layout.subgridCols === true
        ? trackRange(
            parentLayout.cols,
            gridAnchor.col.index,
            gridAnchor.col.span,
            left,
            right
          )
        : layout.cols,
    rows:
      layout.subgridRows === true
        ? trackRange(
            parentLayout.rows,
            gridAnchor.row.index,
            gridAnchor.row.span,
            top,
            bottom
          )
        : layout.rows,
  };
};

/**
 * Mark which layers flow in their parent's auto layout, and anchor grid children to tracks.
 */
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
    resolveSubgrid(node, parentLayout);
  }
  for (const child of node.children) {
    markFlow(child, node.layout);
  }
};

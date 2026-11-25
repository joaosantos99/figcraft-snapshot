import { snapNode } from "@/src/capture/model";
import type {
  CrossAlign,
  FlexLayout,
  Layout,
  Padding,
  SnapNode,
} from "@/src/capture/model";

/** How far apart two edges may be and still count as lined up, in pixels. */
const EVEN = 0.5;

/** How much the spaces between children may differ and still be one gap (sub-pixel rounding). */
const EVEN_SPACING = 1;

const round2 = (value: number): number => Math.round(value * 100) / 100;

type Direction = FlexLayout["mode"];

interface Span {
  readonly start: number;
  readonly end: number;
}

const mainSpan = (direction: Direction, node: SnapNode): Span =>
  direction === "HORIZONTAL"
    ? { start: node.x, end: node.x + node.w }
    : { start: node.y, end: node.y + node.h };

const crossSpan = (direction: Direction, node: SnapNode): Span =>
  direction === "HORIZONTAL"
    ? { start: node.y, end: node.y + node.h }
    : { start: node.x, end: node.x + node.w };

/** Whether each child starts where the one before it ends, or later, along `direction`. */
const inSequence = (
  direction: Direction,
  children: readonly SnapNode[]
): boolean =>
  children.every((child, i) => {
    const before = children[i - 1];
    return (
      before === undefined ||
      mainSpan(direction, child).start >= mainSpan(direction, before).end - EVEN
    );
  });

/**
 * The direction normal flow put `children` in: stacked one under another (block boxes) is
 * vertical, side by side on one line (inline blocks) is horizontal; `null` when it is neither
 * (several rows, floats, overlaps), which auto layout can't place.
 */
export const flowDirection = (
  children: readonly SnapNode[]
): Direction | null => {
  const flow = children.filter((child) => !child.positioned);
  if (flow.length === 0) {
    return null;
  }
  if (inSequence("VERTICAL", flow)) {
    return "VERTICAL";
  }
  return inSequence("HORIZONTAL", flow) ? "HORIZONTAL" : null;
};

/** A vertical or horizontal auto layout with nothing fitted yet. */
const flowLayout = (mode: Direction, padding: Padding): FlexLayout => ({
  mode,
  gap: 0,
  crossGap: 0,
  padding,
  mainAlign: "MIN",
  crossAlign: "MIN",
  stretchChildren: false,
  wrap: false,
  hug: false,
});

/** A transparent layer that holds `size` of space between two children. */
const spacer = (
  direction: Direction,
  at: number,
  crossStart: number,
  size: number
): SnapNode =>
  direction === "HORIZONTAL"
    ? snapNode({ name: "Spacer", x: at, y: crossStart, w: size, h: 0 })
    : snapNode({ name: "Spacer", x: crossStart, y: at, w: 0, h: size });

/**
 * A transparent frame across the layout holding `child` where the page put it, for a child that
 * sits neither stretched nor where the layout aligns its siblings.
 */
const holder = (
  direction: Direction,
  child: SnapNode,
  crossStart: number,
  crossSize: number
): SnapNode => {
  const box =
    direction === "HORIZONTAL"
      ? { x: child.x, y: crossStart, w: child.w, h: crossSize }
      : { x: crossStart, y: child.y, w: crossSize, h: child.h };
  child.x -= box.x;
  child.y -= box.y;
  return snapNode({
    name: child.name,
    ...box,
    stretch: true,
    paintOrder: child.paintOrder,
    children: [child],
  });
};

interface CrossFit {
  /** Distance from the layout's cross-axis start (after padding) to the child. */
  readonly before: number;
  /** Distance from the child to the layout's cross-axis end (before padding). */
  readonly after: number;
}

const FITS: Readonly<
  Record<"MIN" | "CENTER" | "MAX", (fit: CrossFit) => boolean>
> = {
  MIN: ({ before }) => Math.abs(before) <= EVEN,
  CENTER: ({ before, after }) => Math.abs(before - after) <= 2 * EVEN,
  MAX: ({ after }) => Math.abs(after) <= EVEN,
};

/**
 * Text that sizes to its own width: stretching it would fix its width, and in FigCraft's fonts it
 * may need more room than the page gave it.
 */
const sizesToText = (child: SnapNode): boolean =>
  child.text?.autoResize === "WIDTH_AND_HEIGHT";

const fills = (fit: CrossFit): boolean => FITS.MIN(fit) && FITS.MAX(fit);

/** The alignment most of the children that don't fill the layout sit at; left/top on a tie. */
const commonAlign = (fits: readonly CrossFit[]): "MIN" | "CENTER" | "MAX" => {
  const loose = fits.filter((fit) => !fills(fit));
  const count = (align: "MIN" | "CENTER" | "MAX") =>
    loose.filter(FITS[align]).length;
  let best: "MIN" | "CENTER" | "MAX" = "MIN";
  for (const align of ["CENTER", "MAX"] as const) {
    if (count(align) > count(best)) {
      best = align;
    }
  }
  return best;
};

/** How `fitLayout` decided to place the children. */
interface Placement {
  readonly direction: Direction;
  /** Whether one gap spaces them all; else spacers go between them. */
  readonly even: boolean;
  readonly crossStart: number;
  readonly crossSize: number;
  /** The layout's cross alignment; BASELINE keeps the children as the CSS has them. */
  readonly align: CrossAlign;
  readonly fitOf: (child: SnapNode) => CrossFit;
}

/** `children` with spacers between them where needed, and each one stretched, aligned or held. */
const placeChildren = (
  children: readonly SnapNode[],
  placement: Placement
): SnapNode[] => {
  const { direction, even, crossStart, crossSize, align, fitOf } = placement;
  const placed: SnapNode[] = [];
  // Where the previous child ends, read before a holder moves it into its own frame.
  let previousEnd: number | undefined;
  for (const child of children) {
    if (child.positioned) {
      placed.push(child);
      continue;
    }
    const { start, end } = mainSpan(direction, child);
    const space = previousEnd === undefined ? 0 : start - previousEnd;
    if (!even && space > EVEN) {
      placed.push(spacer(direction, start - space, crossStart, round2(space)));
    }
    previousEnd = end;
    const fit = fitOf(child);
    if (align === "BASELINE") {
      placed.push(child);
    } else if (fills(fit) && !sizesToText(child)) {
      child.stretch = true;
      placed.push(child);
    } else if (FITS[align](fit)) {
      child.stretch = false;
      placed.push(child);
    } else {
      placed.push(holder(direction, child, crossStart, crossSize));
    }
  }
  return placed;
};

/**
 * Fit `layout` to where the page put `node`'s children, so FigCraft's auto layout places them
 * the same way:
 * - main axis: the padding runs to the first and last child; even spacing is the gap, uneven
 *   spacing (from margins) is held by spacers between the children
 * - cross axis: children that fill it stretch; the layout aligns where most of the rest sit; a
 *   child that sits anywhere else goes in a holder frame that keeps it there
 *
 * Changes `node.children` (spacers, holders) and the children's `stretch`. `null` when the
 * children overlap along the main axis or reach past the frame's ends, which auto layout can't do.
 */
const fitLayout = (node: SnapNode, layout: FlexLayout): FlexLayout | null => {
  const direction = layout.mode;
  const flow = node.children.filter((child) => !child.positioned);
  const [first] = flow;
  const last = flow.at(-1);
  if (first === undefined || last === undefined) {
    return layout;
  }
  if (!inSequence(direction, flow)) {
    return null;
  }
  const horizontal = direction === "HORIZONTAL";
  // Measured before placing: a holder moves its child to its own corner.
  const leading = round2(mainSpan(direction, first).start);
  const trailing = round2(
    (horizontal ? node.w : node.h) - mainSpan(direction, last).end
  );
  // Children reaching past the frame's ends would need negative padding.
  if (leading < -EVEN || trailing < -EVEN) {
    return null;
  }
  const [top, right, bottom, left] = layout.padding;
  const crossStart = horizontal ? top : left;
  const crossEnd =
    (horizontal ? node.h : node.w) - (horizontal ? bottom : right);

  // Main axis: one gap when the spacing is even, else spacers.
  const spacing = flow.slice(1).map((child, i) => {
    const before = flow[i];
    return before === undefined
      ? 0
      : mainSpan(direction, child).start - mainSpan(direction, before).end;
  });
  const even =
    spacing.length === 0 ||
    Math.max(...spacing) - Math.min(...spacing) <= EVEN_SPACING;
  const gap =
    even && spacing.length > 0
      ? spacing.reduce((sum, value) => sum + value, 0) / spacing.length
      : 0;

  // Cross axis: stretch what fills it, align to where most of the rest sit, hold the others.
  const fitOf = (child: SnapNode): CrossFit => {
    const span = crossSpan(direction, child);
    return { before: span.start - crossStart, after: crossEnd - span.end };
  };
  const keepCss = layout.crossAlign === "BASELINE";
  const align: CrossAlign = keepCss
    ? layout.crossAlign
    : commonAlign(flow.map(fitOf));

  node.children = placeChildren(node.children, {
    direction,
    even,
    crossStart,
    crossSize: crossEnd - crossStart,
    align,
    fitOf,
  });
  return {
    ...layout,
    gap: round2(gap),
    padding: horizontal
      ? [top, trailing, bottom, leading]
      : [leading, right, trailing, left],
    crossAlign: align,
  };
};

/**
 * The auto layout for frame `node`: its CSS flex layout fitted to its children, or for any other
 * container the direction normal flow put the children in. Grids and wrapping flex layouts keep
 * their CSS. `null` when auto layout can't place the children as the page did; the frame then
 * keeps them where they are.
 */
export const autoLayoutOf = (
  node: SnapNode,
  css: Layout | null,
  padding: Padding
): Layout | null => {
  if (css?.mode === "GRID" || css?.wrap === true) {
    return css;
  }
  if (css !== null) {
    return fitLayout(node, css);
  }
  const direction = flowDirection(node.children);
  return direction === null
    ? null
    : fitLayout(node, flowLayout(direction, padding));
};

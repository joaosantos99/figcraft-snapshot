import { snapNode } from "@/src/capture/model";
import type {
  CrossAlign,
  FlexLayout,
  Layout,
  Padding,
  SnapNode,
} from "@/src/capture/model";

const LINED_UP_PX = 0.5;

const SAME_GAP_PX = 1;

const round2 = (value: number) => Math.round(value * 100) / 100;

type Direction = FlexLayout["mode"];

interface Span {
  readonly start: number;
  readonly end: number;
}

const mainSpan = (direction: Direction, node: SnapNode) =>
  direction === "HORIZONTAL"
    ? ({ start: node.x, end: node.x + node.w } satisfies Span)
    : ({ start: node.y, end: node.y + node.h } satisfies Span);

const crossSpan = (direction: Direction, node: SnapNode) =>
  direction === "HORIZONTAL"
    ? ({ start: node.y, end: node.y + node.h } satisfies Span)
    : ({ start: node.x, end: node.x + node.w } satisfies Span);

const inSequence = (direction: Direction, children: readonly SnapNode[]) =>
  children.every((child, i) => {
    const before = children[i - 1];

    return (
      before === undefined ||
      mainSpan(direction, child).start >=
        mainSpan(direction, before).end - LINED_UP_PX
    );
  });

/**
 * The direction normal flow put `children` in: stacked one under another (block boxes) is
 * vertical, side by side on one line (inline blocks) is horizontal; `null` when it is neither
 * (several rows, floats, overlaps), which auto layout can't place.
 *
 * @param children - The layers of one frame, positioned ones ignored.
 * @returns `VERTICAL`, `HORIZONTAL` or `null`.
 */
export const flowDirection = (children: readonly SnapNode[]) => {
  const flow = children.filter((child) => !child.positioned);

  if (flow.length === 0) {
    return null;
  }

  if (inSequence("VERTICAL", flow)) {
    return "VERTICAL";
  }

  return inSequence("HORIZONTAL", flow) ? "HORIZONTAL" : null;
};

const flowLayout = (mode: Direction, padding: Padding) =>
  ({
    mode,
    gap: 0,
    crossGap: 0,
    padding,
    mainAlign: "MIN",
    crossAlign: "MIN",
    stretchChildren: false,
    wrap: false,
    hug: false,
  }) satisfies FlexLayout;

const spacer = (
  direction: Direction,
  at: number,
  crossStart: number,
  size: number
) =>
  direction === "HORIZONTAL"
    ? snapNode({ name: "Spacer", x: at, y: crossStart, w: size, h: 0 })
    : snapNode({ name: "Spacer", x: crossStart, y: at, w: 0, h: size });

const holder = (
  direction: Direction,
  child: SnapNode,
  crossStart: number,
  crossSize: number
) => {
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
  readonly before: number;
  readonly after: number;
}

const FITS: Readonly<
  Record<"MIN" | "CENTER" | "MAX", (fit: CrossFit) => boolean>
> = {
  MIN: ({ before }) => Math.abs(before) <= LINED_UP_PX,
  CENTER: ({ before, after }) => Math.abs(before - after) <= 2 * LINED_UP_PX,
  MAX: ({ after }) => Math.abs(after) <= LINED_UP_PX,
};

const sizesToText = (child: SnapNode) =>
  child.text?.autoResize === "WIDTH_AND_HEIGHT";

const fills = (fit: CrossFit) => FITS.MIN(fit) && FITS.MAX(fit);

const commonAlign = (fits: readonly CrossFit[]) => {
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

interface Placement {
  readonly direction: Direction;
  readonly even: boolean;
  readonly crossStart: number;
  readonly crossSize: number;
  readonly align: CrossAlign;
  readonly fitOf: (child: SnapNode) => CrossFit;
}

const placeChildren = (children: readonly SnapNode[], placement: Placement) => {
  const { direction, even, crossStart, crossSize, align, fitOf } = placement;
  const placed: SnapNode[] = [];
  let previousEnd: number | undefined;

  for (const child of children) {
    if (child.positioned) {
      placed.push(child);
      continue;
    }

    const { start, end } = mainSpan(direction, child);
    const space = previousEnd === undefined ? 0 : start - previousEnd;

    if (!even && space > LINED_UP_PX) {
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

const fitLayout = (node: SnapNode, layout: FlexLayout) => {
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
  const leading = round2(mainSpan(direction, first).start);

  const trailing = round2(
    (horizontal ? node.w : node.h) - mainSpan(direction, last).end
  );

  if (leading < -LINED_UP_PX || trailing < -LINED_UP_PX) {
    return null;
  }

  const [top, right, bottom, left] = layout.padding;
  const crossStart = horizontal ? top : left;

  const crossEnd =
    (horizontal ? node.h : node.w) - (horizontal ? bottom : right);

  const spacing = flow.slice(1).map((child, i) => {
    const before = flow[i];

    return before === undefined
      ? 0
      : mainSpan(direction, child).start - mainSpan(direction, before).end;
  });

  const even =
    spacing.length === 0 ||
    Math.max(...spacing) - Math.min(...spacing) <= SAME_GAP_PX;

  const gap =
    even && spacing.length > 0
      ? spacing.reduce((sum, value) => sum + value, 0) / spacing.length
      : 0;

  const fitOf = (child: SnapNode) => {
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
  } satisfies FlexLayout;
};

/**
 * The auto layout for frame `node`: its CSS flex layout fitted to its children, or for any other
 * container the direction normal flow put the children in. Grids and wrapping flex layouts keep
 * their CSS.
 *
 * Fitting matches FigCraft's auto layout to where the page put the children. Main axis: the
 * padding runs to the first and last child; even spacing is the gap, uneven spacing (from
 * margins) is held by spacer layers between the children. Cross axis: children that fill it
 * stretch (except text that sizes to its own width, which FigCraft's fonts may make wider); the
 * layout aligns where most of the rest sit, left/top on a tie; a child that sits anywhere else
 * goes in a transparent holder frame that keeps it there. A `BASELINE` alignment keeps the
 * children as the CSS has them.
 *
 * @param node - The frame; its `children` gain spacers and holders, and their `stretch` changes.
 * @param css - The frame's CSS flex or grid layout, `null` for any other display.
 * @param padding - The frame's padding, for a layout from normal flow.
 * @returns The fitted layout, or `null` when auto layout can't place the children as the page
 *   did (they overlap along the main axis or reach past the frame's ends); the frame then keeps
 *   them where they are.
 */
export const autoLayoutOf = (
  node: SnapNode,
  css: Layout | null,
  padding: Padding
) => {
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

import type { SnapNode } from "@/src/capture/model";

/** The parts of a computed style that say where an element paints among its siblings. */
export type StackStyle = Pick<
  CSSStyleDeclaration,
  | "position"
  | "zIndex"
  | "opacity"
  | "transform"
  | "filter"
  | "isolation"
  | "mixBlendMode"
  | "willChange"
  | "contain"
>;

const zIndexOf = (style: StackStyle): number | null => {
  const z = Number.parseInt(style.zIndex, 10);
  return Number.isFinite(z) ? z : null;
};

/** `z-index` applies to positioned boxes, and to flex and grid items. */
const zApplies = (style: StackStyle, inFlexOrGrid: boolean): boolean =>
  style.position !== "static" || inFlexOrGrid;

/**
 * Where an element paints in the stacking context it belongs to, as CSS orders it: negative
 * `z-index` first, then boxes in flow, then positioned boxes (`z-index` auto or 0) in page order,
 * then positive `z-index` upwards.
 */
export const ownPaintOrder = (
  style: StackStyle,
  inFlexOrGrid: boolean
): number => {
  const z = zApplies(style, inFlexOrGrid) ? zIndexOf(style) : null;
  if (z !== null && z < 0) {
    return z;
  }
  if (style.position === "static" && z === null) {
    return 0;
  }
  return 0.5 + Math.max(0, z ?? 0);
};

const CONTEXT_HINTS = /\b(?:opacity|transform|filter|isolation)\b/u;

/**
 * Whether the element starts a stacking context of its own, which keeps the `z-index` of
 * everything inside it from reaching its siblings.
 */
export const isStackingContext = (
  style: StackStyle,
  inFlexOrGrid: boolean
): boolean =>
  style.position === "fixed" ||
  style.position === "sticky" ||
  (zApplies(style, inFlexOrGrid) && zIndexOf(style) !== null) ||
  Number.parseFloat(style.opacity) < 1 ||
  (style.transform !== "" && style.transform !== "none") ||
  (style.filter !== "" && style.filter !== "none") ||
  style.isolation === "isolate" ||
  (style.mixBlendMode !== "" && style.mixBlendMode !== "normal") ||
  CONTEXT_HINTS.test(style.willChange) ||
  /\b(?:paint|layout|strict|content)\b/u.test(style.contain);

/**
 * Where the layer paints among its siblings: its own place, raised to the highest of its
 * descendants' when it starts no stacking context, since their `z-index` then reaches past it.
 */
export const paintOrderOf = (
  own: number,
  context: boolean,
  children: readonly SnapNode[]
): number =>
  context ? own : Math.max(own, ...children.map((child) => child.paintOrder));

/**
 * `children` in the order they paint, bottom first. Layers in auto layout flow keep their order,
 * which places them; positioned layers move between them to where they paint. A frame without
 * auto layout places every layer by its coordinates, so all of them move.
 */
export const paintOrdered = (
  children: readonly SnapNode[],
  hasLayout: boolean
): SnapNode[] => {
  const indexed = children.map((node, index) => ({ node, index }));
  const below = (
    a: (typeof indexed)[number],
    b: (typeof indexed)[number]
  ): boolean =>
    a.node.paintOrder < b.node.paintOrder ||
    (a.node.paintOrder === b.node.paintOrder && a.index < b.index);
  if (!hasLayout) {
    return indexed
      .toSorted((a, b) => (below(a, b) ? -1 : 1))
      .map(({ node }) => node);
  }
  const flow = indexed.filter(({ node }) => !node.positioned);
  // slots[i + 1] holds the positioned layers painted right after flow[i]; slots[0] before all.
  const slots = Array.from(
    { length: flow.length + 1 },
    (): (typeof indexed)[number][] => []
  );
  for (const item of indexed) {
    if (item.node.positioned) {
      const after = flow.findLastIndex((other) => below(other, item));
      slots[after + 1]?.push(item);
    }
  }
  const sorted = slots.map((slot) =>
    slot.toSorted((a, b) => (below(a, b) ? -1 : 1))
  );
  return [
    ...(sorted[0] ?? []),
    ...flow.flatMap((item, i) => [item, ...(sorted[i + 1] ?? [])]),
  ].map(({ node }) => node);
};

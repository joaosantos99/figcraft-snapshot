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

interface Indexed {
  readonly node: SnapNode;
  readonly index: number;
}

const zIndexOf = (style: StackStyle) => {
  const z = Number.parseInt(style.zIndex, 10);

  return Number.isFinite(z) ? z : null;
};

const zApplies = (style: StackStyle, inFlexOrGrid: boolean) =>
  style.position !== "static" || inFlexOrGrid;

/**
 * Where an element paints in the stacking context it belongs to, as CSS orders it: negative
 * `z-index` first, then boxes in flow, then positioned boxes (`z-index` auto or 0) in page order,
 * then positive `z-index` upwards.
 *
 * @param style - The element's computed style.
 * @param inFlexOrGrid - Whether it is a flex or grid item, where `z-index` applies unpositioned too.
 * @returns Its paint order: the `z-index` when negative, 0 in flow, else 0.5 plus the `z-index`.
 */
export const ownPaintOrder = (style: StackStyle, inFlexOrGrid: boolean) => {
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
 *
 * @param style - The element's computed style.
 * @param inFlexOrGrid - Whether it is a flex or grid item, where `z-index` applies unpositioned too.
 * @returns Whether it starts a stacking context.
 */
export const isStackingContext = (style: StackStyle, inFlexOrGrid: boolean) =>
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
 *
 * @param own - Its own paint order.
 * @param context - Whether it starts a stacking context.
 * @param children - Its child layers, their paint order set.
 * @returns Its paint order among its siblings.
 */
export const paintOrderOf = (
  own: number,
  context: boolean,
  children: readonly SnapNode[]
) =>
  context ? own : Math.max(own, ...children.map((child) => child.paintOrder));

/**
 * `children` in the order they paint, bottom first. Layers in auto layout flow keep their order,
 * which places them; positioned layers move between them to where they paint, each right after
 * the last flow layer painted below it. A frame without auto layout places every layer by its
 * coordinates, so all of them move.
 *
 * @param children - The layers of one frame, in page order.
 * @param hasLayout - Whether the frame has auto layout.
 * @returns The layers, bottom first.
 */
export const paintOrdered = (
  children: readonly SnapNode[],
  hasLayout: boolean
) => {
  const indexed = children.map(
    (node, index) => ({ node, index }) satisfies Indexed
  );

  const below = (a: Indexed, b: Indexed) =>
    a.node.paintOrder < b.node.paintOrder ||
    (a.node.paintOrder === b.node.paintOrder && a.index < b.index);

  if (!hasLayout) {
    return indexed
      .toSorted((a, b) => (below(a, b) ? -1 : 1))
      .map(({ node }) => node);
  }

  const flow = indexed.filter(({ node }) => !node.positioned);

  const slots: Indexed[][] = Array.from({ length: flow.length + 1 }, () => []);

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

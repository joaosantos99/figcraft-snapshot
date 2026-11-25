import type { SnapNode } from "@/src/capture/model";

/** The parts of a computed style that say whether an element holds `position: fixed` boxes. */
export type FixedHolderStyle = Pick<
  CSSStyleDeclaration,
  | "transform"
  | "translate"
  | "rotate"
  | "scale"
  | "perspective"
  | "filter"
  | "backdropFilter"
  | "contain"
  | "containerType"
  | "contentVisibility"
  | "willChange"
>;

const isSet = (value: string, none: string) => value !== "" && value !== none;

const HOLDING_HINTS =
  /\b(?:transform|translate|rotate|scale|perspective|filter|backdrop-filter|contain)\b/u;

/**
 * Whether the element is the containing block of the `position: fixed` boxes inside it, which
 * then sit and clip in it instead of in the viewport: a transform or perspective, a filter, layout
 * or paint containment (a size container, `content-visibility` but `visible`), or `will-change`
 * naming one of those.
 *
 * @param style - The element's computed style.
 * @returns Whether it holds the fixed boxes inside it.
 */
export const holdsFixed = (style: FixedHolderStyle) =>
  isSet(style.transform, "none") ||
  isSet(style.translate, "none") ||
  isSet(style.rotate, "none") ||
  isSet(style.scale, "none") ||
  isSet(style.perspective, "none") ||
  isSet(style.filter, "none") ||
  isSet(style.backdropFilter, "none") ||
  /\b(?:layout|paint|strict|content)\b/u.test(style.contain) ||
  isSet(style.containerType, "normal") ||
  isSet(style.contentVisibility, "visible") ||
  HOLDING_HINTS.test(style.willChange);

/** Where a layer's coordinates start: the top-left of an element's box in its page. */
export interface Origin {
  readonly left: number;
  readonly top: number;
}

/**
 * A `position: fixed` layer moved out of the layers it sits in to the layer holding it (the
 * capture's root, a page's root or an ancestor that `holdsFixed`), the way the browser lets it out
 * of their clips and paints it by its own `z-index`: placed from that layer's corner instead of its
 * parent's, and faded by the ancestors it leaves.
 *
 * @param layer - The fixed layer, placed in its parent; changed in place.
 * @param parent - Where its parent's box starts.
 * @param holder - Where the holding layer's box starts.
 * @param opacities - The opacities of the ancestors between the two.
 * @returns The layer, placed in the holding one.
 */
export const liftedLayer = (
  layer: SnapNode,
  parent: Origin,
  holder: Origin,
  opacities: readonly number[]
) => {
  layer.x += parent.left - holder.left;
  layer.y += parent.top - holder.top;
  layer.opacity = opacities.reduce(
    (product, opacity) => product * opacity,
    layer.opacity
  );

  return layer;
};

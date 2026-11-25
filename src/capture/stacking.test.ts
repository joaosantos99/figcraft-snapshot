import { describe, expect, it } from "@effect/vitest";

import { snapNode } from "@/src/capture/model";
import type { SnapNode } from "@/src/capture/model";
import {
  isStackingContext,
  ownPaintOrder,
  paintOrderOf,
  paintOrdered,
} from "@/src/capture/stacking";
import type { StackStyle } from "@/src/capture/stacking";

/** A computed style that starts no stacking context, with `fields` changed. */
const stackStyle = (fields: Partial<StackStyle> = {}): StackStyle => ({
  position: "static",
  zIndex: "auto",
  opacity: "1",
  transform: "none",
  filter: "none",
  isolation: "auto",
  mixBlendMode: "normal",
  willChange: "auto",
  contain: "none",
  ...fields,
});

const layer = (
  name: string,
  paintOrder: number,
  positioned = false
): SnapNode => snapNode({ name, paintOrder, positioned });

const names = (nodes: readonly SnapNode[]): string[] =>
  nodes.map((node) => node.name);

describe(ownPaintOrder, () => {
  it("orders negative z-index, flow, positioned and positive z-index boxes", () => {
    // GIVEN styles from each layer CSS paints
    const styles = [
      stackStyle({ position: "relative", zIndex: "-1" }),
      stackStyle(),
      stackStyle({ position: "absolute" }),
      stackStyle({ position: "absolute", zIndex: "2" }),
    ];

    // WHEN ordering them
    const orders = styles.map((style) => ownPaintOrder(style, false));

    // THEN each paints above the one before
    expect(orders).toStrictEqual([-1, 0, 0.5, 2.5]);
  });

  it("reads z-index on flex items but not on static blocks", () => {
    // GIVEN a static box with a z-index
    const style = stackStyle({ zIndex: "3" });

    // WHEN ordering it in a flex parent and in a block
    const orders = [ownPaintOrder(style, true), ownPaintOrder(style, false)];

    // THEN only the flex item takes it
    expect(orders).toStrictEqual([3.5, 0]);
  });
});

describe(isStackingContext, () => {
  it("starts one for a positioned box with a z-index, not for one without", () => {
    // GIVEN two relative boxes, one with a z-index
    const styles = [
      stackStyle({ position: "relative", zIndex: "2" }),
      stackStyle({ position: "relative" }),
    ];

    // WHEN asking whether each starts a stacking context
    const contexts = styles.map((style) => isStackingContext(style, false));

    // THEN only the one with a z-index does
    expect(contexts).toStrictEqual([true, false]);
  });

  it("starts one for transforms and transparency", () => {
    // GIVEN a transformed box and a half transparent one
    const styles = [
      stackStyle({ transform: "matrix(1, 0, 0, 1, 10, 0)" }),
      stackStyle({ opacity: "0.5" }),
    ];

    // WHEN asking whether each starts a stacking context
    const contexts = styles.map((style) => isStackingContext(style, false));

    // THEN both do
    expect(contexts).toStrictEqual([true, true]);
  });
});

describe(paintOrderOf, () => {
  it("lifts a layer to its descendants' z-index when it starts no stacking context", () => {
    // GIVEN a relative wrapper holding copy with z-index 2
    const children = [layer("copy", 2.5)];

    // WHEN ordering the wrapper, without and with a stacking context of its own
    const orders = [
      paintOrderOf(0.5, false, children),
      paintOrderOf(0.5, true, children),
    ];

    // THEN the copy's z-index reaches past it only without one
    expect(orders).toStrictEqual([2.5, 0.5]);
  });
});

describe(paintOrdered, () => {
  it("moves a positioned image under the copy that paints above it", () => {
    // GIVEN copy in flow lifted by its z-index, then an absolute image after it in the page
    const children = [layer("copy", 2.5), layer("image", 0.5, true)];

    // WHEN ordering them in an auto layout frame
    const ordered = paintOrdered(children, true);

    // THEN the image paints first, under the copy
    expect(names(ordered)).toStrictEqual(["image", "copy"]);
  });

  it("keeps layers in flow in page order", () => {
    // GIVEN two layers in flow, the first lifted above the second
    const children = [layer("first", 3.5), layer("second", 0)];

    // WHEN ordering them in an auto layout frame
    const ordered = paintOrdered(children, true);

    // THEN their order, which places them, stays
    expect(names(ordered)).toStrictEqual(["first", "second"]);
  });

  it("orders every layer of a frame without auto layout", () => {
    // GIVEN layers placed by coordinates, the first with the highest z-index
    const children = [layer("top", 5.5), layer("a", 0), layer("b", 0)];

    // WHEN ordering them in a frame without auto layout
    const ordered = paintOrdered(children, false);

    // THEN the top one paints last and the rest keep page order
    expect(names(ordered)).toStrictEqual(["a", "b", "top"]);
  });
});

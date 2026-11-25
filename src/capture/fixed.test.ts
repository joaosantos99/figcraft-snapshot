import { describe, expect, it } from "@effect/vitest";

import { holdsFixed, liftedLayer } from "@/src/capture/fixed";
import type { FixedHolderStyle } from "@/src/capture/fixed";
import { snapNode } from "@/src/capture/model";

// A computed style that holds no fixed boxes, with `fields` changed.
const holderStyle = (fields: Partial<FixedHolderStyle> = {}) => ({
  transform: "none",
  translate: "none",
  rotate: "none",
  scale: "none",
  perspective: "none",
  filter: "none",
  backdropFilter: "none",
  contain: "none",
  containerType: "normal",
  contentVisibility: "visible",
  willChange: "auto",
  ...fields,
});

describe(holdsFixed, () => {
  it("leaves fixed boxes to the viewport by default", () => {
    // GIVEN an element with nothing set
    const style = holderStyle();

    // WHEN asking whether it holds fixed boxes
    const holds = holdsFixed(style);

    // THEN it doesn't
    expect(holds).toBeFalsy();
  });

  it("holds them when transformed or filtered", () => {
    // GIVEN elements translated, scaled, filtered and blurring their backdrop
    const styles = [
      holderStyle({ transform: "matrix(1, 0, 0, 1, 0, 10)" }),
      holderStyle({ translate: "0px 10px" }),
      holderStyle({ scale: "1.1" }),
      holderStyle({ filter: "blur(2px)" }),
      holderStyle({ backdropFilter: "blur(8px)" }),
    ];

    // WHEN asking whether each holds fixed boxes
    const holds = styles.map(holdsFixed);

    // THEN all do
    expect(holds).toStrictEqual([true, true, true, true, true]);
  });

  it("holds them under layout or paint containment", () => {
    // GIVEN a contained element, a size container and one skipping its off-screen content
    const styles = [
      holderStyle({ contain: "paint" }),
      holderStyle({ containerType: "inline-size" }),
      holderStyle({ contentVisibility: "auto" }),
    ];

    // WHEN asking whether each holds fixed boxes
    const holds = styles.map(holdsFixed);

    // THEN all do
    expect(holds).toStrictEqual([true, true, true]);
  });

  it("holds them when `will-change` names a transform, but not scrolling", () => {
    // GIVEN an element about to transform and one about to scroll
    const styles = [
      holderStyle({ willChange: "opacity, transform" }),
      holderStyle({ willChange: "scroll-position" }),
    ];

    // WHEN asking whether each holds fixed boxes
    const holds = styles.map(holdsFixed);

    // THEN only the first does
    expect(holds).toStrictEqual([true, false]);
  });
});

describe(liftedLayer, () => {
  it("places the layer from the holding layer's corner", () => {
    // GIVEN a panel 10px into a sidebar at (0, 56), held by the page at (0, 0)
    const layer = snapNode({ x: 10, y: 0 });

    // WHEN lifting it to the page
    const lifted = liftedLayer(
      layer,
      { left: 0, top: 56 },
      { left: 0, top: 0 },
      []
    );

    // THEN it sits where it showed, from the page's corner
    expect({ x: lifted.x, y: lifted.y }).toStrictEqual({ x: 10, y: 56 });
  });

  it("keeps the fading of the ancestors it leaves", () => {
    // GIVEN a half-opaque layer inside two ancestors at 0.5 and 0.8
    const layer = snapNode({ opacity: 0.5 });

    // WHEN lifting it past them
    const lifted = liftedLayer(
      layer,
      { left: 0, top: 0 },
      { left: 0, top: 0 },
      [0.5, 0.8]
    );

    // THEN it fades as it showed
    expect(lifted.opacity).toBeCloseTo(0.2);
  });
});

import { describe, expect, it } from "@effect/vitest";

import { pseudoBox } from "@/src/capture/pseudo";
import type { PseudoBoxStyle, PseudoHost } from "@/src/capture/pseudo";

/** An 8px absolutely positioned dot at the host's top left corner, with `fields` changed. */
const dot = (fields: Partial<PseudoBoxStyle> = {}): PseudoBoxStyle => ({
  content: '""',
  display: "block",
  position: "absolute",
  left: "0px",
  top: "0px",
  right: "auto",
  bottom: "auto",
  width: "8px",
  height: "8px",
  boxSizing: "content-box",
  paddingTop: "0px",
  paddingRight: "0px",
  paddingBottom: "0px",
  paddingLeft: "0px",
  borderTopWidth: "0px",
  borderRightWidth: "0px",
  borderBottomWidth: "0px",
  borderLeftWidth: "0px",
  transform: "none",
  ...fields,
});

const HOST: PseudoHost = {
  w: 24,
  h: 24,
  borderTop: 0,
  borderRight: 0,
  borderBottom: 0,
  borderLeft: 0,
};

describe(pseudoBox, () => {
  it("places a dot by its insets and size", () => {
    // GIVEN a dot 8px from the top and left of a 24px host
    const style = dot({ left: "8px", top: "8px" });

    // WHEN placing it
    const box = pseudoBox(style, HOST);

    // THEN it sits in the middle of the host
    expect(box).toStrictEqual({ x: 8, y: 8, w: 8, h: 8 });
  });

  it("places from the right and bottom when left and top are auto", () => {
    // GIVEN a dot pinned 2px from the bottom right corner
    const style = dot({
      left: "auto",
      top: "auto",
      right: "2px",
      bottom: "2px",
    });

    // WHEN placing it
    const box = pseudoBox(style, HOST);

    // THEN it ends 2px inside that corner
    expect(box).toStrictEqual({ x: 14, y: 14, w: 8, h: 8 });
  });

  it("moves the box by a translating transform", () => {
    // GIVEN a dot centred with left: 50% and translate(-50%)
    const style = dot({
      left: "12px",
      transform: "matrix(1, 0, 0, 1, -4, 0)",
    });

    // WHEN placing it
    const box = pseudoBox(style, HOST);

    // THEN it is centred across the host
    expect(box?.x).toBe(8);
  });

  it("leaves out boxes that aren't positioned or show no content", () => {
    // GIVEN a pseudo-element in flow, and one without content
    const styles = [dot({ position: "static" }), dot({ content: "none" })];

    // WHEN placing them
    const boxes = styles.map((style) => pseudoBox(style, HOST));

    // THEN neither has a box
    expect(boxes).toStrictEqual([null, null]);
  });
});

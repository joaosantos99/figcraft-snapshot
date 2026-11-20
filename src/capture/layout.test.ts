import { describe, expect, it } from "@effect/vitest";

import {
  fitFlexSpacing,
  gridSpan,
  layoutOf,
  markFlow,
} from "@/src/capture/layout";
import type { LayoutStyle } from "@/src/capture/layout";
import { snapNode } from "@/src/capture/model";
import type { FlexLayout } from "@/src/capture/model";

const style = (fields: Partial<LayoutStyle>): LayoutStyle => ({
  display: "block",
  paddingTop: "1px",
  paddingRight: "2px",
  paddingBottom: "3px",
  paddingLeft: "4px",
  borderTopWidth: "0px",
  borderRightWidth: "0px",
  borderBottomWidth: "0px",
  borderLeftWidth: "0px",
  columnGap: "8px",
  rowGap: "6px",
  gridTemplateColumns: "none",
  gridTemplateRows: "none",
  flexDirection: "row",
  justifyContent: "normal",
  alignItems: "normal",
  flexWrap: "nowrap",
  ...fields,
});

describe(layoutOf, () => {
  it("maps a flex row to horizontal auto layout", () => {
    // GIVEN a centred, spaced-between flex row
    const css = style({
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
    });

    // WHEN reading its layout
    const layout = layoutOf(css);

    // THEN it is horizontal, with the column gap along the row
    expect(layout).toStrictEqual({
      mode: "HORIZONTAL",
      gap: 8,
      crossGap: 6,
      padding: [1, 2, 3, 4],
      mainAlign: "SPACE_BETWEEN",
      crossAlign: "CENTER",
      stretchChildren: false,
      wrap: false,
      hug: false,
    });
  });

  it("swaps the gaps for a column and hugs inline-flex", () => {
    // GIVEN an inline-flex column
    const css = style({ display: "inline-flex", flexDirection: "column" });

    // WHEN reading its layout
    const layout = layoutOf(css);

    // THEN the row gap runs along it and the frame sizes to its content
    expect(layout).toMatchObject({
      mode: "VERTICAL",
      gap: 6,
      crossGap: 8,
      hug: true,
    });
  });

  it("reads a grid's resolved track sizes", () => {
    // GIVEN a grid as the browser computes it
    const css = style({
      display: "grid",
      gridTemplateColumns: "100px 50.5px",
      gridTemplateRows: "40px",
    });

    // WHEN reading its layout
    const layout = layoutOf(css);

    // THEN its tracks are pixel sizes
    expect(layout).toMatchObject({
      mode: "GRID",
      cols: [100, 50.5],
      rows: [40],
    });
  });

  it("has no layout for block elements", () => {
    // GIVEN a block
    const css = style({});

    // WHEN reading its layout
    const layout = layoutOf(css);

    // THEN there is none
    expect(layout).toBeNull();
  });
});

describe(gridSpan, () => {
  it("finds the first track a box overlaps and how many it covers", () => {
    // GIVEN three 100px tracks with 10px gaps, and a box over the second and third
    const sizes = [100, 100, 100];

    // WHEN locating the box
    const span = gridSpan(sizes, 10, 0, 110, 320);

    // THEN it starts at track 1 and spans two
    expect(span).toStrictEqual({ index: 1, span: 2 });
  });
});

describe(markFlow, () => {
  it("leaves positioned children out of the flow and anchors grid children", () => {
    // GIVEN a grid with a child in its second column and an absolute badge
    const root = snapNode({
      layout: {
        mode: "GRID",
        gap: 10,
        crossGap: 0,
        padding: [0, 0, 0, 0],
        cols: [100, 100],
        rows: [50],
      },
      children: [
        snapNode({ name: "cell", x: 110, w: 100, h: 50 }),
        snapNode({ name: "badge", positioned: true }),
      ],
    });

    // WHEN marking the flow
    markFlow(root, null);

    // THEN the cell flows in column 1 and the badge doesn't flow
    const [cell, badge] = root.children;
    expect([cell?.flow, cell?.gridAnchor?.col, badge?.flow]).toStrictEqual([
      true,
      { index: 1, span: 1 },
      false,
    ]);
  });
});

describe("layoutOf borders", () => {
  it("counts the border in the padding, since FigCraft pads from the frame's edge", () => {
    // GIVEN a flex box with 1px borders and 8px padding
    const css = style({
      display: "flex",
      paddingTop: "8px",
      paddingRight: "8px",
      paddingBottom: "8px",
      paddingLeft: "8px",
      borderTopWidth: "1px",
      borderRightWidth: "1px",
      borderBottomWidth: "1px",
      borderLeftWidth: "1px",
    });

    // WHEN reading its layout
    const layout = layoutOf(css);

    // THEN each side's padding includes its border
    expect(layout?.padding).toStrictEqual([9, 9, 9, 9]);
  });
});

const column: FlexLayout = {
  mode: "VERTICAL",
  gap: 0,
  crossGap: 0,
  padding: [80, 40, 80, 40],
  mainAlign: "MIN",
  crossAlign: "CENTER",
  stretchChildren: false,
  wrap: false,
  hug: false,
};

describe(fitFlexSpacing, () => {
  it("measures the gap and padding that margins made", () => {
    // GIVEN a column whose children sit 24px apart from margins, not from a CSS gap
    const children = [
      snapNode({ y: 100, h: 50 }),
      snapNode({ y: 174, h: 50 }),
      snapNode({ y: 248, h: 50 }),
    ];

    // WHEN fitting the layout to them
    const layout = fitFlexSpacing(column, { w: 400, h: 400 }, children);

    // THEN the gap is 24 and the padding runs to the first and last child
    expect([layout?.gap, layout?.padding]).toStrictEqual([
      24,
      [100, 40, 102, 40],
    ]);
  });

  it("gives up on auto layout when the children aren't evenly spaced", () => {
    // GIVEN children 24px and then 32px apart
    const children = [
      snapNode({ y: 0, h: 50 }),
      snapNode({ y: 74, h: 50 }),
      snapNode({ y: 156, h: 50 }),
    ];

    // WHEN fitting the layout to them
    const layout = fitFlexSpacing(column, { w: 400, h: 400 }, children);

    // THEN there is no single gap, so no auto layout
    expect(layout).toBeNull();
  });

  it("leaves absolutely positioned children out of the spacing", () => {
    // GIVEN a row of two buttons 12px apart and a badge placed absolutely between them
    const row: FlexLayout = {
      ...column,
      mode: "HORIZONTAL",
      padding: [0, 0, 0, 0],
    };
    const children = [
      snapNode({ x: 0, w: 100 }),
      snapNode({ x: 90, w: 10, positioned: true }),
      snapNode({ x: 112, w: 100 }),
    ];

    // WHEN fitting the layout to them
    const layout = fitFlexSpacing(row, { w: 212, h: 40 }, children);

    // THEN the gap is the buttons' spacing
    expect(layout?.gap).toBe(12);
  });
});

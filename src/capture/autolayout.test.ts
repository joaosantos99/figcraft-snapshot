import { describe, expect, it } from "@effect/vitest";

import { autoLayoutOf, flowDirection } from "@/src/capture/autolayout";
import { snapNode } from "@/src/capture/model";
import type { FlexLayout, Padding, TextStyle } from "@/src/capture/model";

const NO_PADDING: Padding = [0, 0, 0, 0];

const SINGLE_LINE: TextStyle = {
  chars: "All launcher downloads (other architectures)",
  paragraphs: 1,
  autoResize: "WIDTH_AND_HEIGHT",
  maxLines: 0,
  family: "Inter",
  style: "Regular",
  size: 14,
  lineHeight: { value: 20, units: "PIXELS" },
  letterSpacing: { value: 0, units: "PIXELS" },
  case: "ORIGINAL",
  decoration: "UNDERLINE",
  alignH: "CENTER",
  color: { r: 0, g: 0, b: 0, a: 1 },
  characterStyleIds: [],
  characterStyles: [],
};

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

describe(flowDirection, () => {
  it("reads stacked blocks as vertical and a line of inline blocks as horizontal", () => {
    // GIVEN two stacked blocks, and two boxes side by side
    const stacked = [snapNode({ y: 0, h: 20 }), snapNode({ y: 30, h: 20 })];

    const inline = [
      snapNode({ x: 0, w: 50, h: 20 }),
      snapNode({ x: 60, w: 50, h: 20 }),
    ];

    // WHEN reading their direction
    const directions = [flowDirection(stacked), flowDirection(inline)];

    // THEN the first is vertical and the second horizontal
    expect(directions).toStrictEqual(["VERTICAL", "HORIZONTAL"]);
  });

  it("has no direction for boxes on several rows", () => {
    // GIVEN three boxes wrapped onto two rows
    const children = [
      snapNode({ x: 0, y: 0, w: 50, h: 20 }),
      snapNode({ x: 60, y: 0, w: 50, h: 20 }),
      snapNode({ x: 0, y: 30, w: 50, h: 20 }),
    ];

    // WHEN reading their direction
    const direction = flowDirection(children);

    // THEN auto layout can't place them
    expect(direction).toBeNull();
  });
});

describe(autoLayoutOf, () => {
  it("makes a block container vertical auto layout, stretching the children that fill it", () => {
    // GIVEN a 400px block with 20px padding holding two full-width paragraphs 16px apart
    const node = snapNode({
      w: 400,
      h: 132,
      children: [
        snapNode({ x: 20, y: 20, w: 360, h: 40 }),
        snapNode({ x: 20, y: 76, w: 360, h: 36 }),
      ],
    });

    // WHEN fitting its auto layout
    const layout = autoLayoutOf(node, null, [20, 20, 20, 20]);

    // THEN it is vertical with a 16px gap and both children stretch
    expect([
      layout?.mode,
      layout?.gap,
      node.children.map(({ stretch }) => stretch),
    ]).toStrictEqual(["VERTICAL", 16, [true, true]]);
  });

  it("measures the padding and gap that margins made", () => {
    // GIVEN a flex column whose children sit 24px apart from margins, not from a CSS gap
    const node = snapNode({
      w: 400,
      h: 400,
      children: [
        snapNode({ x: 150, y: 100, w: 100, h: 50 }),
        snapNode({ x: 150, y: 174, w: 100, h: 50 }),
        snapNode({ x: 150, y: 248, w: 100, h: 50 }),
      ],
    });

    // WHEN fitting its auto layout
    const layout = autoLayoutOf(node, column, column.padding);

    // THEN the gap is 24 and the padding runs to the first and last child
    expect([layout?.gap, layout?.padding]).toStrictEqual([
      24,
      [100, 40, 102, 40],
    ]);
  });

  it("keeps uneven spacing with spacers instead of dropping auto layout", () => {
    // GIVEN children 24px and then 32px apart
    const node = snapNode({
      w: 100,
      h: 206,
      children: [
        snapNode({ name: "a", w: 100, h: 50 }),
        snapNode({ name: "b", y: 74, w: 100, h: 50 }),
        snapNode({ name: "c", y: 156, w: 100, h: 50 }),
      ],
    });

    // WHEN fitting its auto layout
    const layout = autoLayoutOf(node, null, NO_PADDING);

    // THEN the gap is 0 and a spacer the size of each space sits between the children
    expect([
      layout?.gap,
      node.children.map(({ name, h }) => `${name} ${h}`),
    ]).toStrictEqual([0, ["a 50", "Spacer 24", "b 50", "Spacer 32", "c 50"]]);
  });

  it("aligns to where most children sit, so centred text stays centred", () => {
    // GIVEN a 400px block with a centred heading and a centred button
    const node = snapNode({
      w: 400,
      h: 100,
      children: [
        snapNode({ x: 100, w: 200, h: 40 }),
        snapNode({ x: 150, y: 50, w: 100, h: 50 }),
      ],
    });

    // WHEN fitting its auto layout
    const layout = autoLayoutOf(node, null, NO_PADDING);

    // THEN the layout centres its children
    expect(layout).toMatchObject({ crossAlign: "CENTER" });
  });

  it("holds a child that sits off the common alignment where the page put it", () => {
    // GIVEN two left-aligned children and one indented by 30px
    const node = snapNode({
      w: 400,
      h: 60,
      children: [
        snapNode({ name: "a", w: 100, h: 20 }),
        snapNode({ name: "b", y: 20, w: 100, h: 20 }),
        snapNode({ name: "indented", x: 30, y: 40, w: 100, h: 20 }),
      ],
    });

    // WHEN fitting its auto layout
    autoLayoutOf(node, null, NO_PADDING);

    // THEN the indented child sits 30px into a full-width holder that stretches
    const holder = node.children.at(2);
    expect([holder?.w, holder?.stretch, holder?.children[0]?.x]).toStrictEqual([
      400,
      true,
      30,
    ]);
  });

  it("keeps the padding around a lone held child", () => {
    // GIVEN a 52px bar holding one 20px line off its centre, 16px from the top and bottom
    const node = snapNode({
      w: 1200,
      h: 52,
      children: [snapNode({ name: "line", x: 267.5, y: 16, w: 655.5, h: 20 })],
    });

    // WHEN fitting its auto layout
    const layout = autoLayoutOf(node, null, NO_PADDING);

    // THEN the padding is 16px top and bottom, as the page put the line
    expect(layout?.padding).toStrictEqual([16, 0, 16, 0]);
  });

  it("gives up when a child reaches past the frame's start", () => {
    // GIVEN a 20px box whose 36px line starts 20px above it
    const node = snapNode({
      w: 296,
      h: 20,
      children: [snapNode({ name: "line", y: -20, w: 296, h: 36 })],
    });

    // WHEN fitting its auto layout
    const layout = autoLayoutOf(node, null, NO_PADDING);

    // THEN there is none, and the line keeps its place
    expect(layout).toBeNull();
  });

  it("spaces the child after a held one from where the held one ends on the page", () => {
    // GIVEN a left-aligned child, an indented one, and one 4px below it
    const node = snapNode({
      w: 400,
      h: 120,
      children: [
        snapNode({ name: "a", w: 100, h: 20 }),
        snapNode({ name: "b", y: 20, w: 100, h: 20 }),
        snapNode({ name: "indented", x: 30, y: 60, w: 100, h: 20 }),
        snapNode({ name: "after", y: 84, w: 100, h: 20 }),
      ],
    });

    // WHEN fitting its auto layout
    autoLayoutOf(node, null, NO_PADDING);

    // THEN the spacer before the last child holds those 4px
    const spacers = node.children
      .filter((child) => child.name === "Spacer")
      .map((child) => child.h);

    expect(spacers.at(-1)).toBe(4);
  });

  it("gives up when children overlap along the layout", () => {
    // GIVEN a flex row whose second child is pulled over the first by a negative margin
    const node = snapNode({
      w: 200,
      h: 20,
      children: [
        snapNode({ w: 100, h: 20 }),
        snapNode({ x: 80, w: 100, h: 20 }),
      ],
    });

    // WHEN fitting its auto layout
    const layout = autoLayoutOf(
      node,
      { ...column, mode: "HORIZONTAL" },
      NO_PADDING
    );

    // THEN there is none: the frame keeps the children where they are
    expect(layout).toBeNull();
  });
});

describe("autoLayoutOf text", () => {
  it("doesn't stretch single-line text that happens to fill the width", () => {
    // GIVEN a centred column whose widest child is a single line of text
    const line = snapNode({
      kind: "TEXT",
      w: 293,
      h: 20,
      text: SINGLE_LINE,
    });

    const node = snapNode({
      w: 293,
      h: 50,
      children: [snapNode({ x: 96, w: 100, h: 20 }), { ...line, y: 30 }],
    });

    // WHEN fitting its auto layout
    autoLayoutOf(node, null, NO_PADDING);

    // THEN the text keeps its own width, so a wider font doesn't wrap it
    expect(node.children.map(({ stretch }) => stretch)).toStrictEqual([
      false,
      false,
    ]);
  });

  it("treats spacing within a pixel as one gap", () => {
    // GIVEN children 24px and then 23.5px apart, from rounding
    const node = snapNode({
      w: 100,
      h: 147.5,
      children: [
        snapNode({ w: 100, h: 50 }),
        snapNode({ y: 74, w: 100, h: 20 }),
        snapNode({ y: 117.5, w: 100, h: 30 }),
      ],
    });

    // WHEN fitting its auto layout
    const layout = autoLayoutOf(node, null, NO_PADDING);

    // THEN there is one gap and no spacers
    expect([layout?.gap, node.children.length]).toStrictEqual([23.75, 3]);
  });
});

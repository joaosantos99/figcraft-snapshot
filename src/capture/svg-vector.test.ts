// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import type { SnapNode } from "@/src/capture/model";
import {
  svgMarkupNodes,
  svgSourceLooksLikeSvg,
  trySvgVectorNodes,
} from "@/src/capture/svg-vector";

const BOX = new DOMRect(0, 0, 20, 20);

const svg = (markup: string) => {
  const host = document.createElement("div");
  host.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" ${markup}</svg>`;
  document.body.append(host);
  const found = host.querySelector("svg");

  if (found === null) {
    throw new Error("the markup held no svg");
  }

  return found;
};

// The item at `index`, failing the test when there is none.
const item = <T>(list: readonly T[] | null | undefined, index: number) => {
  const value = list?.at(index);

  if (value === undefined) {
    throw new Error(`nothing at ${index}`);
  }

  return value;
};

// The vector layers under `nodes`, however deep.
const vectors = (nodes: readonly SnapNode[] | null) => {
  const out: SnapNode[] = [];

  for (const node of nodes ?? []) {
    if (node.kind === "VECTOR") {
      out.push(node);
    }

    out.push(...vectors(node.children));
  }

  return out;
};

// The one vector layer the svg holds, failing the test otherwise.
const oneVector = (nodes: readonly SnapNode[] | null) => {
  const found = vectors(nodes);

  if (found.length !== 1) {
    throw new Error(`expected one vector layer, found ${found.length}`);
  }

  return item(found, 0);
};

// The paint transform of the layer's first fill, rounded, failing the test unless it is a `type` gradient.
const gradientTransform = (
  node: SnapNode,
  type: "GRADIENT_LINEAR" | "GRADIENT_RADIAL"
) => {
  const [fill] = node.fills;

  if (fill?.type !== type) {
    throw new Error(`expected a ${type} fill`);
  }

  return fill.transform.map((value) => Math.round(value * 1e6) / 1e6 + 0);
};

describe(trySvgVectorNodes, () => {
  it("turns a filled path into a vector layer with its colour and a filled region", () => {
    // GIVEN a path filled red
    const el = svg(
      `viewBox="0 0 10 10" fill="rgb(255, 0, 0)"><path d="M1 1L9 1L5 9Z"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN one vector layer holds the shape: a solid red fill over a region of one loop
    const vector = oneVector(nodes);
    expect(vector.kind).toBe("VECTOR");
    expect(vector.fills[0]).toMatchObject({ type: "SOLID", opacity: 1 });
    expect(vector.network?.regions).toStrictEqual([
      { nonZero: true, loops: [[0, 1, 2]] },
    ]);
    expect(vector.network?.vertices).toHaveLength(3);
    expect(vector.network?.segments).toHaveLength(3);
  });

  it("maps viewBox coordinates onto the box", () => {
    // GIVEN a viewBox of 10 across a box of 20
    const el = svg(
      `viewBox="0 0 10 10" fill="rgb(0, 0, 0)"><path d="M5 5L6 5L6 6Z"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the shape's coordinates double
    const vector = oneVector(nodes);
    expect(vector.w).toBeCloseTo(2);
    expect(vector.h).toBeCloseTo(2);
  });

  it("shifts the content by the viewBox's origin", () => {
    // GIVEN a viewBox starting at 5,5 across a box of 20, and a path at its corner
    const el = svg(
      `viewBox="5 5 10 10" fill="rgb(0, 0, 0)"><path d="M5 5L15 5L15 15Z"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the path starts at the box's corner and fills it
    const vector = oneVector(nodes);
    expect(vector.x).toBeCloseTo(0);
    expect(vector.y).toBeCloseTo(0);
    expect(vector.w).toBeCloseTo(20);
  });

  it("shifts the content by a negative viewBox origin with preserveAspectRatio none", () => {
    // GIVEN an icon-style viewBox above the origin, stretched without keeping its ratio
    const el = svg(
      `viewBox="0 -10 10 10" preserveAspectRatio="none" fill="rgb(0, 0, 0)"><path d="M0 -10L10 -10L10 0Z"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the path lands inside the box, not above it
    const vector = oneVector(nodes);
    expect(vector.x).toBeCloseTo(0);
    expect(vector.y).toBeCloseTo(0);
    expect(vector.h).toBeCloseTo(20);
  });

  it("carries a group's transform and opacity into the shapes under it", () => {
    // GIVEN a group translated and half-opaque around a filled path
    const el = svg(
      `viewBox="0 0 20 10"><g transform="translate(5 0)" opacity="0.5" fill="rgb(0, 255, 0)"><path d="M0 0L2 0L1 2Z"/></g></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the shape sits translated (the viewBox fits by width) at half opacity in green
    const vector = oneVector(nodes);
    expect(vector.opacity).toBe(0.5);
    expect(vector.fills[0]).toMatchObject({ type: "SOLID" });
    expect(vector.x).toBeCloseTo(5);
    expect(vector.y).toBeCloseTo(5);
  });

  it("keeps an even-odd fill rule in the region's winding", () => {
    // GIVEN a path with fill-rule evenodd
    const el = svg(
      `fill="rgb(0, 0, 0)" fill-rule="evenodd"><path d="M0 0L10 0L10 10L0 10Z"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the region says even-odd
    const vector = oneVector(nodes);
    expect(item(vector.network?.regions, 0).nonZero).toBeFalsy();
  });

  it("leaves a stroke-only path open and carries its cap", () => {
    // GIVEN a stroked, unfilled line with round caps
    const el = svg(
      `fill="none" stroke="rgb(18, 52, 86)" stroke-width="2" stroke-linecap="round"><path d="M2 2L18 8"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN no regions fill it and the stroke keeps its colour, weight and cap
    const vector = oneVector(nodes);
    expect(vector.network?.regions).toStrictEqual([]);
    expect(vector.fills).toStrictEqual([]);
    expect(vector.stroke).toMatchObject({ weight: 2, cap: "ROUND" });
  });

  it("closes a filled open subpath with a segment back to its start", () => {
    // GIVEN an open path with a fill
    const el = svg(`fill="rgb(0, 0, 0)"><path d="M2 2L18 2L18 18"/></svg>`);
    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN a third segment closes the loop back to the first vertex
    const vector = oneVector(nodes);
    expect(vector.network?.segments).toHaveLength(3);
    expect(item(vector.network?.regions, 0).loops).toStrictEqual([[0, 1, 2]]);
  });

  it("gives up on an SVG holding text so the whole thing rasterizes", () => {
    // GIVEN an svg with a label in it
    const el = svg(
      `fill="rgb(0, 0, 0)"><text>hi</text><path d="M0 0L1 1"/></svg>`
    );

    // WHEN the svg becomes vector layers
    // THEN the answer is null, and the caller rasterizes
    expect(trySvgVectorNodes(el, BOX)).toBeNull();
  });

  it("gives up on path data the parser can't follow so the whole thing rasterizes", () => {
    // GIVEN an svg whose second path stops short of a number its command needs
    const el = svg(
      `fill="rgb(0, 0, 0)"><path d="M0 0L10 10"/><path d="M0 0L"/></svg>`
    );

    // WHEN the svg becomes vector layers
    // THEN the answer is null, rather than the first path alone
    expect(trySvgVectorNodes(el, BOX)).toBeNull();
  });

  it("gives up on a shape whose fill points at a gradient that isn't there", () => {
    // GIVEN a shape filled from a url that names nothing
    const el = svg(`fill="url(#nope)"><path d="M0 0L10 0L10 10Z"/></svg>`);
    // WHEN the svg becomes vector layers
    // THEN the answer is null
    expect(trySvgVectorNodes(el, BOX)).toBeNull();
  });

  it("reads a linear gradient in objectBoundingBox units", () => {
    // GIVEN a shape filled by a two-stop linear gradient
    const el = svg(
      `fill="url(#g)"><defs><linearGradient id="g"><stop stop-color="rgb(255, 0, 0)"/><stop offset="1" stop-color="rgb(0, 0, 255)"/></linearGradient></defs><path d="M0 0L10 0L10 10L0 10Z"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the fill is a linear gradient with both stops
    const vector = oneVector(nodes);
    expect(vector.fills[0]).toMatchObject({
      type: "GRADIENT_LINEAR",
      stops: [expect.anything(), expect.anything()],
    });
  });

  it("maps a default radial gradient onto the shape's own box", () => {
    // GIVEN a square filled by a radial gradient with every default
    const el = svg(
      `viewBox="0 0 20 20" fill="url(#g)"><defs><radialGradient id="g"><stop stop-color="rgb(255, 0, 0)"/><stop offset="1" stop-color="rgb(0, 0, 255)"/></radialGradient></defs><rect x="0" y="0" width="10" height="10"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the gradient is centred in the square and reaches its edges
    expect(
      gradientTransform(oneVector(nodes), "GRADIENT_RADIAL")
    ).toStrictEqual([1, 0, 0, 1, 0, 0]);
  });

  it("applies a gradientTransform in the shape's bounding box units", () => {
    // GIVEN a linear gradient moved half a box to the right on a square away from the origin
    const el = svg(
      `viewBox="0 0 20 20" fill="url(#g)"><defs><linearGradient id="g" gradientTransform="translate(0.5 0)"><stop stop-color="rgb(255, 0, 0)"/><stop offset="1" stop-color="rgb(0, 0, 255)"/></linearGradient></defs><rect x="10" y="10" width="10" height="10"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the gradient starts half way across the square
    expect(
      gradientTransform(oneVector(nodes), "GRADIENT_LINEAR")
    ).toStrictEqual([1, 0, 0, 0.5, -0.5, 0.5]);
  });

  it("carries a shape's own transform attribute with the viewport's", () => {
    // GIVEN a rect moved by its own transform attribute, in a viewBox that scales
    const el = svg(
      `viewBox="0 0 100 100" fill="rgb(0, 0, 0)"><rect x="2" y="2" width="4" height="4" transform="translate(10 8)"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the rect sits translated (the viewBox shrinks both by four fifths) at a real area
    const vector = oneVector(nodes);
    expect(vector.x).toBeCloseTo(2.4);
    expect(vector.y).toBeCloseTo(2);
    expect(vector.w).toBeCloseTo(0.8);
    expect(vector.h).toBeCloseTo(0.8);
  });

  it("draws a use's referenced shape in place", () => {
    // GIVEN a use pointing at a defs path, moved by the use's x
    const el = svg(
      `fill="rgb(0, 0, 0)"><defs><path id="dot" d="M0 0L2 0L1 2Z"/></defs><use href="#dot" x="3" y="1"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the shape draws at the use's place
    const vector = oneVector(nodes);
    expect(vector.x).toBeCloseTo(3);
    expect(vector.y).toBeCloseTo(1);
  });

  it("draws a use of a symbol through its own viewBox", () => {
    // GIVEN a symbol with a viewBox, used at 10×10
    const el = svg(
      `fill="rgb(0, 0, 0)"><defs><symbol id="s" viewBox="0 0 10 10"><path d="M0 0L10 0L10 10L0 10Z"/></symbol></defs><use href="#s" width="10" height="10"/></svg>`
    );

    // WHEN the svg becomes vector layers
    const nodes = trySvgVectorNodes(el, BOX);
    // THEN the symbol's content lands inside the use's viewport
    const vector = oneVector(nodes);
    expect(vector.w).toBeCloseTo(10);
    expect(vector.h).toBeCloseTo(10);
  });
});

describe(svgMarkupNodes, () => {
  it("turns a standalone SVG document's markup into vector layers", () => {
    // GIVEN the markup of an SVG file with one shape
    const markup =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 0L10 10Z" fill="rgb(255, 0, 0)"/></svg>';

    // WHEN it becomes vector layers in a box
    const nodes = svgMarkupNodes(markup, BOX);
    // THEN one vector layer with a solid fill comes out
    const vector = oneVector(nodes);
    expect(vector.kind).toBe("VECTOR");
    expect(vector.fills[0]).toMatchObject({ type: "SOLID" });
  });

  it("gives up on markup that isn't an SVG", () => {
    // GIVEN markup of a broken document
    // WHEN it becomes vector layers
    // THEN the answer is null
    expect(svgMarkupNodes("this is not svg", BOX)).toBeNull();
  });
});

describe(svgSourceLooksLikeSvg, () => {
  it("recognizes svg addresses and data URIs, and nothing else", () => {
    // GIVEN svg and non-svg addresses
    // WHEN each is checked
    // THEN only the svg ones pass
    expect(svgSourceLooksLikeSvg("https://x.y/a.svg")).toBeTruthy();
    expect(svgSourceLooksLikeSvg("/icons/pic.svg?v=2")).toBeTruthy();
    expect(
      svgSourceLooksLikeSvg("data:image/svg+xml;base64,PHN2Zz4=")
    ).toBeTruthy();
    expect(svgSourceLooksLikeSvg("https://x.y/a.png")).toBeFalsy();
  });
});

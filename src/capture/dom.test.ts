// @vitest-environment happy-dom
import { describe, expect, it } from "@effect/vitest";

import { boxChildren, isElement } from "@/src/capture/dom";

/** Elements by id, text as quoted. */
const names = (nodes: readonly Node[]): string[] =>
  nodes.map((node) =>
    isElement(node) ? node.id : `"${node.nodeValue ?? ""}"`
  );

describe(boxChildren, () => {
  it("takes an element's children in order", () => {
    // GIVEN an element with text and elements in it
    const el = document.createElement("div");
    el.innerHTML = `<b id="a"></b>text<i id="b"></i>`;

    // WHEN listing what its box lays out
    const children = boxChildren(el);

    // THEN it is its children
    expect(names(children)).toStrictEqual(["a", '"text"', "b"]);
  });

  it("takes the children of an element with display: contents in its place", () => {
    // GIVEN an element whose middle child has no box of its own
    const el = document.createElement("div");
    el.innerHTML = `<b id="a"></b><div style="display: contents"><i id="b"></i><i id="c"></i></div><b id="d"></b>`;
    document.body.append(el);

    // WHEN listing what its box lays out
    const children = boxChildren(el);

    // THEN that child's children stand where it was
    expect(names(children)).toStrictEqual(["a", "b", "c", "d"]);
    el.remove();
  });

  it("takes a shadow host's shadow tree, with slotted children where their slot is", () => {
    // GIVEN a host whose shadow tree wraps its slotted child
    const host = document.createElement("div");
    host.innerHTML = `<b id="slotted"></b>`;
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `<header id="before"></header><slot></slot>`;
    document.body.append(host);

    // WHEN listing what its box lays out
    const children = boxChildren(host);

    // THEN it is the shadow tree, with the slot replaced by what it shows
    expect(names(children)).toStrictEqual(["before", "slotted"]);
    host.remove();
  });
});

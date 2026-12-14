import { cssColor } from "@/src/capture/color";
import { styleOf } from "@/src/capture/dom";
import type { Rgba, SnapNode } from "@/src/capture/model";

/**
 * The first colour in `colors` that shows (alpha above 0), or `null`.
 *
 * @param colors - Candidate colours, nearest first; `null` for one that couldn't be read.
 * @returns The colour, or `null` when none shows.
 */
export const nearestColor = (colors: Iterable<Rgba | null>) => {
  for (const color of colors) {
    if (color !== null && color.a > 0) {
      return color;
    }
  }

  return null;
};

const above = (el: Element) =>
  el.parentElement ?? el.ownerDocument.defaultView?.frameElement ?? null;

/**
 * The background colours behind `el`, nearest first: its ancestors', on through the iframes it
 * sits in, and for the page's root element `<body>`'s, which browsers paint the page with when the
 * root has none.
 *
 * @param el - The element whose backdrop to read.
 * @returns Each ancestor's background colour, `null` where it couldn't be read.
 */
export const ancestorBackgrounds = (el: Element) => {
  const doc = el.ownerDocument;

  const behind: Element[] =
    el === doc.documentElement && doc.body !== null ? [doc.body] : [];

  for (let parent = above(el); parent !== null; parent = above(parent)) {
    behind.push(parent);
  }

  return behind.map((element) => cssColor(styleOf(element).backgroundColor));
};

/**
 * `root` with `color` painted behind it when it has no fill of its own, as the page shows it on its
 * ancestor's background. The captured root is always a frame, so it can take a fill.
 *
 * @param root - The captured root layer; its `fills` change in place.
 * @param color - The background the page shows behind it.
 * @returns `root`.
 */
export const onBackground = (root: SnapNode, color: Rgba) => {
  if (root.fills.length === 0) {
    root.fills = [
      { type: "SOLID", color: { ...color, a: 1 }, opacity: color.a },
    ];
  }

  return root;
};

const topDocument = (doc: Document) => {
  let top = doc;

  for (
    let frame = top.defaultView?.frameElement;
    frame;
    frame = top.defaultView?.frameElement
  ) {
    top = frame.ownerDocument;
  }

  return top;
};

/**
 * The colour the browser paints the page's canvas with where nothing else paints: the `Canvas`
 * system colour for the root's colour scheme, white for a light page.
 *
 * @param doc - The document of the picked element; a same-site iframe's leads to the page's.
 * @returns The canvas colour, or `null` when it can't be read.
 */
export const pageCanvasColor = (doc: Document) => {
  const top = topDocument(doc);
  const probe = top.createElement("div");
  probe.style.cssText =
    "all: initial; color-scheme: inherit; background-color: Canvas; position: fixed;";
  top.documentElement.append(probe);

  try {
    return cssColor(styleOf(probe).backgroundColor);
  } finally {
    probe.remove();
  }
};

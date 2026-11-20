import { cssColor } from "@/src/capture/color";
import type { Rgba, SnapNode } from "@/src/capture/model";

/** The first colour in `colors` that shows (alpha above 0), or `null`. */
export const nearestColor = (colors: Iterable<Rgba | null>): Rgba | null => {
  for (const color of colors) {
    if (color !== null && color.a > 0) {
      return color;
    }
  }
  return null;
};

/**
 * The background colours behind `el`, nearest first: its ancestors', and for the page's root
 * element `<body>`'s, which browsers paint the page with when the root has none.
 */
export const ancestorBackgrounds = (el: Element): (Rgba | null)[] => {
  const doc = el.ownerDocument;
  const behind: Element[] = el === doc.documentElement ? [doc.body] : [];
  for (
    let parent = el.parentElement;
    parent !== null;
    parent = parent.parentElement
  ) {
    behind.push(parent);
  }
  return behind.map((element) =>
    cssColor(getComputedStyle(element).backgroundColor)
  );
};

/**
 * `root` with `color` painted behind it when it has no fill of its own, as the page shows it on its
 * ancestor's background. The captured root is always a frame, so it can take a fill.
 */
export const onBackground = (root: SnapNode, color: Rgba): SnapNode => {
  if (root.fills.length === 0) {
    root.fills = [
      { type: "SOLID", color: { ...color, a: 1 }, opacity: color.a },
    ];
  }
  return root;
};

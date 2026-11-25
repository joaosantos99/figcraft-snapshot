/** The parts of a `::before` / `::after` computed style that place its box. */
export type PseudoBoxStyle = Pick<
  CSSStyleDeclaration,
  | "content"
  | "display"
  | "position"
  | "left"
  | "top"
  | "right"
  | "bottom"
  | "width"
  | "height"
  | "boxSizing"
  | "paddingTop"
  | "paddingRight"
  | "paddingBottom"
  | "paddingLeft"
  | "borderTopWidth"
  | "borderRightWidth"
  | "borderBottomWidth"
  | "borderLeftWidth"
  | "transform"
>;

/** The host element's border box and border widths, which its positioned pseudo-elements sit in. */
export interface PseudoHost {
  readonly w: number;
  readonly h: number;
  readonly borderTop: number;
  readonly borderRight: number;
  readonly borderBottom: number;
  readonly borderLeft: number;
}

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A length in px, `null` for `auto` or anything else that isn't one. */
const length = (value: string): number | null => {
  const match = /^(?<n>-?[\d.]+(?:e-?\d+)?)px$/u.exec(value.trim());
  return match?.groups?.n === undefined
    ? null
    : Number.parseFloat(match.groups.n);
};

const px = (value: string): number => length(value) ?? 0;

/** How far a `matrix()` transform moves the box; nothing for anything else. */
const translation = (transform: string): { x: number; y: number } => {
  const args = /^matrix\((?<args>[^)]*)\)$/u
    .exec(transform.trim())
    ?.groups?.args?.split(",")
    .map((value) => Number.parseFloat(value));
  return { x: args?.[4] ?? 0, y: args?.[5] ?? 0 };
};

/** Where one axis of the box starts and how long it is, from its two insets and its size. */
const axis = (
  start: number | null,
  end: number | null,
  size: number | null,
  room: number
): { start: number; size: number } | null => {
  if (size !== null && start !== null) {
    return { start, size };
  }
  if (size !== null && end !== null) {
    return { start: room - end - size, size };
  }
  if (start !== null && end !== null) {
    return { start, size: room - start - end };
  }
  return null;
};

/**
 * Where a `::before` / `::after` box sits in its host's border box, when CSS alone says so: shown
 * (`content` set, not `display: none`), absolutely positioned in a positioned host, with lengths
 * the browser resolved. `null` for any other pseudo-element, whose place only layout knows.
 */
export const pseudoBox = (
  style: PseudoBoxStyle,
  host: PseudoHost
): Box | null => {
  if (
    style.content === "none" ||
    style.content === "normal" ||
    style.display === "none" ||
    style.position !== "absolute"
  ) {
    return null;
  }
  const edges =
    style.boxSizing === "border-box"
      ? { w: 0, h: 0 }
      : {
          w:
            px(style.paddingLeft) +
            px(style.paddingRight) +
            px(style.borderLeftWidth) +
            px(style.borderRightWidth),
          h:
            px(style.paddingTop) +
            px(style.paddingBottom) +
            px(style.borderTopWidth) +
            px(style.borderBottomWidth),
        };
  const width = length(style.width);
  const height = length(style.height);
  const x = axis(
    length(style.left),
    length(style.right),
    width === null ? null : width + edges.w,
    host.w - host.borderLeft - host.borderRight
  );
  const y = axis(
    length(style.top),
    length(style.bottom),
    height === null ? null : height + edges.h,
    host.h - host.borderTop - host.borderBottom
  );
  if (x === null || y === null || x.size <= 0 || y.size <= 0) {
    return null;
  }
  const moved = translation(style.transform);
  return {
    x: host.borderLeft + x.start + moved.x,
    y: host.borderTop + y.start + moved.y,
    w: x.size,
    h: y.size,
  };
};

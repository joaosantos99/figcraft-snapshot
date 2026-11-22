import { isIframe, styleOf } from "@/src/capture/dom";
import { isPickable } from "@/src/picker/target";

const px = (value: string): number => Number.parseFloat(value) || 0;

/** The windows of the same-site iframes in `win`, nested ones included; other sites' can't be read. */
export const sameSiteFrames = (win: Window): Window[] =>
  [...win.document.querySelectorAll("iframe")].flatMap((frame) => {
    const inner = frame.contentWindow;
    return inner !== null && frame.contentDocument !== null
      ? [inner, ...sameSiteFrames(inner)]
      : [];
  });

/** The iframe elements `win` sits in, from its own outwards. */
export const frameChain = (win: Window): Element[] => {
  const chain: Element[] = [];
  for (
    let frame = win.frameElement;
    frame !== null;
    frame = frame.ownerDocument.defaultView?.frameElement ?? null
  ) {
    chain.push(frame);
  }
  return chain;
};

/** Where a frame's viewport starts in its own window: inside its border and padding. */
const viewportOrigin = (frame: Element): { x: number; y: number } => {
  const rect = frame.getBoundingClientRect();
  const style = styleOf(frame);
  return {
    x: rect.left + px(style.borderLeftWidth) + px(style.paddingLeft),
    y: rect.top + px(style.borderTopWidth) + px(style.paddingTop),
  };
};

/** `el`'s box in the top page's viewport, through the iframes it sits in. */
export const pageRect = (el: Element): DOMRect => {
  const rect = el.getBoundingClientRect();
  let { x, y } = rect;
  const win = el.ownerDocument.defaultView;
  for (const frame of win === null ? [] : frameChain(win)) {
    const origin = viewportOrigin(frame);
    x += origin.x;
    y += origin.y;
  }
  return new DOMRect(x, y, rect.width, rect.height);
};

/** The iframes in `windows`' pages whose own page can't be read: from another site. */
export const otherSiteFrames = (
  windows: readonly Window[]
): HTMLIFrameElement[] =>
  windows.flatMap((win) =>
    [...win.document.querySelectorAll("iframe")].filter(
      (frame) => frame.contentDocument === null
    )
  );

/**
 * Keep the pointer and keys out of `frames` while the picker is open: over another site's
 * iframe, events would go to that site and never reach the picker. Returns what undoes it.
 */
export const shieldFrames = (
  frames: readonly HTMLIFrameElement[]
): (() => void) => {
  const restore = frames.map((frame) => {
    const { pointerEvents } = frame.style;
    frame.style.pointerEvents = "none";
    if (frame.ownerDocument.activeElement === frame) {
      frame.blur();
    }
    return () => {
      frame.style.pointerEvents = pointerEvents;
    };
  });
  return () => {
    for (const undo of restore) {
      undo();
    }
  };
};

const contains = (rect: DOMRect, x: number, y: number): boolean =>
  x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;

/**
 * What the pointer at (`x`, `y`) in `win` picks, picking in `doc` (the page of the current pick,
 * the top page before there is one). Over that page, the element there, or one of `shielded`
 * (another site's iframe, which the browser's hit test now passes through) as a whole; over a
 * same-site iframe in it, that iframe as a whole, until ↓ steps inside.
 */
export const hoverTarget = (
  win: Window,
  x: number,
  y: number,
  doc: Document,
  shielded: readonly HTMLIFrameElement[] = []
): Element | null => {
  if (doc === win.document) {
    const frame = shielded.find(
      (candidate) =>
        candidate.ownerDocument === doc &&
        contains(candidate.getBoundingClientRect(), x, y)
    );
    if (frame) {
      return frame;
    }
    const el = win.document.elementFromPoint(x, y);
    return el !== null && isPickable(el) ? el : null;
  }
  // The pointer is in an iframe of the page being picked in: that iframe.
  const chain = frameChain(win);
  return (
    chain.find((frame) => frame.ownerDocument === doc && isIframe(frame)) ??
    chain.at(-1) ??
    null
  );
};

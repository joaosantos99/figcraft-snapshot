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

/**
 * What the pointer at (`x`, `y`) in `win` picks, picking in `doc` (the page of the current pick,
 * the top page before there is one). Over that page, the element there; over an iframe in it, that
 * iframe as a whole, until ↓ steps inside.
 */
export const hoverTarget = (
  win: Window,
  x: number,
  y: number,
  doc: Document
): Element | null => {
  if (doc === win.document) {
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

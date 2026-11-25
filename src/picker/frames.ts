import { isIframe, styleOf } from "@/src/capture/dom";
import { isPickable } from "@/src/picker/target";

const px = (value: string) => Number.parseFloat(value) || 0;

/**
 * The windows of the same-site iframes in `win`, nested ones included; other sites' can't be read.
 *
 * @param win - The window to look in.
 * @returns The iframes' windows, each followed by those nested in it.
 */
export const sameSiteFrames: (win: Window) => Window[] = (win) =>
  [...win.document.querySelectorAll("iframe")].flatMap((frame) => {
    const inner = frame.contentWindow;

    return inner !== null && frame.contentDocument !== null
      ? [inner, ...sameSiteFrames(inner)]
      : [];
  });

/**
 * The iframe elements `win` sits in, from its own outwards.
 *
 * @param win - A window of the top page or of an iframe in it.
 * @returns The iframes, innermost first.
 */
export const frameChain = (win: Window) => {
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

const viewportOrigin = (frame: Element) => {
  const rect = frame.getBoundingClientRect();
  const style = styleOf(frame);

  return {
    x: rect.left + px(style.borderLeftWidth) + px(style.paddingLeft),
    y: rect.top + px(style.borderTopWidth) + px(style.paddingTop),
  };
};

/**
 * `el`'s box in the top page's viewport, through the iframes it sits in: each frame's viewport
 * starts inside its border and padding.
 *
 * @param el - An element of the top page or of a same-site iframe.
 * @returns Its box, in the top page's viewport.
 */
export const pageRect = (el: Element) => {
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
 * The iframes in `windows`' pages whose own page can't be read: from another site.
 *
 * @param windows - The windows whose pages to look in.
 * @returns The other sites' iframes.
 */
export const otherSiteFrames = (windows: readonly Window[]) =>
  windows.flatMap((win) =>
    [...win.document.querySelectorAll("iframe")].filter(
      (frame) => frame.contentDocument === null
    )
  );

/**
 * Keep the pointer and keys out of `frames` while the picker is open: over another site's
 * iframe, events would go to that site and never reach the picker.
 *
 * @param frames - Other sites' iframes.
 * @returns What undoes it.
 */
export const shieldFrames = (frames: readonly HTMLIFrameElement[]) => {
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

const contains = (rect: DOMRect, x: number, y: number) =>
  x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;

/**
 * What the pointer at (`x`, `y`) in `win` picks, picking in `doc` (the page of the current pick,
 * the top page before there is one). Over that page, the element there, or one of `shielded`
 * (another site's iframe, which the browser's hit test now passes through) as a whole; over a
 * same-site iframe in it, that iframe as a whole, until ↓ steps inside.
 *
 * @param win - The window the pointer is over.
 * @param x - The pointer's x in `win`'s viewport.
 * @param y - The pointer's y in `win`'s viewport.
 * @param doc - The page of the current pick.
 * @param shielded - Other sites' iframes, which the pointer passes through.
 * @returns The element to highlight, or `null`.
 */
export const hoverTarget = (
  win: Window,
  x: number,
  y: number,
  doc: Document,
  shielded: readonly HTMLIFrameElement[] = []
) => {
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

  const chain = frameChain(win);

  return (
    chain.find((frame) => frame.ownerDocument === doc && isIframe(frame)) ??
    chain.at(-1) ??
    null
  );
};

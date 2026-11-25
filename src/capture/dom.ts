/**
 * DOM checks that hold for nodes of any window. A same-site iframe's nodes come from its own
 * window, so `node instanceof Text` or `el instanceof HTMLImageElement` (this window's classes)
 * are false for them; node types, tag names and namespaces aren't.
 */

import { browser } from "wxt/browser";

const HTML = "http://www.w3.org/1999/xhtml";

export const isElement = (node: Node): node is Element =>
  node.nodeType === Node.ELEMENT_NODE;

export const isText = (node: Node): node is Text =>
  node.nodeType === Node.TEXT_NODE;

export const isHtmlElement = (el: Element): el is HTMLElement =>
  el.namespaceURI === HTML;

export const isImage = (el: Element): el is HTMLImageElement =>
  isHtmlElement(el) && el.tagName === "IMG";

export const isCanvas = (el: Element): el is HTMLCanvasElement =>
  isHtmlElement(el) && el.tagName === "CANVAS";

export const isSelect = (el: Element): el is HTMLSelectElement =>
  isHtmlElement(el) && el.tagName === "SELECT";

export const isTextArea = (el: Element): el is HTMLTextAreaElement =>
  isHtmlElement(el) && el.tagName === "TEXTAREA";

export const isInput = (el: Element): el is HTMLInputElement =>
  isHtmlElement(el) && el.tagName === "INPUT";

export const isIframe = (el: Element): el is HTMLIFrameElement =>
  isHtmlElement(el) && el.tagName === "IFRAME";

/** The computed style of `el`, from its own window. */
export const styleOf = (
  el: Element,
  pseudo?: "::before" | "::after" | "::marker"
): CSSStyleDeclaration =>
  (el.ownerDocument.defaultView ?? window).getComputedStyle(el, pseudo);

const isSlot = (el: Element): el is HTMLSlotElement =>
  isHtmlElement(el) && el.tagName === "SLOT";

/**
 * `el`'s shadow root, a closed one too: the extension's content scripts may read those, which
 * components and design tools use to keep the page's CSS out.
 */
export const shadowRootOf = (el: Element): ShadowRoot | null => {
  if (el.shadowRoot !== null || !isHtmlElement(el)) {
    return el.shadowRoot;
  }
  try {
    return browser.dom.openOrClosedShadowRoot(el);
  } catch {
    // Outside an extension, or a browser without the API: only open roots.
    return null;
  }
};

/** The nodes `el` itself lays out: its shadow tree's, a slot's assigned nodes, else its own. */
const ownBoxChildren = (el: Element): Node[] => {
  if (isSlot(el)) {
    const assigned = el.assignedNodes({ flatten: true });
    if (assigned.length > 0) {
      return assigned;
    }
  }
  return [...(shadowRootOf(el) ?? el).childNodes];
};

/**
 * The nodes the browser lays out in `el`'s box, in order: through shadow roots and slots, and in
 * place of an element with `display: contents` (a slot is one), the nodes in it, as it has no box.
 */
export const boxChildren = (el: Element): Node[] =>
  ownBoxChildren(el).flatMap((child) =>
    isElement(child) && styleOf(child).display === "contents"
      ? boxChildren(child)
      : [child]
  );

/**
 * DOM checks that hold for nodes of any window. A same-site iframe's nodes come from its own
 * window, so `node instanceof Text` or `el instanceof HTMLImageElement` (this window's classes)
 * are false for them; node types, tag names and namespaces aren't.
 */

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
export const styleOf = (el: Element): CSSStyleDeclaration =>
  (el.ownerDocument.defaultView ?? window).getComputedStyle(el);

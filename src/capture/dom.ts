import { browser } from "wxt/browser";

const HTML = "http://www.w3.org/1999/xhtml";

/**
 * Whether `node` is an element, from any window. These checks hold for a same-site iframe's nodes, which come from its own window, where `instanceof` this window's classes is false.
 *
 * @param node - Any DOM node.
 * @returns Whether it is an element.
 */
export const isElement = (node: Node): node is Element =>
  node.nodeType === Node.ELEMENT_NODE;

/**
 * Whether `node` is a text node, from any window.
 *
 * @param node - Any DOM node.
 * @returns Whether it is a text node.
 */
export const isText = (node: Node): node is Text =>
  node.nodeType === Node.TEXT_NODE;

/**
 * Whether `el` is in the HTML namespace (not SVG or MathML), from any window.
 *
 * @param el - Any element.
 * @returns Whether it is an HTML element.
 */
export const isHtmlElement = (el: Element): el is HTMLElement =>
  el.namespaceURI === HTML;

/**
 * Whether `el` is an `<img>`, from any window.
 *
 * @param el - Any element.
 * @returns Whether it is an `<img>`.
 */
export const isImage = (el: Element): el is HTMLImageElement =>
  isHtmlElement(el) && el.tagName === "IMG";

/**
 * Whether `el` is a `<canvas>`, from any window.
 *
 * @param el - Any element.
 * @returns Whether it is a `<canvas>`.
 */
export const isCanvas = (el: Element): el is HTMLCanvasElement =>
  isHtmlElement(el) && el.tagName === "CANVAS";

/**
 * Whether `el` is a `<video>`, from any window.
 *
 * @param el - Any element.
 * @returns Whether it is a `<video>`.
 */
export const isVideo = (el: Element): el is HTMLVideoElement =>
  isHtmlElement(el) && el.tagName === "VIDEO";

/**
 * Whether `el` is a `<select>`, from any window.
 *
 * @param el - Any element.
 * @returns Whether it is a `<select>`.
 */
export const isSelect = (el: Element): el is HTMLSelectElement =>
  isHtmlElement(el) && el.tagName === "SELECT";

/**
 * Whether `el` is a `<textarea>`, from any window.
 *
 * @param el - Any element.
 * @returns Whether it is a `<textarea>`.
 */
export const isTextArea = (el: Element): el is HTMLTextAreaElement =>
  isHtmlElement(el) && el.tagName === "TEXTAREA";

/**
 * Whether `el` is an `<input>`, from any window.
 *
 * @param el - Any element.
 * @returns Whether it is an `<input>`.
 */
export const isInput = (el: Element): el is HTMLInputElement =>
  isHtmlElement(el) && el.tagName === "INPUT";

/**
 * Whether `el` is an `<iframe>`, from any window.
 *
 * @param el - Any element.
 * @returns Whether it is an `<iframe>`.
 */
export const isIframe = (el: Element): el is HTMLIFrameElement =>
  isHtmlElement(el) && el.tagName === "IFRAME";

/**
 * The computed style of `el`, from its own window.
 *
 * @param el - Any element.
 * @param pseudo - One of its pseudo-elements, to read that one's style instead.
 * @returns The live computed style.
 */
export const styleOf = (
  el: Element,
  pseudo?: "::before" | "::after" | "::marker"
) => (el.ownerDocument.defaultView ?? window).getComputedStyle(el, pseudo);

const isSlot = (el: Element): el is HTMLSlotElement =>
  isHtmlElement(el) && el.tagName === "SLOT";

let shadowOpener: typeof browser.dom | null | undefined;

const openerOfClosed = () => {
  if (shadowOpener === undefined) {
    // SAFETY: Safari has no `dom` namespace, though the types promise one
    const { dom } = browser as Partial<typeof browser>;
    shadowOpener = dom?.openOrClosedShadowRoot === undefined ? null : dom;
  }

  return shadowOpener;
};

/**
 * `el`'s shadow root, a closed one too: the extension's content scripts may read those, which components and design tools use to keep the page's CSS out. Outside an extension, or in a browser without the API, only open roots.
 *
 * @param el - Any element.
 * @returns The shadow root, or `null` when it has none.
 */
export const shadowRootOf = (el: Element) => {
  const opener = openerOfClosed();

  if (el.shadowRoot !== null || !isHtmlElement(el) || opener === null) {
    return el.shadowRoot;
  }

  try {
    return opener.openOrClosedShadowRoot(el);
  } catch {
    return null;
  }
};

const ownBoxChildren = (el: Element) => {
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
 *
 * @param el - Any element.
 * @returns Its laid-out child nodes.
 */
export const boxChildren: (el: Element) => Node[] = (el) =>
  ownBoxChildren(el).flatMap((child) =>
    isElement(child) && styleOf(child).display === "contents"
      ? boxChildren(child)
      : [child]
  );

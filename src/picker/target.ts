import { isIframe } from "@/src/capture/dom";

/** A move of the picked element with the arrow keys. */
export type Step = "parent" | "child" | "previous" | "next";

export const STEP_KEYS: Readonly<Partial<Record<string, Step>>> = {
  ArrowUp: "parent",
  ArrowDown: "child",
  ArrowLeft: "previous",
  ArrowRight: "next",
};

/**
 * Whether hovering can pick `el`. The page's roots can't be hovered onto (they are under every
 * gap); the whole page is reached with ↑ from an element at the top.
 */
export const isPickable = (el: Element): boolean =>
  el !== el.ownerDocument.documentElement && el !== el.ownerDocument.body;

/** Whether a key press is the whole-page shortcut: ⌘↵ on Apple platforms, Ctrl+↵ elsewhere. */
export const isWholePageShortcut = (
  event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey">,
  apple: boolean
): boolean => event.key === "Enter" && (apple ? event.metaKey : event.ctrlKey);

/** Whether `el` stands for the whole page: the document's root element. */
export const isWholePage = (el: Element): boolean =>
  el === el.ownerDocument.documentElement;

const neighbour = (from: Element, step: Step): Element | null => {
  switch (step) {
    case "parent": {
      return from.parentElement;
    }
    case "child": {
      return from.firstElementChild;
    }
    case "previous": {
      return from.previousElementSibling;
    }
    case "next": {
      return from.nextElementSibling;
    }
    default: {
      return null;
    }
  }
};

/**
 * The element one `step` from `from`, or `undefined` when there is none to pick there. Going up
 * from an element at the top of the page reaches the whole page; going down from it, the first
 * element in `<body>`. A same-site iframe is stepped into with ↓ and out of with ↑.
 */
export const stepFrom = (from: Element, step: Step): Element | undefined => {
  if (isWholePage(from)) {
    return step === "child"
      ? (from.ownerDocument.body.firstElementChild ?? undefined)
      : undefined;
  }
  // ↓ on a same-site iframe steps into the page inside it.
  if (step === "child" && isIframe(from)) {
    return from.contentDocument?.body.firstElementChild ?? undefined;
  }
  const to = neighbour(from, step);
  if (to === null) {
    return undefined;
  }
  if (isPickable(to)) {
    return to;
  }
  if (step !== "parent") {
    return undefined;
  }
  // ↑ from the top of a page goes to the iframe it sits in, or for the top page, the whole page.
  return (
    to.ownerDocument.defaultView?.frameElement ??
    to.ownerDocument.documentElement
  );
};

const selectorHint = (el: Element): string => {
  if (el.id) {
    return `#${el.id}`;
  }
  const [first] = el.classList;
  return first === undefined ? "" : `.${first}`;
};

/**
 * The picker's label for `el`: its tag, id or first class, and its size, like
 * `div.card · 320 × 180`, or `Whole page · 1280 × 4200`.
 */
export const describeElement = (
  el: Element,
  size: { readonly width: number; readonly height: number }
): string => {
  const name = isWholePage(el)
    ? "Whole page"
    : `${el.tagName.toLowerCase()}${selectorHint(el)}`;
  return `${name} · ${Math.round(size.width)} × ${Math.round(size.height)}`;
};

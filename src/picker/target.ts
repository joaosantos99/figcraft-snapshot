import { isIframe } from "@/src/capture/dom";

/** A move of the picked element with the arrow keys. */
export type Step = "parent" | "child" | "previous" | "next";

const STEP_KEYS = {
  ArrowUp: "parent",
  ArrowDown: "child",
  ArrowLeft: "previous",
  ArrowRight: "next",
} as const satisfies Record<string, Step>;

const isStepKey = (key: string): key is keyof typeof STEP_KEYS =>
  Object.hasOwn(STEP_KEYS, key);

/**
 * The move an arrow key makes.
 *
 * @param key - A keyboard event's `key`.
 * @returns The step for ↑ ↓ ← →, or `undefined` for any other key.
 */
export const stepForKey = (key: string) =>
  isStepKey(key) ? STEP_KEYS[key] : undefined;

/**
 * Whether hovering can pick `el`. The page's roots can't be hovered onto (they are under every
 * gap); the whole page is reached with ↑ from an element at the top.
 *
 * @param el - The element under the pointer.
 * @returns Whether it is neither the document's root element nor its body.
 */
export const isPickable = (el: Element) =>
  el !== el.ownerDocument.documentElement && el !== el.ownerDocument.body;

/** The parts of a key press the shortcuts look at. */
export type ShortcutPress = Pick<
  KeyboardEvent,
  "key" | "metaKey" | "ctrlKey" | "shiftKey"
>;

/**
 * Whether a key press is the whole-page shortcut: ⌘↵ on Apple platforms, Ctrl+↵ elsewhere.
 *
 * @param event - The key press.
 * @param apple - Whether the platform is Apple's.
 * @returns Whether it is Enter with the platform's modifier, without Shift.
 */
export const isWholePageShortcut = (event: ShortcutPress, apple: boolean) =>
  event.key === "Enter" &&
  !event.shiftKey &&
  (apple ? event.metaKey : event.ctrlKey);

/**
 * Whether a key press is the whole-site shortcut: ⌘⇧↵ on Apple platforms, Ctrl+Shift+↵ elsewhere.
 *
 * @param event - The key press.
 * @param apple - Whether the platform is Apple's.
 * @returns Whether it is Enter with Shift and the platform's modifier.
 */
export const isWholeSiteShortcut = (event: ShortcutPress, apple: boolean) =>
  event.key === "Enter" &&
  event.shiftKey &&
  (apple ? event.metaKey : event.ctrlKey);

/**
 * Whether `el` stands for the whole page.
 *
 * @param el - The picked element.
 * @returns Whether it is its document's root element.
 */
export const isWholePage = (el: Element) =>
  el === el.ownerDocument.documentElement;

const neighbour = (from: Element, step: Step) => {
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
 * element in `<body>`. A same-site iframe is stepped into with ↓ and out of with ↑; ↑ from the
 * top of a page goes to the iframe it sits in, or for the top page, the whole page.
 *
 * @param from - The element picked now.
 * @param step - The move.
 * @returns The element to pick next, or `undefined`.
 */
export const stepFrom = (from: Element, step: Step) => {
  if (isWholePage(from)) {
    return step === "child"
      ? (from.ownerDocument.body.firstElementChild ?? undefined)
      : undefined;
  }

  if (step === "child" && isIframe(from)) {
    return from.contentDocument?.body.firstElementChild ?? undefined;
  }

  const to = neighbour(from, step);

  if (to === null || isPickable(to)) {
    return to ?? undefined;
  }

  return step === "parent"
    ? (to.ownerDocument.defaultView?.frameElement ??
        to.ownerDocument.documentElement)
    : undefined;
};

const selectorHint = (el: Element) => {
  if (el.id) {
    return `#${el.id}`;
  }

  const [first] = el.classList;

  return first === undefined ? "" : `.${first}`;
};

/**
 * The picker's label for `el`: its tag, id or first class, and its size, like
 * `div.card · 320 × 180`, or `Whole page · 1280 × 4200`.
 *
 * @param el - The element picked.
 * @param size - Its box's size.
 * @returns The label.
 */
export const describeElement = (
  el: Element,
  size: { readonly width: number; readonly height: number }
) => {
  const name = isWholePage(el)
    ? "Whole page"
    : `${el.tagName.toLowerCase()}${selectorHint(el)}`;

  return `${name} · ${Math.round(size.width)} × ${Math.round(size.height)}`;
};

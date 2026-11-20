import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";

import { hoverTarget, pageRect, sameSiteFrames } from "@/src/picker/frames";
import { isApple, wholePageShortcut } from "@/src/picker/messages";
import {
  STEP_KEYS,
  describeElement,
  isWholePageShortcut,
  stepFrom,
} from "@/src/picker/target";

import css from "@/entrypoints/picker.content/style.css?inline";

/** The picked element, and the bar that now reports what happened to it. */
export interface Picked {
  readonly element: Element;
  /** Show `message` in the bar while the capture runs. */
  readonly status: (message: string) => void;
  /** Show `message` in the bar, then take the overlay down. */
  readonly notify: (message: string) => void;
  /** Show `message` with the extension page at `url` (a button) in the bar, until `notify`. */
  readonly offer: (message: string, url: string) => void;
}

const NOTICE_MS = 3200;
/** How long an offer stays in the bar when nothing answers it. */
const OFFER_MS = 30_000;

const div = (className: string): HTMLDivElement => {
  const el = document.createElement("div");
  el.className = className;
  return el;
};

/** The hint bar's text, with its keys in bold. */
const hintNodes = (): (string | HTMLElement)[] =>
  [
    "Hover an element · ",
    ["↑ ↓ ← →"],
    " fine-tune · ",
    ["Enter"],
    " or click to capture · ",
    [wholePageShortcut(navigator.userAgent)],
    " the whole page · ",
    ["Esc"],
    " to cancel",
  ].map((part) => {
    if (typeof part === "string") {
      return part;
    }
    const b = document.createElement("b");
    b.textContent = part.join("");
    return b;
  });

/**
 * Open the picker over the page: hover highlights an element, the arrow keys move to its parent,
 * child and siblings, Enter or a click picks it and Esc cancels. Resolves with the picked element,
 * or `undefined` when cancelled. The page gets no clicks or keys while the picker is open.
 *
 * When `ctx` is invalidated (the picker injected again, or the extension reloaded), the overlay
 * and listeners go away and the promise stays pending.
 */
export const openPicker = async (
  ctx: ContentScriptContext
): Promise<Picked | undefined> => {
  const box = div("box");
  const label = div("label");
  const bar = div("bar");
  box.hidden = true;
  label.hidden = true;
  bar.append(...hintNodes());

  const ui = await createShadowRootUi(ctx, {
    name: "figcraft-snapshot",
    mode: "closed",
    position: "inline",
    anchor: document.documentElement,
    css,
    onMount: (container) => {
      container.append(box, label, bar);
    },
  });
  ui.mount();

  const apple = isApple(navigator.userAgent);
  // The page and the same-site iframes in it: each gets the pointer and keys over itself.
  const windows = [window, ...sameSiteFrames(window)];
  const cursors = windows.map((win) => {
    const { style } = win.document.documentElement;
    const { cursor } = style;
    style.cursor = "crosshair";
    return () => {
      style.cursor = cursor;
    };
  });

  const listening = new AbortController();
  const stopListening = () => {
    listening.abort();
    for (const restore of cursors) {
      restore();
    }
  };
  ctx.onInvalidated(stopListening);

  let target: Element | undefined;
  const show = (el: Element) => {
    target = el;
    const rect = pageRect(el);
    box.style.left = `${rect.left - 1}px`;
    box.style.top = `${rect.top - 1}px`;
    box.style.width = `${rect.width + 2}px`;
    box.style.height = `${rect.height + 2}px`;
    label.style.left = `${Math.max(4, rect.left - 1)}px`;
    label.style.top = `${rect.top - 1}px`;
    // Above the box, or inside its top edge when the box starts at the top of the viewport.
    label.style.transform = rect.top > 24 ? "translateY(-100%)" : "none";
    label.textContent = describeElement(el, rect);
    box.hidden = false;
    label.hidden = false;
  };

  const { promise, resolve } = Promise.withResolvers<Picked | undefined>();

  const cancel = () => {
    stopListening();
    ui.remove();
    resolve(undefined);
  };

  const pick = (element: Element) => {
    stopListening();
    box.hidden = true;
    label.hidden = true;
    bar.replaceChildren();
    resolve({
      element,
      status: (message) => {
        bar.textContent = message;
      },
      notify: (message) => {
        bar.textContent = message;
        ctx.setTimeout(() => {
          ui.remove();
        }, NOTICE_MS);
      },
      offer: (message, url) => {
        const button = document.createElement("iframe");
        button.className = "offer";
        button.src = url;
        bar.replaceChildren(message, button);
        ctx.setTimeout(() => {
          ui.remove();
        }, OFFER_MS);
      },
    });
  };

  const options = { capture: true, signal: listening.signal } as const;
  const passive = { ...options, passive: true } as const;

  const onKey = (event: KeyboardEvent) => {
    const step = STEP_KEYS[event.key];
    if (!step && event.key !== "Enter" && event.key !== "Escape") {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape") {
      cancel();
    } else if (isWholePageShortcut(event, apple)) {
      pick(document.documentElement);
    } else if (target && event.key === "Enter") {
      pick(target);
    } else if (target && step) {
      const next = stepFrom(target, step);
      if (next) {
        show(next);
      }
    }
  };

  const follow = () => {
    if (target) {
      show(target);
    }
  };

  const listen = (win: Window) => {
    win.addEventListener(
      "pointermove",
      (event) => {
        const el = hoverTarget(
          win,
          event.clientX,
          event.clientY,
          target?.ownerDocument ?? document
        );
        if (el && el !== target) {
          show(el);
        }
      },
      passive
    );
    // The page never sees the clicks that pick.
    for (const type of [
      "pointerdown",
      "mousedown",
      "pointerup",
      "mouseup",
    ] as const) {
      win.addEventListener(
        type,
        (event) => {
          event.preventDefault();
          event.stopImmediatePropagation();
        },
        options
      );
    }
    win.addEventListener(
      "click",
      (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (target) {
          pick(target);
        }
      },
      options
    );
    win.addEventListener("keydown", onKey, options);
    win.addEventListener("scroll", follow, passive);
    win.addEventListener("resize", follow, passive);
  };
  for (const win of windows) {
    listen(win);
  }

  return await promise;
};

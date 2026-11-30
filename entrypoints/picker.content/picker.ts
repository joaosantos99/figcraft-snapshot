import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";

import {
  hoverTarget,
  otherSiteFrames,
  pageRect,
  sameSiteFrames,
  shieldFrames,
} from "@/src/picker/frames";
import {
  FRAME_PICKING_MESSAGE,
  FRAME_SILENT_MESSAGE,
  isApple,
  wholePageShortcut,
  wholeSiteShortcut,
} from "@/src/picker/messages";
import {
  describeElement,
  isWholePageShortcut,
  isWholeSiteShortcut,
  stepForKey,
  stepFrom,
} from "@/src/picker/target";
import type { Step } from "@/src/picker/target";

import css from "@/entrypoints/picker.content/style.css?inline";

/** The picked element, and the bar that now reports what happened to it. */
export interface Picked {
  readonly element: Element;
  /**
   * When the pick was made inside another site's iframe (`element`), the request id its layers
   * come back under, from the extension's script in that frame.
   */
  readonly remote?: string;
  /** The whole site was asked for (⌘⇧↵), from the page `element` is the root of. */
  readonly site?: true;
  /** Take the overlay down. */
  readonly close: () => void;
  /** Show `message` in the bar while the capture runs. */
  readonly status: (message: string) => void;
  /** Show `message` in the bar, then take the overlay down. */
  readonly notify: (message: string) => void;
  /** Show `message` with the extension page at `url` (a button) in the bar, until `notify`. */
  readonly offer: (message: string, url: string) => void;
  /** Show `message` in the bar until Enter (`true`) or Esc (`false`), which takes it down. */
  readonly waitForEnter: (message: string) => Promise<boolean>;
}

/**
 * How picking inside another site's iframe ended, as its frame tells it. `silent` when no script
 * of ours answered in the frame: nothing could be picked inside it.
 */
export type FramePickOutcome =
  | { readonly kind: "picked"; readonly id: string }
  | { readonly kind: "up" }
  | { readonly kind: "escape" }
  | { readonly kind: "silent" };

/** How `openPicker` picks: in the top page, or nested in an iframe for the page around it. */
export interface PickerOptions {
  /** Picking inside an iframe for the page around it: no hint bar, and ↑ past the top hands back. */
  readonly nested?: boolean;
  /** Pick inside another site's iframe through the extension's script in it, when it may. */
  readonly pickInFrame?: (
    frame: HTMLIFrameElement
  ) => Promise<FramePickOutcome>;
}

/** The pick, `"up"` when a nested picker was left by its top, or `undefined` when cancelled. */
export type PickerResult = Picked | "up" | undefined;

const NOTICE_MS = 3200;

const UNANSWERED_OFFER_MS = 30_000;

const div = (className: string) => {
  const el = document.createElement("div");
  el.className = className;

  return el;
};

const boldKey = (key: string) => {
  const b = document.createElement("b");
  b.textContent = key;

  return b;
};

const hintNodes = () => [
  "Hover an element · ",
  boldKey("↑ ↓ ← →"),
  " fine-tune · ",
  boldKey("Enter"),
  " or click to capture · ",
  boldKey(wholePageShortcut(navigator.userAgent)),
  " the whole page · ",
  boldKey(wholeSiteShortcut(navigator.userAgent)),
  " the whole site · ",
  boldKey("Esc"),
  " to cancel",
];

/**
 * Open the picker over the page: hover highlights an element, the arrow keys move to its parent,
 * child and siblings, Enter or a click picks it and Esc cancels. Resolves with the picked element,
 * or `undefined` when cancelled. The page gets no clicks or keys while the picker is open.
 *
 * When `ctx` is invalidated (the picker injected again, or the extension reloaded), the overlay
 * and listeners go away and the promise stays pending.
 *
 * The page and the same-site iframes in it each get the pointer and keys over themselves; other
 * sites' iframes would take them away from the picker, so they are shielded, and hovered by
 * geometry. ↓ on one of those hands picking to the extension's script in it, until it answers.
 * The page never sees the clicks that pick. Stepped into from the page around with ↓ (`nested`),
 * the picker starts on the page's first element, as for a same-site iframe, so the keys work
 * before the pointer moves.
 *
 * @param ctx - The content script's context, which owns the overlay.
 * @param options - Whether the picker is nested, and how to pick inside other sites' iframes.
 * @returns What was picked, `"up"` when a nested picker was left by its top, or `undefined`.
 */
export const openPicker = async (
  ctx: ContentScriptContext,
  { nested = false, pickInFrame }: PickerOptions = {}
) => {
  const box = div("box");
  const label = div("label");
  const bar = div("bar");
  box.hidden = true;
  label.hidden = true;
  bar.append(...hintNodes());
  bar.hidden = nested;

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
  const windows = [window, ...sameSiteFrames(window)];

  const cursors = windows.map((win) => {
    const { style } = win.document.documentElement;
    const { cursor } = style;
    style.cursor = "crosshair";

    return () => {
      style.cursor = cursor;
    };
  });

  const shielded = otherSiteFrames(windows);
  let unshield = shieldFrames(shielded);

  const listening = new AbortController();

  const stopListening = () => {
    listening.abort();
    unshield();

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
    const roomAboveBox = rect.top > 24;
    label.style.transform = roomAboveBox ? "translateY(-100%)" : "none";
    label.textContent = describeElement(el, rect);
    box.hidden = false;
    label.hidden = false;
  };

  const { promise, resolve } = Promise.withResolvers<PickerResult>();
  let delegatingToFrame = false;

  const cancel = () => {
    stopListening();
    ui.remove();
    resolve(undefined);
  };

  const leaveUp = () => {
    stopListening();
    ui.remove();
    resolve("up");
  };

  const pick = (
    element: Element,
    { remote, site }: Pick<Picked, "remote" | "site"> = {}
  ) => {
    stopListening();
    box.hidden = true;
    label.hidden = true;
    bar.replaceChildren();

    const picked: Picked = {
      element,
      close: () => {
        ui.remove();
      },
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
        }, UNANSWERED_OFFER_MS);
      },
      waitForEnter: async (message) => {
        bar.textContent = message;
        const keys = new AbortController();
        const answer = Promise.withResolvers<boolean>();
        ctx.onInvalidated(() => {
          keys.abort();
        });
        window.addEventListener(
          "keydown",
          (event) => {
            if (event.key !== "Enter" && event.key !== "Escape") {
              return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();
            keys.abort();
            answer.resolve(event.key === "Enter");
          },
          { capture: true, signal: keys.signal }
        );

        const entered = await answer.promise;

        if (!entered) {
          ui.remove();
        }

        return entered;
      },
    };

    resolve({
      ...picked,
      ...(remote !== undefined && { remote }),
      ...(site && { site }),
    });
  };

  const options = { capture: true, signal: listening.signal } as const;
  const passive = { ...options, passive: true } as const;

  const enterFrame = (
    frame: HTMLIFrameElement,
    ask: NonNullable<PickerOptions["pickInFrame"]>
  ) => {
    delegatingToFrame = true;
    box.hidden = true;
    label.hidden = true;
    bar.textContent = FRAME_PICKING_MESSAGE;
    unshield();
    frame.focus();

    const handOff = async () => {
      try {
        const outcome = await ask(frame);
        delegatingToFrame = false;

        if (listening.signal.aborted) {
          return;
        }

        if (outcome.kind === "picked") {
          pick(frame, { remote: outcome.id });
        } else if (outcome.kind === "up") {
          unshield = shieldFrames(shielded);
          bar.replaceChildren(...hintNodes());
          show(frame);
        } else if (outcome.kind === "silent") {
          unshield = shieldFrames(shielded);
          bar.replaceChildren(FRAME_SILENT_MESSAGE);
          show(frame);
        } else {
          cancel();
        }
      } catch {
        cancel();
      }
    };

    handOff().catch(reportError);
  };

  const move = (from: Element, step: Step) => {
    const frame = shielded.find((candidate) => candidate === from);

    if (step === "child" && frame && pickInFrame) {
      enterFrame(frame, pickInFrame);

      return;
    }

    const next = stepFrom(from, step);

    if (
      nested &&
      step === "parent" &&
      (next === undefined || next === document.documentElement)
    ) {
      leaveUp();
    } else if (next) {
      show(next);
    }
  };

  const onKey = (event: KeyboardEvent) => {
    const step = stepForKey(event.key);

    if (
      (delegatingToFrame && event.key !== "Escape") ||
      (!step && event.key !== "Enter" && event.key !== "Escape")
    ) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    if (event.key === "Escape") {
      cancel();
    } else if (isWholeSiteShortcut(event, apple)) {
      if (!nested) {
        pick(document.documentElement, { site: true });
      }
    } else if (isWholePageShortcut(event, apple)) {
      pick(document.documentElement);
    } else if (target && event.key === "Enter") {
      pick(target);
    } else if (target && step) {
      move(target, step);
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
        if (delegatingToFrame) {
          return;
        }

        const el = hoverTarget(
          win,
          event.clientX,
          event.clientY,
          target?.ownerDocument ?? document,
          shielded
        );

        if (el && el !== target) {
          show(el);
        }
      },
      passive
    );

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

        if (target && !delegatingToFrame) {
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

  const first = nested
    ? stepFrom(document.documentElement, "child")
    : undefined;

  if (first) {
    show(first);
  }

  return await promise;
};

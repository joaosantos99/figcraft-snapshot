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
} from "@/src/picker/messages";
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
  /**
   * When the pick was made inside another site's iframe (`element`), the request id its layers
   * come back under, from the extension's script in that frame.
   */
  readonly remote?: string;
  /** Take the overlay down. */
  readonly close: () => void;
  /** Show `message` in the bar while the capture runs. */
  readonly status: (message: string) => void;
  /** Show `message` in the bar, then take the overlay down. */
  readonly notify: (message: string) => void;
  /** Show `message` with the extension page at `url` (a button) in the bar, until `notify`. */
  readonly offer: (message: string, url: string) => void;
}

/** How picking inside another site's iframe ended, as its frame tells it. */
export type FramePickOutcome =
  | { readonly kind: "picked"; readonly id: string }
  | { readonly kind: "up" }
  | { readonly kind: "escape" }
  /** No script of ours answered in the frame: nothing could be picked inside it. */
  | { readonly kind: "silent" };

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
  ctx: ContentScriptContext,
  { nested = false, pickInFrame }: PickerOptions = {}
): Promise<PickerResult> => {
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

  // Other sites' iframes would take the pointer and keys away from the picker.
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
    // Above the box, or inside its top edge when the box starts at the top of the viewport.
    label.style.transform = rect.top > 24 ? "translateY(-100%)" : "none";
    label.textContent = describeElement(el, rect);
    box.hidden = false;
    label.hidden = false;
  };

  const { promise, resolve } = Promise.withResolvers<PickerResult>();
  /** While another site's iframe picks, its frame has the pointer and keys. */
  let delegating = false;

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

  const pick = (element: Element, remote?: string) => {
    stopListening();
    box.hidden = true;
    label.hidden = true;
    bar.replaceChildren();
    resolve({
      element,
      ...(remote === undefined ? {} : { remote }),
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
        }, OFFER_MS);
      },
    });
  };

  const options = { capture: true, signal: listening.signal } as const;
  const passive = { ...options, passive: true } as const;

  /** Hand picking to the extension's script in another site's iframe, until it answers. */
  const enterFrame = (
    frame: HTMLIFrameElement,
    ask: NonNullable<PickerOptions["pickInFrame"]>
  ) => {
    delegating = true;
    box.hidden = true;
    label.hidden = true;
    bar.textContent = FRAME_PICKING_MESSAGE;
    unshield();
    frame.focus();
    const handOff = async () => {
      try {
        const outcome = await ask(frame);
        delegating = false;
        if (outcome.kind === "picked") {
          pick(frame, outcome.id);
        } else if (outcome.kind === "up") {
          unshield = shieldFrames(shielded);
          bar.replaceChildren(...hintNodes());
          show(frame);
        } else if (outcome.kind === "silent") {
          // The frame has no script of ours in it, even after the injection that asking ran:
          // back out rather than wait for an answer that never comes.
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

  /** ↑ ↓ ← →: move the pick; ↓ into another site's iframe hands picking to it. */
  const move = (
    from: Element,
    step: NonNullable<(typeof STEP_KEYS)[string]>
  ) => {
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
    const step = STEP_KEYS[event.key];
    if (
      delegating ||
      (!step && event.key !== "Enter" && event.key !== "Escape")
    ) {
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
        if (delegating) {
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
        if (target && !delegating) {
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
  // Stepped into from the page around with ↓: start on the page's first element, as for a
  // same-site iframe, so the keys work before the pointer moves.
  const first = nested
    ? stepFrom(document.documentElement, "child")
    : undefined;
  if (first) {
    show(first);
  }

  return await promise;
};

import type { ContentScriptContext } from "wxt/utils/content-script-context";

import { openPicker } from "@/entrypoints/picker.content/picker";
import type { Picked } from "@/entrypoints/picker.content/picker";
import { isIframe } from "@/src/capture/dom";
import { revealPage } from "@/src/capture/reveal";
import { OTHER_SITE_FRAME, layerName } from "@/src/capture/walk";
import { writeFigToClipboard } from "@/src/clipboard/write";
import { buildFig, buildFigFromPage } from "@/src/fig/build";
import {
  canReadFrames,
  frameReader,
  framesAllowed,
  pickInFrame,
  pickedPage,
} from "@/src/frames/read";
import {
  ALLOWED_MESSAGE,
  OTHER_SITES_OFFER,
  REVEALING_MESSAGE,
  copiedMessage,
  failedMessage,
} from "@/src/picker/messages";
import { isWholePage } from "@/src/picker/target";

const OPEN: unique symbol = Symbol.for("figcraft-snapshot.picker-open");

/** Every injection runs in the same isolated world, so they share this flag. */
type Scope = typeof globalThis & { [OPEN]?: boolean };

/**
 * Capture `element` as a `.fig` and put it on the clipboard for FigCraft. The whole page is
 * scrolled through first, so what only shows on scroll is there. The clipboard write starts at
 * once, while the key or click still counts as a gesture; the file fills it in when it is ready.
 */
const copy = async (element: Element, whole: boolean) => {
  const reader = frameReader();
  const fig = (whole ? revealPage(window) : Promise.resolve()).then(
    async () => await buildFig(element, layerName(element), await reader)
  );
  await writeFigToClipboard(fig.then(({ bytes }) => bytes));
  const { warnings } = await fig;
  return { warnings, readsFrames: (await reader) !== undefined };
};

/** Copy what was picked inside another site's iframe, from the layers its frame sends back. */
const copyFromFrame = async ({ element, notify }: Picked, id: string) => {
  const fig = pickedPage(id).then(async (page) => {
    if (typeof page === "string") {
      throw new TypeError(page);
    }
    return await buildFigFromPage(page, layerName(element));
  });
  try {
    await writeFigToClipboard(fig.then(({ bytes }) => bytes));
    const { warnings } = await fig;
    notify(copiedMessage(warnings, navigator.userAgent));
  } catch (error) {
    notify(failedMessage(error));
  }
};

/**
 * Copy the picked element. When that left out iframes from other sites only because the
 * extension may not read them, offer to allow it, and copy again once allowed.
 */
const capture = async (picked: Picked) => {
  const { element, notify, status, offer } = picked;
  if (picked.remote !== undefined) {
    await copyFromFrame(picked, picked.remote);
    return;
  }
  const whole = isWholePage(element);
  // An iframe is scrolled through like a whole page when it scrolls, to capture all of it.
  if (whole || isIframe(element)) {
    status(REVEALING_MESSAGE);
  }
  try {
    const { warnings, readsFrames } = await copy(element, whole);
    if (readsFrames || !warnings.includes(OTHER_SITE_FRAME)) {
      notify(copiedMessage(warnings, navigator.userAgent));
      return;
    }
    offer(OTHER_SITES_OFFER, browser.runtime.getURL("/allow.html"));
    await framesAllowed();
    // The click on Allow happened in its extension page, which still holds the
    // focus and its place in the bar: back to the page before the clipboard
    // write, which needs the page focused.
    status(ALLOWED_MESSAGE);
    window.focus();
    const again = await copy(element, false);
    notify(copiedMessage(again.warnings, navigator.userAgent));
  } catch (error) {
    notify(failedMessage(error));
  }
};

const pickAndCapture = async (ctx: ContentScriptContext, scope: Scope) => {
  scope[OPEN] = true;
  // Picking inside other sites' iframes needs the extension's script in them.
  const picked = await openPicker(
    ctx,
    (await canReadFrames()) ? { pickInFrame } : {}
  );
  scope[OPEN] = false;
  if (picked !== undefined && picked !== "up") {
    await capture(picked);
  }
};

// Injected by the background on the action click or the shortcut, never on page load.
export default defineContentScript({
  registration: "runtime",
  main(ctx) {
    const scope = globalThis as Scope;
    // Injecting again while the picker is open closes it: creating this context already
    // invalidated the previous one, which took its overlay and listeners down.
    if (scope[OPEN] === true) {
      scope[OPEN] = false;
      return;
    }
    // Not awaited: `executeScript` waits for what `main` returns, and the picker stays open until
    // the user picks.
    pickAndCapture(ctx, scope).catch(reportError);
  },
});

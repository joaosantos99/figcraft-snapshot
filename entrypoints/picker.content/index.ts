import type { ContentScriptContext } from "wxt/utils/content-script-context";

import { openPicker } from "@/entrypoints/picker.content/picker";
import type { Picked } from "@/entrypoints/picker.content/picker";
import { isIframe } from "@/src/capture/dom";
import { revealPage } from "@/src/capture/reveal";
import { OTHER_SITE_FRAME, layerName } from "@/src/capture/walk";
import { writeFigToClipboard } from "@/src/clipboard/write";
import { buildFig, buildFigFromPage, buildFigFromPages } from "@/src/fig/build";
import { isReason } from "@/src/frames/protocol";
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
  crawlingMessage,
  failedMessage,
  pressToCopyMessage,
  siteCopiedMessage,
} from "@/src/picker/messages";
import { isWholePage } from "@/src/picker/target";
import { crawlSite } from "@/src/site/crawl";

const OPEN: unique symbol = Symbol.for("figcraft-snapshot.picker-open");

type Scope = typeof globalThis & { [OPEN]?: boolean };

const copy = async (element: Element, whole: boolean) => {
  const reader = frameReader();

  const fig = (whole ? revealPage(window) : Promise.resolve()).then(
    async () => await buildFig(element, layerName(element), await reader)
  );

  await writeFigToClipboard(fig.then(({ bytes }) => bytes));
  const { warnings } = await fig;

  return { warnings, readsFrames: (await reader) !== undefined };
};

const copyFromFrame = async ({ element, notify }: Picked, id: string) => {
  const fig = pickedPage(id).then(async (page) => {
    if (isReason(page)) {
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

const stopOnEscape = (stop: AbortController, until: AbortSignal) => {
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        stop.abort();
      }
    },
    { capture: true, signal: until }
  );
};

const copySite = async ({ notify, status, waitForEnter }: Picked) => {
  const stop = new AbortController();
  const done = new AbortController();
  stopOnEscape(stop, done.signal);

  const site = frameReader().then(
    async (readFrame) =>
      await crawlSite(window, {
        ...(readFrame && { readFrame }),
        signal: stop.signal,
        progress: ({ page, known, path }) => {
          status(crawlingMessage(page, known, path));
        },
      })
  );

  const fig = site.then(async ({ pages, warnings }) => ({
    pages: pages.length,
    ...(await buildFigFromPages(
      pages,
      warnings,
      layerName(document.documentElement)
    )),
  }));

  try {
    const copied = await writeFigToClipboard(fig.then(({ bytes }) => bytes))
      .then(() => true)
      .catch(() => false);

    const { pages, bytes, warnings } = await fig;
    done.abort();

    if (!copied) {
      if (!(await waitForEnter(pressToCopyMessage(pages)))) {
        return;
      }

      await writeFigToClipboard(Promise.resolve(bytes));
    }

    notify(siteCopiedMessage(pages, warnings, navigator.userAgent));
  } catch (error) {
    notify(failedMessage(error));
  } finally {
    done.abort();
  }
};

const capture = async (picked: Picked) => {
  const { element, notify, status, offer } = picked;

  if (picked.site) {
    await copySite(picked);

    return;
  }

  if (picked.remote !== undefined) {
    await copyFromFrame(picked, picked.remote);

    return;
  }

  const whole = isWholePage(element);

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

  const picked = await openPicker(
    ctx,
    (await canReadFrames()) ? { pickInFrame } : {}
  );

  scope[OPEN] = false;

  if (picked !== undefined && picked !== "up") {
    await capture(picked);
  }
};

/**
 * The picker, injected by the background on the action click or the shortcut, never on page
 * load. Every injection runs in the same isolated world, so they share the open flag: injecting
 * again while the picker is open closes it, since creating this context already invalidated the
 * previous one, which took its overlay and listeners down.
 *
 * What is picked is captured as a `.fig` and put on the clipboard for FigCraft. A whole page, or
 * an iframe that scrolls, is scrolled through first, so what only shows on scroll is there. The
 * clipboard write starts at once, while the key or click still counts as a gesture; the file
 * fills it in when it is ready. A pick inside another site's iframe is copied from the layers its
 * frame sends back. When a copy left out iframes from other sites only because the extension may
 * not read them, the bar offers to allow it, and copies again once allowed, after focusing the
 * page again: the click on Allow left the focus in its extension page, and the clipboard write
 * needs the page focused.
 *
 * ⌘⇧↵ copies the whole site instead: this page, then each same-origin page it links to, loaded
 * on a stage over it, captured, and laid side by side in one `.fig`. Esc stops it and keeps what
 * it has. The clipboard write starts on the keypress like any copy; if the clipboard refuses it
 * by the time the crawl ends, Enter copies it then.
 */
export default defineContentScript({
  registration: "runtime",
  main(ctx) {
    // SAFETY: Scope only adds an optional flag to globalThis, which nothing but this script sets.
    const scope = globalThis as Scope;

    if (scope[OPEN] === true) {
      scope[OPEN] = false;

      return;
    }

    // WARNING: never await the picker here: `executeScript` waits for what `main` returns.
    pickAndCapture(ctx, scope).catch(reportError);
  },
});

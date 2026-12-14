import type { ContentScriptContext } from "wxt/utils/content-script-context";

import { mountDebugPanel } from "@/entrypoints/picker.content/debug-panel";
import {
  openPicker,
  UNANSWERED_OFFER_MS,
} from "@/entrypoints/picker.content/picker";
import type { Picked } from "@/entrypoints/picker.content/picker";
import { canvasAppAt } from "@/src/canvas/apps";
import { buildFigFromCanvas } from "@/src/canvas/capture";
import { isFigmaCopy } from "@/src/canvas/figma";
import type { CanvasMessage } from "@/src/canvas/protocol";
import { isIframe } from "@/src/capture/dom";
import { revealPage } from "@/src/capture/reveal";
import { OTHER_SITE_FRAME, layerName } from "@/src/capture/walk";
import type { FigWrite } from "@/src/clipboard/write";
import { DEBUG, debugError, debugStep, debugWarn } from "@/src/debug/debug";
import { formatBytes } from "@/src/debug/log";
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
  canvasCopiedMessage,
  REVEALING_MESSAGE,
  copiedMessage,
  crawlingMessage,
  failedMessage,
  figmaCopiedMessage,
  pressToCopyMessage,
  siteCopiedMessage,
} from "@/src/picker/messages";
import { isWholePage } from "@/src/picker/target";
import { crawlSite } from "@/src/site/crawl";

const OPEN: unique symbol = Symbol.for("figcraft-snapshot.picker-open");

type Scope = typeof globalThis & { [OPEN]?: boolean };

const debugBuilt = ({
  bytes,
  warnings,
}: {
  readonly bytes: Uint8Array;
  readonly warnings: readonly string[];
}) => {
  debugStep("built the .fig", formatBytes(bytes.length));

  for (const warning of warnings) {
    debugWarn("left out", warning);
  }
};

const copy = async (element: Element, whole: boolean, write: FigWrite) => {
  const reader = frameReader();

  const fig = (whole ? revealPage(window) : Promise.resolve()).then(
    async () => {
      if (whole) {
        debugStep("page revealed");
      }

      const readFrame = await reader;
      debugStep(
        "other sites' iframes",
        readFrame === undefined
          ? "no access: left out"
          : "read through their frames"
      );
      const built = await buildFig(element, layerName(element), readFrame);
      debugBuilt(built);

      return built;
    }
  );

  const [{ warnings }] = await Promise.all([
    fig,
    write(fig.then(({ bytes }) => bytes)),
  ]);

  return { warnings, readsFrames: (await reader) !== undefined };
};

const copyFromFrame = async (
  { element, notify, write }: Picked,
  id: string
) => {
  const fig = pickedPage(id).then(async (page) => {
    if (isReason(page)) {
      throw new TypeError(page);
    }

    const built = await buildFigFromPage(page, layerName(element));
    debugBuilt(built);

    return built;
  });

  try {
    const [{ warnings }] = await Promise.all([
      fig,
      write(fig.then(({ bytes }) => bytes)),
    ]);

    notify(copiedMessage(warnings, navigator.userAgent));
  } catch (error) {
    debugError("copy from the iframe failed", error);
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

const copySite = async ({ notify, status, waitForEnter, write }: Picked) => {
  const stop = new AbortController();
  const done = new AbortController();
  stopOnEscape(stop, done.signal);

  const site = frameReader().then(
    async (readFrame) =>
      await crawlSite(window, {
        ...(readFrame && { readFrame }),
        signal: stop.signal,
        progress: ({ page, known, path }) => {
          debugStep(`page ${String(page)} of ${String(known)}`, path);
          status(crawlingMessage(page, known, path));
        },
      })
  );

  const fig = site.then(async ({ pages, warnings }) => {
    const built = await buildFigFromPages(
      pages,
      warnings,
      layerName(document.documentElement)
    );

    debugBuilt(built);

    return { pages: pages.length, ...built };
  });

  try {
    const copied = await write(fig.then(({ bytes }) => bytes))
      .then(() => true)
      .catch(() => false);

    const { pages, bytes, warnings } = await fig;
    done.abort();

    if (!copied) {
      debugWarn("the clipboard refused the write: waiting for Enter");
      const writeOnEnter = await waitForEnter(pressToCopyMessage(pages));

      if (writeOnEnter === undefined) {
        return;
      }

      await writeOnEnter(Promise.resolve(bytes));
    }

    notify(siteCopiedMessage(pages, warnings, navigator.userAgent));
  } catch (error) {
    debugError("site copy failed", error);
    notify(failedMessage(error));
  } finally {
    done.abort();
  }
};

const copyFigmaPage = async ({ notify }: Picked) => {
  const ask: CanvasMessage = { type: "copy-figma-page" };

  const answer: unknown = await browser.runtime
    .sendMessage(ask)
    .catch(() => "no-api");

  const copied = isFigmaCopy(answer) ? answer : "no-api";

  debugStep("Figma's copy", copied);
  notify(figmaCopiedMessage(copied, navigator.userAgent));
};

const copyCanvasFrames = async ({ element, notify, write }: Picked) => {
  const fig = frameReader().then(async (readFrame) => {
    const built = await buildFigFromCanvas(element, readFrame);
    debugBuilt(built);

    return built;
  });

  try {
    const [{ warnings, frames }] = await Promise.all([
      fig,
      write(fig.then(({ bytes }) => bytes)),
    ]);

    notify(canvasCopiedMessage(frames, warnings, navigator.userAgent));
  } catch (error) {
    debugError("canvas copy failed", error);
    notify(failedMessage(error));
  }
};

const capture = async (picked: Picked) => {
  const { element, notify, status, offer, write } = picked;

  if (picked.canvas === "figma") {
    await copyFigmaPage(picked);

    return;
  }

  if (picked.canvas === "paper") {
    await copyCanvasFrames(picked);

    return;
  }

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
    const { warnings, readsFrames } = await copy(element, whole, write);

    if (readsFrames || !warnings.includes(OTHER_SITE_FRAME)) {
      notify(copiedMessage(warnings, navigator.userAgent));

      return;
    }

    offer(OTHER_SITES_OFFER, browser.runtime.getURL("/allow.html"));
    debugStep("offered to allow other sites' iframes");

    if (!(await framesAllowed(UNANSWERED_OFFER_MS))) {
      notify(copiedMessage(warnings, navigator.userAgent));

      return;
    }

    debugStep("other sites allowed: copying again");
    status(ALLOWED_MESSAGE);
    window.focus();
    const again = await copy(element, false, write);
    notify(copiedMessage(again.warnings, navigator.userAgent));
  } catch (error) {
    debugError("copy failed", error);
    notify(failedMessage(error));
  }
};

const pickAndCapture = async (ctx: ContentScriptContext, scope: Scope) => {
  scope[OPEN] = true;
  const panel = DEBUG ? await mountDebugPanel(ctx) : undefined;

  const canvas = canvasAppAt(new URL(location.href));

  const picked = await openPicker(ctx, {
    ...((await canReadFrames()) && { pickInFrame }),
    ...(canvas !== null && { canvas }),
  });

  scope[OPEN] = false;
  panel?.live();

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
 *
 * On Figma and Paper the bar first offers the whole canvas. Figma draws it with WebGL, so there is
 * nothing to read: the background runs Figma's own copy of the page, whose clipboard FigCraft
 * pastes. Paper draws HTML: every frame beside the one hovered is captured and placed as it sits.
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

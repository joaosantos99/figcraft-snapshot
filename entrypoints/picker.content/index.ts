import type { ContentScriptContext } from "wxt/utils/content-script-context";

import { openPicker } from "@/entrypoints/picker.content/picker";
import type { Picked } from "@/entrypoints/picker.content/picker";
import { revealPage } from "@/src/capture/reveal";
import { layerName } from "@/src/capture/walk";
import { writeFigToClipboard } from "@/src/clipboard/write";
import { buildFig } from "@/src/fig/build";
import {
  REVEALING_MESSAGE,
  copiedMessage,
  failedMessage,
} from "@/src/picker/messages";
import { isWholePage } from "@/src/picker/target";

const OPEN: unique symbol = Symbol.for("figcraft-snapshot.picker-open");

/** Every injection runs in the same isolated world, so they share this flag. */
type Scope = typeof globalThis & { [OPEN]?: boolean };

/**
 * Capture the picked element as a `.fig` and put it on the clipboard for FigCraft. The whole page
 * is scrolled through first, so what only shows on scroll is there. The clipboard write starts at
 * once, while the key or click still counts as a gesture; the file fills it in when it is ready.
 */
const capture = async ({ element, notify, status }: Picked) => {
  const whole = isWholePage(element);
  if (whole) {
    status(REVEALING_MESSAGE);
  }
  const fig = (whole ? revealPage(window) : Promise.resolve()).then(
    async () => await buildFig(element, layerName(element))
  );
  try {
    await writeFigToClipboard(fig.then(({ bytes }) => bytes));
    const { warnings } = await fig;
    notify(copiedMessage(warnings, navigator.userAgent));
  } catch (error) {
    notify(failedMessage(error));
  }
};

const pickAndCapture = async (ctx: ContentScriptContext, scope: Scope) => {
  scope[OPEN] = true;
  const picked = await openPicker(ctx);
  scope[OPEN] = false;
  if (picked) {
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

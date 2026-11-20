import { captureFramePage } from "@/src/capture/walk";
import { isFrameRequest } from "@/src/frames/protocol";
import { frameReader, send } from "@/src/frames/read";
import { toWire } from "@/src/frames/wire";

const READY: unique symbol = Symbol.for("figcraft-snapshot.frame-ready");

/** Every injection runs in the same isolated world, so they share this flag. */
type Scope = typeof globalThis & { [READY]?: boolean };

/**
 * Injected into iframes, once the extension may read other sites' pages, so the page embedding an
 * iframe can get its layers. It only answers requests from its parent window, and sends the layers
 * to the extension's background, never to the page.
 */
export default defineContentScript({
  registration: "runtime",
  main() {
    const scope = globalThis as Scope;
    if (scope[READY] === true || window.parent === window) {
      return;
    }
    scope[READY] = true;
    window.addEventListener("message", (event) => {
      if (event.source !== window.parent || !isFrameRequest(event.data)) {
        return;
      }
      const { id } = event.data;
      const answer = async () => {
        // Iframes inside this page are read the same way, through their own scripts.
        const page = await captureFramePage(document, await frameReader());
        await send({ type: "frame-page", id, page: page && toWire(page) });
      };
      answer().catch(async () => {
        await send({ type: "frame-page", id, page: null });
      });
    });
  },
});

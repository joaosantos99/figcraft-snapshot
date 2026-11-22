import { openPicker } from "@/entrypoints/picker.content/picker";
import type { PickerResult } from "@/entrypoints/picker.content/picker";
import { revealPage, scrolledTo } from "@/src/capture/reveal";
import { captureElement, captureFramePage } from "@/src/capture/walk";
import type { FramePage } from "@/src/capture/walk";
import { isFrameRequest } from "@/src/frames/protocol";
import type { FrameRequest } from "@/src/frames/protocol";
import { frameReader, pickInFrame, pickedPage, send } from "@/src/frames/read";
import { toWire } from "@/src/frames/wire";

const READY: unique symbol = Symbol.for("figcraft-snapshot.frame-ready");

/** Every injection runs in the same isolated world, so they share this flag. */
type Scope = typeof globalThis & { [READY]?: boolean };

/** Send this frame's answer to `request`: its layers, or why it has none. */
const answer = async ({ id, to }: FrameRequest, page: FramePage | string) => {
  await send({
    type: "frame-page",
    id,
    to,
    page: typeof page === "string" ? page : toWire(page),
  });
};

/** Why this frame has no layers to send, after `error`. */
const failure = (error: unknown): string =>
  `an iframe from another site couldn't be captured (${error instanceof Error ? error.message : String(error)})`;

/** The layers of what was picked here: an element of this page, or one picked further in. */
const pickedLayers = async (
  picked: Exclude<PickerResult, "up" | undefined>
) => {
  if (picked.remote !== undefined) {
    return await pickedPage(picked.remote);
  }
  const { root, images, warnings } = await captureElement(
    picked.element,
    await frameReader()
  );
  return {
    root,
    content: { w: root.w, h: root.h },
    images: [...images.values()],
    warnings,
  };
};

/** Capture this frame's whole page for request `id`. */
const capture = async (request: FrameRequest) => {
  const { id, to } = request;
  // Said at once, so the page around gives this frame time for a heavy page.
  await send({ type: "frame-started", id, to });
  // A frame that scrolls is revealed like a whole page, so what only shows on its own scroll
  // is there; then the whole content is captured from its top, however far it was scrolled,
  // and the scroll goes back where the user had it.
  const scroller = document.scrollingElement ?? document.documentElement;
  if (scroller.scrollHeight > innerHeight) {
    await revealPage(window);
  }
  const back = scrolledTo(window, 0, 0);
  // Iframes inside this page are read the same way, through their own scripts.
  const page = await captureFramePage(document, await frameReader());
  back();
  await answer(request, page ?? "an iframe from another site showed nothing");
};

/**
 * Injected into iframes, once the extension may read other sites' pages. The page around the
 * iframe asks it to capture its whole page, or to let the user pick in it. It only answers its
 * parent window, and sends layers to the extension's background, never to the page.
 */
export default defineContentScript({
  registration: "runtime",
  main(ctx) {
    const scope = globalThis as Scope;
    if (scope[READY] === true || window.parent === window) {
      return;
    }
    scope[READY] = true;

    const pick = async (request: FrameRequest) => {
      const { id, to } = request;
      // Said at once, so the page around knows this frame's picker is opening, and gives up
      // on a frame that says nothing: it has no script of ours in it.
      await send({ type: "frame-started", id, to });
      const picked = await openPicker(ctx, { nested: true, pickInFrame });
      if (picked === "up" || picked === undefined) {
        await send({
          type: "frame-pick-ended",
          id,
          to,
          how: picked === "up" ? "up" : "escape",
        });
        return;
      }
      // Said at once, so the page around starts its clipboard write while the click still counts.
      await send({ type: "frame-picked", id, to });
      picked.close();
      await answer(request, await pickedLayers(picked));
    };

    const handle = async (request: FrameRequest) => {
      try {
        await (request.kind === "pick" ? pick(request) : capture(request));
      } catch (error) {
        await answer(request, failure(error));
      }
    };

    window.addEventListener("message", (event) => {
      if (event.source !== window.parent || !isFrameRequest(event.data)) {
        return;
      }
      handle(event.data).catch(reportError);
    });
  },
});

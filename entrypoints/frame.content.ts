import { openPicker } from "@/entrypoints/picker.content/picker";
import type { PickerResult } from "@/entrypoints/picker.content/picker";
import { revealPage, scrolledTo } from "@/src/capture/reveal";
import { captureElement, captureFramePage } from "@/src/capture/walk";
import type { FramePage } from "@/src/capture/walk";
import { isFrameRequest, isReason } from "@/src/frames/protocol";
import type { FrameRequest } from "@/src/frames/protocol";
import { frameReader, pickInFrame, pickedPage, send } from "@/src/frames/read";
import { toWire } from "@/src/frames/wire";

const READY: unique symbol = Symbol.for("figcraft-snapshot.frame-ready");

type Scope = typeof globalThis & { [READY]?: boolean };

const answer = async ({ id, to }: FrameRequest, page: FramePage | string) => {
  await send({
    type: "frame-page",
    id,
    to,
    page: isReason(page) ? page : toWire(page),
  });
};

const failure = (cause: unknown) =>
  `an iframe from another site couldn't be captured (${cause instanceof Error ? cause.message : String(cause)})`;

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

  const page: FramePage = {
    root,
    content: { w: root.w, h: root.h },
    images: [...images.values()],
    warnings,
  };

  return page;
};

const capture = async (request: FrameRequest) => {
  const { id, to } = request;
  await send({ type: "frame-started", id, to });
  const scroller = document.scrollingElement ?? document.documentElement;

  if (scroller.scrollHeight > innerHeight) {
    await revealPage(window);
  }

  const back = scrolledTo(window, 0, 0);
  const page = await captureFramePage(document, await frameReader());
  back();
  await answer(request, page ?? "an iframe from another site showed nothing");
};

/**
 * Injected into iframes, once the extension may read other sites' pages. The page around the
 * iframe asks it to capture its whole page, or to let the user pick in it. It only answers its
 * parent window, and sends layers to the extension's background, never to the page. The parent
 * page's own scripts can post to it too, so it acts only on a request the extension's script there
 * made, as that script confirms through the background (`frame-claim`), once per request. Every
 * injection runs in the same isolated world, so they share the ready flag.
 *
 * Either way the frame first says it started, at once: the page around gives a frame that did
 * time for a heavy page, and gives up on one that says nothing, which has no script of ours in
 * it. A pick is announced as soon as it is made, so the page around starts its clipboard write
 * while the click still counts, and its layers follow.
 *
 * A frame that scrolls is revealed like a whole page, so what only shows on its own scroll is
 * there; then the whole content is captured from its top, however far it was scrolled, and the
 * scroll goes back where the user had it. Iframes inside this page are read the same way,
 * through their own scripts.
 */
export default defineContentScript({
  registration: "runtime",
  main(ctx) {
    // SAFETY: Scope only adds an optional flag to globalThis, which nothing but this script sets.
    const scope = globalThis as Scope;

    if (scope[READY] === true || window.parent === window) {
      return;
    }

    scope[READY] = true;

    const pick = async (request: FrameRequest) => {
      const { id, to } = request;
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

      await send({ type: "frame-picked", id, to });
      picked.close();
      await answer(request, await pickedLayers(picked));
    };

    const handle = async (request: FrameRequest) => {
      if (
        (await send({
          type: "frame-claim",
          id: request.id,
          to: request.to,
        })) !== true
      ) {
        return;
      }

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

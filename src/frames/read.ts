import { browser } from "wxt/browser";

import type { FramePickOutcome } from "@/entrypoints/picker.content/picker";
import type { FramePage, ReadFrame } from "@/src/capture/walk";
import { FRAME_REQUEST, isFrameMessage, randomId } from "@/src/frames/protocol";
import type { FrameMessage, FrameRequest } from "@/src/frames/protocol";
import { fromWire } from "@/src/frames/wire";

/** How long a frame may take to say it got a request: no answer means no script of ours in it. */
const START_TIMEOUT_MS = 5000;
/** How long a frame's layers may take, its images and a whole page's included. */
const FRAME_TIMEOUT_MS = 60_000;

/** Why another site's iframe was left out, when it doesn't answer. */
export const FRAME_SILENT =
  "iframes from other sites that didn't answer were left out";
export const FRAME_SLOW = `iframes from other sites that took over ${FRAME_TIMEOUT_MS / 1000} s were left out`;

/** Frames that got a request, by request id. */
const started = new Map<string, () => void>();
/** The pages frames are capturing, by request id. */
const pages = new Map<string, (page: FramePage | string) => void>();
/** Picking in frames, by request id. */
const picking = new Map<string, (outcome: FramePickOutcome) => void>();
/** The layers of picks made in frames, by request id. */
const picked = new Map<string, Promise<FramePage | string>>();
let listening = false;

const listen = () => {
  if (listening) {
    return;
  }
  listening = true;
  browser.runtime.onMessage.addListener((message: unknown) => {
    if (!isFrameMessage(message)) {
      return;
    }
    if (message.type === "frame-started") {
      started.get(message.id)?.();
      started.delete(message.id);
    } else if (message.type === "frame-page") {
      pages.get(message.id)?.(
        typeof message.page === "string" ? message.page : fromWire(message.page)
      );
      pages.delete(message.id);
    } else if (message.type === "frame-picked") {
      picking.get(message.id)?.({ kind: "picked", id: message.id });
      picking.delete(message.id);
    } else if (message.type === "frame-pick-ended") {
      picking.get(message.id)?.({ kind: message.how });
      picking.delete(message.id);
    }
  });
};

/** Ask the background something, typed as a frame message. */
export const send = async (message: FrameMessage): Promise<unknown> =>
  await browser.runtime.sendMessage(message);

/** Whether the extension may read other sites' iframes. */
export const canReadFrames = async (): Promise<boolean> =>
  (await send({ type: "can-read-frames" })) === true;

/** The page answering request `id`, or `FRAME_SLOW` when none comes in time. */
// Async, but the waiter is registered before its first await, as soon as it is called.
const awaitPage = async (id: string): Promise<FramePage | string> => {
  const { promise, resolve } = Promise.withResolvers<FramePage | string>();
  pages.set(id, resolve);
  setTimeout(() => {
    pages.delete(id);
    resolve(FRAME_SLOW);
  }, FRAME_TIMEOUT_MS);
  return await promise;
};

/** Whether a frame says it got request `id` in time. Registered as soon as it is called. */
const awaitStart = async (id: string): Promise<boolean> => {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  started.set(id, () => {
    resolve(true);
  });
  setTimeout(() => {
    started.delete(id);
    resolve(false);
  }, START_TIMEOUT_MS);
  return await promise;
};

let ownFrameId: Promise<unknown> | undefined;

/** Post request `id` to `frame`, naming this frame for the answers. */
const ask = async (
  frame: HTMLIFrameElement,
  kind: FrameRequest["kind"],
  id: string
) => {
  listen();
  // The same for as long as this page is in its frame.
  ownFrameId ??= send({ type: "own-frame-id" });
  const to = await ownFrameId;
  if (typeof to !== "number") {
    throw new TypeError("this frame has no id");
  }
  const request: FrameRequest = { source: FRAME_REQUEST, kind, id, to };
  frame.contentWindow?.postMessage(request, "*");
};

/**
 * Read the page in an iframe from another site through the extension's script in it. `undefined`
 * when the extension may not read other sites' iframes, so the capture says they were left out.
 * A frame gets long enough for a heavy page once it says it got the request; one that says
 * nothing has no script of ours, and is left out at once.
 */
export const frameReader = async (): Promise<ReadFrame | undefined> => {
  // Iframes added since the picker opened get the script now.
  if ((await send({ type: "read-frames" })) !== true) {
    return undefined;
  }
  return async (frame) => {
    const id = randomId();
    const start = awaitStart(id);
    const page = awaitPage(id);
    await ask(frame, "capture", id);
    return (await start) ? await page : FRAME_SILENT;
  };
};

/**
 * Let the user pick inside another site's iframe, with the picker the extension's script runs
 * there. The layers of what they pick come later, from `pickedPage`. A frame that never says
 * it got the request has no script of ours in it, and answers `silent`: nothing to pick in.
 */
export const pickInFrame = async (
  frame: HTMLIFrameElement
): Promise<FramePickOutcome> => {
  // Iframes added since the picker opened get the script now, like a copy's capture does.
  if ((await send({ type: "read-frames" })) !== true) {
    return { kind: "silent" };
  }
  const id = randomId();
  const { promise, resolve } = Promise.withResolvers<FramePickOutcome>();
  picking.set(id, resolve);
  const start = awaitStart(id);
  // Waiting for the layers starts now, so they can't arrive before anyone listens.
  picked.set(id, awaitPage(id));
  await ask(frame, "pick", id);
  if (!(await start)) {
    picking.delete(id);
    picked.delete(id);
    return { kind: "silent" };
  }
  return await promise;
};

/** The layers of the pick made in a frame under request `id`, or why there are none. */
export const pickedPage = async (id: string): Promise<FramePage | string> => {
  const page = picked.get(id) ?? Promise.resolve(FRAME_SILENT);
  picked.delete(id);
  return await page;
};

/** Resolves once the user allowed reading other sites' iframes and the frames are set up. */
export const framesAllowed = async (): Promise<void> => {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  const onMessage = (message: unknown) => {
    if (isFrameMessage(message) && message.type === "frames-allowed") {
      browser.runtime.onMessage.removeListener(onMessage);
      resolve(undefined);
    }
  };
  browser.runtime.onMessage.addListener(onMessage);
  await promise;
};

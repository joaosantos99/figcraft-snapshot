import { browser } from "wxt/browser";

import type { FramePage, ReadFrame } from "@/src/capture/walk";
import { FRAME_REQUEST, isFrameMessage, randomId } from "@/src/frames/protocol";
import type { FrameMessage, FrameRequest } from "@/src/frames/protocol";
import { fromWire } from "@/src/frames/wire";

/** How long a frame may take to capture its page before it is left out. */
const FRAME_TIMEOUT_MS = 10_000;

const waiting = new Map<string, (page: FramePage | null) => void>();
let listening = false;

const listen = () => {
  if (listening) {
    return;
  }
  listening = true;
  browser.runtime.onMessage.addListener((message: unknown) => {
    if (isFrameMessage(message) && message.type === "frame-page") {
      waiting.get(message.id)?.(
        message.page === null ? null : fromWire(message.page)
      );
      waiting.delete(message.id);
    }
  });
};

/** Ask the background something, typed as a frame message. */
export const send = async (message: FrameMessage): Promise<unknown> =>
  await browser.runtime.sendMessage(message);

/**
 * Read the page in an iframe from another site through the extension's script in it. `undefined`
 * when the extension may not read other sites' iframes, so the capture says they were left out.
 */
export const frameReader = async (): Promise<ReadFrame | undefined> => {
  if ((await send({ type: "can-read-frames" })) !== true) {
    return undefined;
  }
  listen();
  return async (frame) => {
    const win = frame.contentWindow;
    if (!win) {
      return null;
    }
    const id = randomId();
    const { promise, resolve } = Promise.withResolvers<FramePage | null>();
    waiting.set(id, resolve);
    setTimeout(() => {
      waiting.delete(id);
      resolve(null);
    }, FRAME_TIMEOUT_MS);
    await send({ type: "expect-frame", id });
    const request: FrameRequest = { source: FRAME_REQUEST, id };
    win.postMessage(request, "*");
    return await promise;
  };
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

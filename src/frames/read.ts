import { browser } from "wxt/browser";

import type { FramePickOutcome } from "@/entrypoints/picker.content/picker";
import type { FramePage, ReadFrame } from "@/src/capture/walk";
import { debugStep, debugWarn } from "@/src/debug/debug";
import {
  FRAME_REQUEST,
  isFrameMessage,
  isReason,
  randomId,
} from "@/src/frames/protocol";
import type { FrameMessage, FrameRequest } from "@/src/frames/protocol";
import { fromWire } from "@/src/frames/wire";

const START_TIMEOUT_MS = 5000;

const FRAME_TIMEOUT_MS = 60_000;

/**
 * Why another site's iframe was left out, when it doesn't say it got the request within
 * `START_TIMEOUT_MS`: no answer means no script of ours in it.
 */
export const FRAME_SILENT =
  "iframes from other sites that didn't answer were left out";

/** Why another site's iframe was left out, when its layers, images and all, took too long. */
export const FRAME_SLOW = `iframes from other sites that took over ${FRAME_TIMEOUT_MS / 1000} s were left out`;

const startedByRequest = new Map<string, () => void>();

const pagesByRequest = new Map<string, (page: FramePage | string) => void>();

const pickingByRequest = new Map<string, (outcome: FramePickOutcome) => void>();

const pickedPagesByRequest = new Map<string, Promise<FramePage | string>>();

const madeRequests = new Set<string>();

let listening = false;

type MessageListener = Parameters<
  typeof browser.runtime.onMessage.addListener
>[0];

const onFrameAnswer: MessageListener = (message, _sender, sendResponse) => {
  if (!isFrameMessage(message)) {
    return;
  }

  if (message.type === "frame-claim") {
    sendResponse(madeRequests.delete(message.id));
  } else if (message.type === "frame-started") {
    startedByRequest.get(message.id)?.();
    startedByRequest.delete(message.id);
  } else if (message.type === "frame-page") {
    pagesByRequest.get(message.id)?.(
      isReason(message.page) ? message.page : fromWire(message.page)
    );
    pagesByRequest.delete(message.id);
    pickingByRequest.get(message.id)?.({ kind: "picked", id: message.id });
    pickingByRequest.delete(message.id);
  } else if (message.type === "frame-picked") {
    pickingByRequest.get(message.id)?.({ kind: "picked", id: message.id });
    pickingByRequest.delete(message.id);
  } else if (message.type === "frame-pick-ended") {
    pickingByRequest.get(message.id)?.({ kind: message.how });
    pickingByRequest.delete(message.id);
  }
};

const listen = () => {
  if (listening) {
    return;
  }

  listening = true;
  browser.runtime.onMessage.addListener(onFrameAnswer);
};

/**
 * Ask the background something, typed as a frame message.
 *
 * @param message - The message for the background.
 * @returns The background's reply, which each caller checks is what it expects.
 */
export const send = async (message: FrameMessage) => {
  const reply = await browser.runtime.sendMessage<FrameMessage, unknown>(
    message
  );

  return reply;
};

/**
 * Whether the extension may read other sites' iframes.
 *
 * @returns Whether the background says it may.
 */
export const canReadFrames = async () =>
  (await send({ type: "can-read-frames" })) === true;

const awaitPage = (id: string) => {
  const { promise, resolve } = Promise.withResolvers<FramePage | string>();
  pagesByRequest.set(id, resolve);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const expire = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
    }

    timer = setTimeout(() => {
      pagesByRequest.delete(id);
      resolve(FRAME_SLOW);
    }, FRAME_TIMEOUT_MS);
  };

  return { page: promise, expire };
};

const awaitStart = async (id: string) => {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  startedByRequest.set(id, () => {
    resolve(true);
  });
  setTimeout(() => {
    startedByRequest.delete(id);
    madeRequests.delete(id);
    resolve(false);
  }, START_TIMEOUT_MS);

  return await promise;
};

const isFrameId = (reply: unknown): reply is number =>
  typeof reply === "number";

let ownFrameId: Promise<unknown> | undefined;

const ownId = async () => {
  try {
    return await send({ type: "own-frame-id" });
  } catch {
    ownFrameId = undefined;

    return null;
  }
};

const ask = async (
  frame: HTMLIFrameElement,
  kind: FrameRequest["kind"],
  id: string
) => {
  listen();

  // WARNING: the id is stable for the page's life, so a resolved one is cached, but a rejection must not be: a first round trip that failed (the service worker waking up) would fail every later read, so the cache is cleared and the next ask retries.
  ownFrameId ??= ownId();
  const to = await ownFrameId;

  if (!isFrameId(to)) {
    throw new TypeError("this frame has no id");
  }

  const request: FrameRequest = { source: FRAME_REQUEST, kind, id, to };
  madeRequests.add(id);
  frame.contentWindow?.postMessage(request, "*");
};

const frameHost = (frame: HTMLIFrameElement) =>
  URL.canParse(frame.src) ? new URL(frame.src).host : frame.src || "(no src)";

const readFrame: ReadFrame = async (frame) => {
  const id = randomId();
  const start = awaitStart(id);
  const { page, expire } = awaitPage(id);
  expire();
  await ask(frame, "capture", id);

  if (!(await start)) {
    return FRAME_SILENT;
  }

  expire();

  const answer = await page;

  if (isReason(answer)) {
    debugWarn(`iframe ${frameHost(frame)}`, answer);
  } else {
    debugStep(`iframe ${frameHost(frame)}`, "read");
  }

  return answer;
};

/**
 * Read the page in an iframe from another site through the extension's script in it. Iframes
 * added since the picker opened get the script first. A frame gets long enough for a heavy page
 * once it says it got the request; one that says nothing has no script of ours, and is left out
 * at once.
 *
 * @returns The reader, or `undefined` when the extension may not read other sites' iframes, so
 * the capture says they were left out.
 */
export const frameReader = async () =>
  (await send({ type: "read-frames" })) === true ? readFrame : undefined;

/**
 * Let the user pick inside another site's iframe, with the picker the extension's script runs
 * there. Iframes added since the picker opened get the script first, like a copy's capture does.
 * The layers of what they pick come later, from `pickedPage`: waiting for them starts with the
 * request, so they can't arrive before anyone listens, and the time they get starts with the
 * pick, so the user can take as long as they like to choose. A frame that fails before a pick
 * ends it as picked, and `pickedPage` gives why.
 *
 * @param frame - Another site's iframe.
 * @returns How picking in it ended; `silent` when the frame never said it got the request: no
 * script of ours is in it, so there is nothing to pick in.
 */
export const pickInFrame = async (frame: HTMLIFrameElement) => {
  if ((await send({ type: "read-frames" })) !== true) {
    return { kind: "silent" } satisfies FramePickOutcome;
  }

  const id = randomId();
  const { promise, resolve } = Promise.withResolvers<FramePickOutcome>();
  pickingByRequest.set(id, resolve);
  const start = awaitStart(id);
  const { page, expire } = awaitPage(id);
  pickedPagesByRequest.set(id, page);
  await ask(frame, "pick", id);

  const forget = () => {
    pickingByRequest.delete(id);
    pagesByRequest.delete(id);
    pickedPagesByRequest.delete(id);
  };

  if (!(await start)) {
    forget();

    return { kind: "silent" } satisfies FramePickOutcome;
  }

  const outcome = await promise;

  if (outcome.kind === "picked") {
    expire();
  } else {
    forget();
  }

  return outcome;
};

/**
 * The layers of the pick made in a frame.
 *
 * @param id - The request the pick was made under.
 * @returns The picked layers, or why there are none.
 */
export const pickedPage = async (id: string) => {
  const page = pickedPagesByRequest.get(id) ?? Promise.resolve(FRAME_SILENT);
  pickedPagesByRequest.delete(id);

  return await page;
};

/**
 * Waits for the user to allow reading other sites' iframes, at most a while: the bar's offer
 * leaves on its own when the offer sits unanswered, and the copy goes on without the frames.
 *
 * @param timeoutMs - How long to wait for the answer.
 * @returns Whether they did and the frames are set up.
 */
export const framesAllowed = async (timeoutMs: number) => {
  const { promise, resolve } = Promise.withResolvers<boolean>();

  const onMessage: MessageListener = (message) => {
    if (isFrameMessage(message) && message.type === "frames-allowed") {
      browser.runtime.onMessage.removeListener(onMessage);
      resolve(true);
    }
  };

  browser.runtime.onMessage.addListener(onMessage);

  setTimeout(() => {
    browser.runtime.onMessage.removeListener(onMessage);
    resolve(false);
  }, timeoutMs);

  return await promise;
};

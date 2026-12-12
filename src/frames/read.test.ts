// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";

import { isFrameMessage } from "@/src/frames/protocol";
import type { FrameMessage, FrameRequest } from "@/src/frames/protocol";
import { FRAME_SLOW, pickedPage, pickInFrame } from "@/src/frames/read";

type Listener = Parameters<typeof fakeBrowser.runtime.onMessage.addListener>[0];

// An iframe whose window records the requests posted to it (happy-dom loads no iframe pages).
const pageFrame = () => {
  const frame = document.createElement("iframe");
  const posted: FrameRequest[] = [];

  Object.defineProperty(frame, "contentWindow", {
    value: {
      postMessage: (request: FrameRequest) => {
        posted.push(request);
      },
    },
  });

  const id = () => {
    const [request] = posted;

    if (request === undefined) {
      throw new Error("no request was posted to the frame");
    }

    return request.id;
  };

  return { frame, id };
};

// A frame message as the runtime would deliver it from the frame's script.
const deliver = async (message: FrameMessage) => {
  const { resolve } = Promise.withResolvers<unknown>();

  const replies: unknown[] = await fakeBrowser.runtime.onMessage.trigger(
    message,
    {},
    resolve
  );

  await Promise.all(
    replies.map(async (reply) => {
      await Promise.resolve(reply);
    })
  );
};

// Lets the awaits between the frame's request and its answers run.
const settle = async () => {
  await vi.advanceTimersByTimeAsync(0);
};

// The background's answers to the page's script: its frame id, and that frames may be read.
const background: Listener = (message, _sender, sendResponse) => {
  if (!isFrameMessage(message)) {
    // oxlint-disable-next-line typescript/strict-void-return
    return false;
  }

  if (message.type === "own-frame-id" || message.type === "read-frames") {
    sendResponse(message.type === "own-frame-id" ? 0 : true);

    // oxlint-disable-next-line typescript/strict-void-return
    return true;
  }

  // oxlint-disable-next-line typescript/strict-void-return
  return false;
};

describe(pickInFrame, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fakeBrowser.runtime.onMessage.addListener(background);
  });

  afterEach(() => {
    fakeBrowser.runtime.onMessage.removeListener(background);
    vi.useRealTimers();
  });

  it("gives the picked page its full time from the pick, however long choosing took", async () => {
    // GIVEN a frame that started picking and a user who took two minutes to choose
    const { frame, id: requestId } = pageFrame();
    const outcome = pickInFrame(frame);
    await settle();
    const id = requestId();
    await deliver({ type: "frame-started", id, to: 0 });
    await vi.advanceTimersByTimeAsync(120_000);

    // WHEN the user picks and the frame's page arrives soon after
    await deliver({ type: "frame-picked", id, to: 0 });
    await outcome;
    const page = pickedPage(id);
    await vi.advanceTimersByTimeAsync(1000);
    await deliver({ type: "frame-page", id, to: 0, page: "frame's reason" });

    // THEN the page is what the frame sent, not a timeout
    await expect(page).resolves.toBe("frame's reason");
  });

  it("still times out a picked page that never arrives", async () => {
    // GIVEN a pick in a frame that then says nothing
    const { frame, id: requestId } = pageFrame();
    const outcome = pickInFrame(frame);
    await settle();
    const id = requestId();
    await deliver({ type: "frame-started", id, to: 0 });
    await deliver({ type: "frame-picked", id, to: 0 });
    await outcome;

    // WHEN a minute passes
    const page = pickedPage(id);
    await vi.advanceTimersByTimeAsync(60_000);

    // THEN the page is left out as slow
    await expect(page).resolves.toBe(FRAME_SLOW);
  });

  it("ends picking when the frame fails before a pick, with why", async () => {
    // GIVEN a frame that started picking
    const { frame, id: requestId } = pageFrame();
    const outcome = pickInFrame(frame);
    await settle();
    const id = requestId();
    await deliver({ type: "frame-started", id, to: 0 });

    // WHEN its picker fails and the frame answers with the reason
    await deliver({ type: "frame-page", id, to: 0, page: "picker failed" });

    // THEN picking ends as picked, and the pick's page is the reason
    await expect(outcome).resolves.toStrictEqual({ kind: "picked", id });
    await expect(pickedPage(id)).resolves.toBe("picker failed");
  });
});

// What the page's script answers a frame's claim of request `id`, as the background relays it.
const claim = async (id: string) => {
  const answers: boolean[] = [];

  const replies: unknown[] = await fakeBrowser.runtime.onMessage.trigger(
    { type: "frame-claim", id, to: 0 } satisfies FrameMessage,
    {},
    (answer: boolean) => {
      answers.push(answer);
    }
  );

  await Promise.all(
    replies.map(async (reply) => {
      await Promise.resolve(reply);
    })
  );

  return answers;
};

describe("frame claims", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fakeBrowser.runtime.onMessage.addListener(background);
  });

  afterEach(() => {
    fakeBrowser.runtime.onMessage.removeListener(background);
    vi.useRealTimers();
  });

  it("confirms a request this script made, once", async () => {
    // GIVEN a request posted to a frame
    const { frame, id: requestId } = pageFrame();
    pickInFrame(frame).catch(() => null);
    await settle();
    const id = requestId();

    // WHEN the frame claims it twice
    const first = await claim(id);
    const second = await claim(id);

    // THEN only the first claim is confirmed
    expect([first, second]).toStrictEqual([[true], [false]]);
  });

  it("refuses a request this script never made", async () => {
    // GIVEN a script that asked a frame for something
    const { frame } = pageFrame();
    pickInFrame(frame).catch(() => null);
    await settle();

    // WHEN a frame claims an id the page made up
    const answers = await claim("made-up-by-the-page");

    // THEN it is refused
    expect(answers).toStrictEqual([false]);
  });
});

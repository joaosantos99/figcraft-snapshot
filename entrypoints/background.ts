import { Effect } from "effect";

import { ALL_SITES, isFrameMessage } from "@/src/frames/protocol";
import type { FrameMessage } from "@/src/frames/protocol";

const inject = (
  target: { tabId: number; allFrames?: boolean },
  file: "/content-scripts/picker.js" | "/content-scripts/frame.js"
) =>
  Effect.tryPromise({
    try: async () =>
      await browser.scripting.executeScript({ target, files: [file] }),
    catch: (cause) => cause,
  });

/** Whether the user allowed reading other sites' iframes. */
const canReadFrames = async (): Promise<boolean> =>
  await browser.permissions.contains(ALL_SITES);

/** The script that answers for its page in every iframe of `tabId` the extension may read. */
const injectFrameScripts = (tabId: number) =>
  inject({ tabId, allFrames: true }, "/content-scripts/frame.js").pipe(
    Effect.ignore
  );

// Scripting fails on pages extensions can't touch (chrome://, the web store): nothing to pick there.
const injectPicker = (tabId: number | undefined) =>
  tabId === undefined
    ? Effect.void
    : inject({ tabId }, "/content-scripts/picker.js").pipe(
        Effect.tapError((cause) =>
          Effect.logWarning("FigCraft Snapshot can't run on this page:", cause)
        ),
        Effect.andThen(
          Effect.tryPromise(canReadFrames).pipe(
            Effect.andThen((allowed) =>
              allowed ? injectFrameScripts(tabId) : Effect.void
            )
          )
        ),
        Effect.ignore
      );

/** Hand a frame's answer to the frame of the same tab that asked: its script takes only its ids. */
const forward = async (
  message: Extract<FrameMessage, { readonly to: number }>,
  tabId: number | undefined
) => {
  if (tabId !== undefined) {
    // The frame answers nothing back; a closed port isn't an error here.
    await browser.tabs
      .sendMessage(tabId, message, { frameId: message.to })
      .catch(() => null);
  }
};

/** Whether other sites' iframes can be read, with the script put in any added since, for the top page. */
const readFrames = async (
  tabId: number | undefined,
  frameId: number | undefined
): Promise<boolean> => {
  const allowed = await canReadFrames();
  // From the top page only: frames reading their own iframes would inject over and over.
  if (allowed && tabId !== undefined && frameId === 0) {
    await Effect.runPromise(injectFrameScripts(tabId));
  }
  return allowed;
};

const onFrameMessage = async (
  message: FrameMessage,
  sender: Browser.runtime.MessageSender
): Promise<boolean | number | null> => {
  const tabId = sender.tab?.id;
  switch (message.type) {
    case "can-read-frames": {
      return await canReadFrames();
    }
    case "read-frames": {
      return await readFrames(tabId, sender.frameId);
    }
    case "own-frame-id": {
      return sender.frameId ?? null;
    }
    case "frame-started":
    case "frame-page":
    case "frame-picked":
    case "frame-pick-ended": {
      await forward(message, tabId);
      return null;
    }
    case "allow-frames": {
      if (tabId !== undefined && (await canReadFrames())) {
        await Effect.runPromise(injectFrameScripts(tabId));
        const allowed: FrameMessage = { type: "frames-allowed" };
        await browser.tabs
          .sendMessage(tabId, allowed, { frameId: 0 })
          .catch(() => null);
      }
      return null;
    }
    case "frames-allowed": {
      return null;
    }
    default: {
      return null;
    }
  }
};

export default defineBackground(() => {
  browser.action.onClicked.addListener((tab) => {
    Effect.runFork(injectPicker(tab.id));
  });
  browser.commands.onCommand.addListener((command, tab) => {
    if (command === "toggle-picker") {
      Effect.runFork(injectPicker(tab?.id));
    }
  });
  // Answered through `sendResponse`: Chrome keeps the channel open only when the listener returns
  // true, which the listener's `void` type doesn't know about.
  browser.runtime.onMessage.addListener(
    (message: unknown, sender, sendResponse: (response: unknown) => void) => {
      if (!isFrameMessage(message)) {
        // oxlint-disable-next-line typescript/strict-void-return
        return false;
      }
      onFrameMessage(message, sender)
        .then(sendResponse)
        .catch(() => {
          sendResponse(null);
        });
      // oxlint-disable-next-line typescript/strict-void-return
      return true;
    }
  );
});

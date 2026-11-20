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

/** Where to hand each frame's layers: the frame that asked for them, by request id. */
const expecting = new Map<
  string,
  { readonly tabId: number; readonly frameId: number }
>();

const onFrameMessage = async (
  message: FrameMessage,
  sender: Browser.runtime.MessageSender
): Promise<boolean | null> => {
  const tabId = sender.tab?.id;
  switch (message.type) {
    case "can-read-frames": {
      return await canReadFrames();
    }
    case "expect-frame": {
      if (tabId !== undefined && sender.frameId !== undefined) {
        expecting.set(message.id, { tabId, frameId: sender.frameId });
      }
      return null;
    }
    case "frame-page": {
      // Only to the frame that registered this id, in the same tab: nobody else gets the layers.
      const asker = expecting.get(message.id);
      expecting.delete(message.id);
      if (asker !== undefined && asker.tabId === tabId) {
        // The frame answers nothing back; a closed port isn't an error here.
        await browser.tabs
          .sendMessage(asker.tabId, message, { frameId: asker.frameId })
          .catch(() => null);
      }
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

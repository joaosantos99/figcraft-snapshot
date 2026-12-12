import { Effect } from "effect";

import { AGENT_ACCESS } from "@/src/agent/access";
import {
  agentStatus,
  connectAgent,
  disconnectAgent,
} from "@/src/agent/connection";
import { isAgentStatusMessage } from "@/src/agent/messages";
import { copyFigmaPage, isFigmaCopy } from "@/src/canvas/figma";
import { isCanvasMessage } from "@/src/canvas/protocol";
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

const canReadFrames = async () => await browser.permissions.contains(ALL_SITES);

const injectFrameScripts = (tabId: number) =>
  inject({ tabId, allFrames: true }, "/content-scripts/frame.js").pipe(
    Effect.ignore
  );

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

const forward = async (
  message: Extract<FrameMessage, { readonly to: number }>,
  tabId: number | undefined
) => {
  if (tabId !== undefined) {
    await browser.tabs
      .sendMessage(tabId, message, { frameId: message.to })
      .catch(() => null);
  }
};

const claim = async (
  message: Extract<FrameMessage, { readonly type: "frame-claim" }>,
  tabId: number | undefined
) => {
  if (tabId === undefined || !(await canReadFrames())) {
    return false;
  }

  const made: unknown = await browser.tabs
    .sendMessage(tabId, message, { frameId: message.to })
    .catch(() => false);

  return made === true;
};

const readFrames = async (
  tabId: number | undefined,
  frameId: number | undefined
) => {
  const allowed = await canReadFrames();

  if (allowed && tabId !== undefined && frameId === 0) {
    await Effect.runPromise(injectFrameScripts(tabId));
  }

  return allowed;
};

const onFrameMessage = async (
  message: FrameMessage,
  sender: Browser.runtime.MessageSender
) => {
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

    case "frame-claim": {
      return await claim(message, tabId);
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

const copyFigma = async (sender: Browser.runtime.MessageSender) => {
  const tabId = sender.tab?.id;

  if (tabId === undefined) {
    return "no-api";
  }

  const [ran] = await browser.scripting.executeScript({
    target: { tabId, frameIds: [sender.frameId ?? 0] },
    world: "MAIN",
    func: copyFigmaPage,
  });

  return isFigmaCopy(ran?.result) ? ran.result : "no-api";
};

const connectAgents = () => {
  Effect.runFork(Effect.tryPromise(connectAgent).pipe(Effect.ignore));
};

const followAgentAccess = () => {
  Effect.runFork(
    Effect.tryPromise(
      async () => await browser.permissions.contains(AGENT_ACCESS)
    ).pipe(
      Effect.andThen((allowed) =>
        allowed ? Effect.tryPromise(connectAgent) : Effect.sync(disconnectAgent)
      ),
      Effect.ignore
    )
  );
};

/**
 * Injects the picker on the toolbar click or the shortcut; scripting fails on pages extensions
 * can't touch (chrome://, the web store), which is logged: nothing to pick there. Once the user
 * allowed it, the frame script goes in every iframe of the tab it may read, to answer for its
 * page.
 *
 * Relays the frame protocol: hands a frame's answer to the frame of the same tab that asked,
 * whose script takes only its ids (it answers nothing back, so a closed port isn't an error), and
 * a frame's claim of a request to the frame it names, whose script says whether it made it, while
 * the extension may still read other sites' iframes.
 * Only the top page's `read-frames` injects into frames added since: frames reading their own
 * iframes would inject over and over.
 *
 * On Figma, runs Figma's own copy of the page in the page's main world, where its `figma` global
 * is, for the picker that asks.
 *
 * With agent access on (its permissions granted in the options page), holds a port to the native
 * messaging host, which relays MCP servers' calls: on every start of the background, the
 * browser's included, and as the permissions change. Answers the options page's status asks.
 */
export default defineBackground(() => {
  connectAgents();
  browser.runtime.onStartup.addListener(connectAgents);
  browser.permissions.onAdded.addListener(followAgentAccess);
  browser.permissions.onRemoved.addListener(followAgentAccess);
  browser.action.onClicked.addListener((tab) => {
    Effect.runFork(injectPicker(tab.id));
  });
  browser.commands.onCommand.addListener((command, tab) => {
    if (command === "toggle-picker") {
      Effect.runFork(injectPicker(tab?.id));
    }
  });
  // WARNING: return true, or Chrome closes the channel before `sendResponse` answers.
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (isAgentStatusMessage(message)) {
      connectAgent()
        .catch(() => null)
        .then(agentStatus)
        .then(sendResponse)
        .catch(() => null);

      // oxlint-disable-next-line typescript/strict-void-return
      return true;
    }

    if (isCanvasMessage(message)) {
      copyFigma(sender)
        .then(sendResponse)
        .catch(() => {
          sendResponse("no-api");
        });

      // oxlint-disable-next-line typescript/strict-void-return
      return true;
    }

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
  });
});

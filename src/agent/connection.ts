import { AGENT_ACCESS } from "@/src/agent/access";
import { answerAgent } from "@/src/agent/answer";
import type { AgentStatus } from "@/src/agent/messages";
import { HOST_NAME, isAgentRequest } from "@/src/agent/protocol";
import type { AgentRequest } from "@/src/agent/protocol";

let port: Browser.runtime.Port | undefined;
let lastError: string | undefined;

const badge = (connected: boolean) => {
  Promise.all([
    browser.action.setBadgeText({ text: connected ? "MCP" : "" }),
    browser.action.setBadgeBackgroundColor({ color: "#0f766e" }),
  ]).catch(() => null);
};

const hasPortError = (
  closed: Browser.runtime.Port
): closed is Browser.runtime.Port & { error: { message: string } } =>
  "error" in closed &&
  typeof closed.error === "object" &&
  closed.error !== null &&
  "message" in closed.error &&
  typeof closed.error.message === "string";

const answerOn = async (
  opened: Browser.runtime.Port,
  request: AgentRequest
) => {
  const reply = await answerAgent(request);

  if (port === opened) {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a runtime port, not a window
    opened.postMessage(reply);
  }
};

/**
 * Whether this browser can talk to a native messaging host: Safari only talks to the app it ships
 * in.
 *
 * @returns Whether `runtime.connectNative` exists.
 */
export const canConnectAgents = () => "connectNative" in browser.runtime;

/**
 * Connect to the native messaging host when agent access is on and no port is open, and answer
 * its calls. The browser keeps the background running while the port is open, and starts the
 * host, which ends when the port closes. When the host can't start (not installed), the port
 * closes at once and the reason is kept for the options page.
 */
export const connectAgent = async () => {
  if (
    port !== undefined ||
    !canConnectAgents() ||
    !(await browser.permissions.contains(AGENT_ACCESS))
  ) {
    return;
  }

  const opened = browser.runtime.connectNative(HOST_NAME);

  if (port !== undefined) {
    // WARNING: another call connected while the permission check above was pending; two hosts would fight over the socket and the loser's port would leak past `disconnectAgent`, so the loser stands down at once.
    opened.disconnect();

    return;
  }

  port = opened;
  lastError = undefined;
  badge(true);

  opened.onMessage.addListener((message) => {
    if (isAgentRequest(message)) {
      answerOn(opened, message).catch(() => null);
    }
  });

  opened.onDisconnect.addListener(() => {
    if (port !== opened) {
      return;
    }

    lastError = hasPortError(opened)
      ? opened.error.message
      : (browser.runtime.lastError?.message ?? "the agent host stopped");

    port = undefined;
    badge(false);
  });
};

/** Close the port to the host, which ends it: agent access was turned off. */
export const disconnectAgent = () => {
  port?.disconnect();
  port = undefined;
  lastError = undefined;
  badge(false);
};

/**
 * Whether agents can reach the extension now, and why not when the port last closed.
 *
 * @returns The status for the options page.
 */
export const agentStatus = () =>
  ({
    connected: port !== undefined,
    ...(lastError !== undefined && { error: lastError }),
  }) satisfies AgentStatus;

/**
 * The native messaging host's name, as the host manifests and `runtime.connectNative` spell it.
 */
export const HOST_NAME = "io.github.joaosantos99.figcraft_snapshot";

/** Which tab a capture runs in: an open one by id, a page to open for it, else the active tab. */
export interface TabTarget {
  readonly tab?: number;
  readonly url?: string;
}

/** A capture an agent asks for, run in a tab by the extension's agent script. */
export type CaptureCall =
  | (TabTarget & { readonly tool: "capture"; readonly selector?: string })
  | (TabTarget & { readonly tool: "capture_site" })
  | (TabTarget & {
      readonly tool: "capture_canvas";
      readonly selector: string;
    });

/** What an agent asks the extension for. */
export type AgentCall = { readonly tool: "list_tabs" } | CaptureCall;

/**
 * An agent's call, with the id its reply comes back under. `browser` names the host its tab id
 * came from, as that host's replies give it: tab ids are only good in the browser that listed
 * them, so a host refuses a call naming another.
 */
export type AgentRequest = AgentCall & {
  readonly id: number;
  readonly browser?: string;
};

/** An open tab, as `list_tabs` describes it. */
export interface AgentTab {
  readonly id: number;
  readonly title: string;
  readonly url: string;
  readonly active: boolean;
  readonly windowId: number;
}

/** A captured `.fig` file, in base64, and what its capture says about it. */
export interface AgentFig {
  readonly fig: string;
  readonly name: string;
  readonly warnings: readonly string[];
  /** How many top-level layers it holds: pages for a site, frames for a canvas, else 1. */
  readonly count: number;
}

/** What a call gives back. */
export type AgentResult = { readonly tabs: readonly AgentTab[] } | AgentFig;

/**
 * The answer to request `id`: its result, or why it failed. The host adds `browser`, which names
 * it for as long as it runs.
 */
export type AgentReply = (
  | { readonly id: number; readonly ok: true; readonly result: AgentResult }
  | { readonly id: number; readonly ok: false; readonly error: string }
) & { readonly browser?: string };

/** Any message the host and the extension pass each other. */
export type AgentMessage = AgentRequest | AgentReply;

const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null;

const isTarget = (value: unknown): value is TabTarget =>
  isObject(value) &&
  (!("tab" in value) || typeof value.tab === "number") &&
  (!("url" in value) || typeof value.url === "string");

const isCall = (value: unknown): value is AgentCall => {
  if (!isTarget(value) || !("tool" in value)) {
    return false;
  }

  switch (value.tool) {
    case "list_tabs":
    case "capture_site": {
      return true;
    }

    case "capture": {
      return !("selector" in value) || typeof value.selector === "string";
    }

    case "capture_canvas": {
      return "selector" in value && typeof value.selector === "string";
    }

    default: {
      return false;
    }
  }
};

/**
 * Whether a message is a well-formed `CaptureCall`.
 *
 * @param value - Any message.
 * @returns Whether it asks for a capture.
 */
export const isCaptureCall = (value: unknown): value is CaptureCall =>
  isCall(value) && value.tool !== "list_tabs";

/**
 * Whether a message from the host is a well-formed `AgentRequest`.
 *
 * @param value - What the host sent.
 * @returns Whether it is a call with a numeric id.
 */
export const isAgentRequest = (value: unknown): value is AgentRequest =>
  isCall(value) &&
  "id" in value &&
  typeof value.id === "number" &&
  (!("browser" in value) || typeof value.browser === "string");

/**
 * Whether a message from the extension is an `AgentReply`, by its shape's outline: the result
 * comes from the extension's own code.
 *
 * @param value - What the extension sent.
 * @returns Whether it answers a request.
 */
export const isAgentReply = (value: unknown): value is AgentReply =>
  isObject(value) &&
  "id" in value &&
  typeof value.id === "number" &&
  "ok" in value &&
  ((value.ok === true && "result" in value && isObject(value.result)) ||
    (value.ok === false &&
      "error" in value &&
      typeof value.error === "string"));

/**
 * Whether a capture's answer is an `AgentFig`.
 *
 * @param value - What the agent script answered.
 * @returns Whether it holds a `.fig` file.
 */
export const isAgentFig = (value: unknown): value is AgentFig =>
  isObject(value) &&
  "fig" in value &&
  typeof value.fig === "string" &&
  "name" in value &&
  typeof value.name === "string" &&
  "count" in value &&
  typeof value.count === "number" &&
  "warnings" in value &&
  Array.isArray(value.warnings);

/**
 * Whether a capture's answer is an error from the page.
 *
 * @param value - What the agent script answered.
 * @returns Whether it says why the capture failed.
 */
export const isAgentError = (value: unknown): value is { error: string } =>
  isObject(value) && "error" in value && typeof value.error === "string";

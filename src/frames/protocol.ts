import type { WirePage } from "@/src/frames/wire";

/** Marks the request a page posts to an iframe. */
export const FRAME_REQUEST = "figcraft-snapshot:capture-frame";

/**
 * How a page gets the layers of an iframe from another site. The extension's script in the page
 * posts the frame a request holding a random id and its own frame id; the extension's script in
 * the frame captures its page and sends it to the background, which hands it to that frame of the
 * same tab, whose script takes only the ids it made. The layers never travel by `postMessage`, so
 * the page embedding the iframe can't read what the browser keeps from it. The page shares the
 * parent window with the extension's script, so it could post a request too: the frame first
 * claims the id through the background, and acts only once the script in frame `to` says it made
 * that id. The background keeps nothing in between: it may be stopped while a frame captures.
 */
export interface FrameRequest {
  readonly source: typeof FRAME_REQUEST;
  /** Capture the whole page, or let the user pick in it. */
  readonly kind: "capture" | "pick";
  readonly id: string;
  /** The asking frame, in the tab: where the answers go. */
  readonly to: number;
}

/** The host permission that lets the extension's script run in other sites' iframes. */
export const ALL_SITES = { origins: ["<all_urls>"] };

/** What a frame sends about request `id`, for the frame `to` that asked. */
interface FrameAnswer {
  readonly id: string;
  readonly to: number;
}

/**
 * The extension's own messages, between the page, its frames and the background:
 *
 * - `own-frame-id`: this frame's id in its tab, for the frames it asks to send their answers to it
 * - `frame-claim`: an iframe got request `id`; `true` from frame `to` when its script made it, once
 * - `frame-started`: the iframe got request `id` and is capturing its page; its `frame-page` follows
 * - `frame-page`: an iframe's layers answering request `id`, or why it has none
 * - `frame-picked`: the user picked in the frame for request `id`; its layers follow as `frame-page`
 * - `frame-pick-ended`: picking in the frame for request `id` ended without a pick (↑ past its top, or Esc)
 * - `can-read-frames`: whether the extension may read other sites' iframes
 * - `read-frames`: the same, once its script is in every iframe of the tab, those added since included
 * - `allow-frames`: the user allowed reading other sites' iframes in this tab
 * - `frames-allowed`: reading other sites' iframes is now set up in this tab
 */
export type FrameMessage =
  | { readonly type: "own-frame-id" }
  | (FrameAnswer & { readonly type: "frame-claim" })
  | (FrameAnswer & { readonly type: "frame-started" })
  | (FrameAnswer & {
      readonly type: "frame-page";
      readonly page: WirePage | string;
    })
  | (FrameAnswer & { readonly type: "frame-picked" })
  | (FrameAnswer & {
      readonly type: "frame-pick-ended";
      readonly how: "up" | "escape";
    })
  | { readonly type: "can-read-frames" }
  | { readonly type: "read-frames" }
  | { readonly type: "allow-frames" }
  | { readonly type: "frames-allowed" };

const FRAME_MESSAGE_TYPES = new Set<string>([
  "own-frame-id",
  "frame-claim",
  "frame-started",
  "frame-page",
  "frame-picked",
  "frame-pick-ended",
  "can-read-frames",
  "read-frames",
  "allow-frames",
  "frames-allowed",
]);

/**
 * Whether a `postMessage` payload is a request from the extension's script in the parent page.
 *
 * @param data - The posted message's data, from any script in the parent page.
 * @returns Whether it is a well-formed `FrameRequest`.
 */
export const isFrameRequest = (data: unknown): data is FrameRequest =>
  typeof data === "object" &&
  data !== null &&
  "source" in data &&
  data.source === FRAME_REQUEST &&
  "kind" in data &&
  (data.kind === "capture" || data.kind === "pick") &&
  "id" in data &&
  typeof data.id === "string" &&
  "to" in data &&
  Number.isInteger(data.to);

/**
 * Whether an extension message is one of the frame protocol's.
 *
 * @param data - The message as the runtime delivered it.
 * @returns Whether its `type` is a `FrameMessage` type.
 */
export const isFrameMessage = (data: unknown): data is FrameMessage =>
  typeof data === "object" &&
  data !== null &&
  "type" in data &&
  typeof data.type === "string" &&
  FRAME_MESSAGE_TYPES.has(data.type);

/**
 * Whether a frame's answer is the reason it has no layers, rather than its page.
 *
 * @param page - A frame's answer: its page, or why it has none.
 * @returns Whether it is the reason.
 */
export const isReason = (page: unknown): page is string =>
  typeof page === "string";

/**
 * Makes request ids that pages can't guess.
 *
 * @returns 128 random bits as hex.
 */
export const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");

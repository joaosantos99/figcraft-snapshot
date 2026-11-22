/**
 * How a page gets the layers of an iframe from another site. The extension's script in the page
 * posts the frame a request holding a random id and its own frame id; the extension's script in
 * the frame captures its page and sends it to the background, which hands it to that frame of the
 * same tab, whose script takes only the ids it made. The layers never travel by `postMessage`, so
 * the page embedding the iframe can't read what the browser keeps from it. The background keeps
 * nothing in between: it may be stopped while a frame captures.
 */

import type { WirePage } from "@/src/frames/wire";

/** Marks the request a page posts to an iframe. */
export const FRAME_REQUEST = "figcraft-snapshot:capture-frame";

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

export type FrameMessage =
  /** This frame's id in its tab, for the frames it asks to send their answers to it. */
  | { readonly type: "own-frame-id" }
  /** The iframe got request `id` and is capturing its page: its `frame-page` follows. */
  | (FrameAnswer & { readonly type: "frame-started" })
  /** An iframe's layers answering request `id`, or why it has none. */
  | (FrameAnswer & {
      readonly type: "frame-page";
      readonly page: WirePage | string;
    })
  /** The user picked in the frame for request `id`: its layers follow as `frame-page`. */
  | (FrameAnswer & { readonly type: "frame-picked" })
  /** Picking in the frame for request `id` ended without a pick: ↑ past its top, or Esc. */
  | (FrameAnswer & {
      readonly type: "frame-pick-ended";
      readonly how: "up" | "escape";
    })
  /** Whether the extension may read other sites' iframes. */
  | { readonly type: "can-read-frames" }
  /** The same, once its script is in every iframe of the tab, those added since included. */
  | { readonly type: "read-frames" }
  /** The user allowed reading other sites' iframes in this tab. */
  | { readonly type: "allow-frames" }
  /** Reading other sites' iframes is now set up in this tab. */
  | { readonly type: "frames-allowed" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const isFrameRequest = (data: unknown): data is FrameRequest =>
  isRecord(data) &&
  data.source === FRAME_REQUEST &&
  (data.kind === "capture" || data.kind === "pick") &&
  typeof data.id === "string" &&
  Number.isInteger(data.to);

export const isFrameMessage = (data: unknown): data is FrameMessage =>
  isRecord(data) &&
  typeof data.type === "string" &&
  [
    "own-frame-id",
    "frame-started",
    "frame-page",
    "frame-picked",
    "frame-pick-ended",
    "can-read-frames",
    "read-frames",
    "allow-frames",
    "frames-allowed",
  ].includes(data.type);

/** 128 random bits as hex: request ids that pages can't guess. */
export const randomId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");

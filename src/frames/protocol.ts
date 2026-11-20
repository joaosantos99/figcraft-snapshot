/**
 * How a page gets the layers of an iframe from another site. The page posts the frame a request
 * holding only a random id; the extension's script in the frame captures its page and sends it to
 * the background, which hands it to the frame that registered that id. The layers never travel by
 * `postMessage`, so the page embedding the iframe can't read what the browser keeps from it.
 */

import type { WirePage } from "@/src/frames/wire";

/** Marks the request a page posts to an iframe. */
export const FRAME_REQUEST = "figcraft-snapshot:capture-frame";

export interface FrameRequest {
  readonly source: typeof FRAME_REQUEST;
  readonly id: string;
}

/** The host permission that lets the extension's script run in other sites' iframes. */
export const ALL_SITES = { origins: ["<all_urls>"] };

export type FrameMessage =
  /** A page will ask an iframe for its layers under `id`: send them back to it. */
  | { readonly type: "expect-frame"; readonly id: string }
  /** An iframe's layers (or `null`), answering request `id`. */
  | {
      readonly type: "frame-page";
      readonly id: string;
      readonly page: WirePage | null;
    }
  /** Whether the extension may read other sites' iframes. */
  | { readonly type: "can-read-frames" }
  /** The user allowed reading other sites' iframes in this tab. */
  | { readonly type: "allow-frames" }
  /** Reading other sites' iframes is now set up in this tab. */
  | { readonly type: "frames-allowed" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const isFrameRequest = (data: unknown): data is FrameRequest =>
  isRecord(data) &&
  data.source === FRAME_REQUEST &&
  typeof data.id === "string";

export const isFrameMessage = (data: unknown): data is FrameMessage =>
  isRecord(data) &&
  typeof data.type === "string" &&
  [
    "expect-frame",
    "frame-page",
    "can-read-frames",
    "allow-frames",
    "frames-allowed",
  ].includes(data.type);

/** 128 random bits as hex: request ids that pages can't guess. */
export const randomId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");

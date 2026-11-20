import { captureElement } from "@/src/capture/walk";
import type { ReadFrame } from "@/src/capture/walk";
import { figArchive } from "@/src/fig/archive";
import { encodeCanvas } from "@/src/fig/canvas";
import { encodeMessage } from "@/src/fig/kiwi/encode";
import { encodeSchema, parseSchema } from "@/src/fig/kiwi/schema";
import type { Schema } from "@/src/fig/kiwi/schema";
import { nodeChanges } from "@/src/fig/node-changes";
import { FIG_SCHEMA_TEXT } from "@/src/fig/schema-text";

export interface FigFile {
  /** The `.fig` file's bytes. */
  readonly bytes: Uint8Array;
  /** What the capture left out, once each. */
  readonly warnings: readonly string[];
}

let schema: Schema | undefined;

const figSchema = (): Schema => {
  schema ??= parseSchema(FIG_SCHEMA_TEXT);
  return schema;
};

/**
 * Capture `el` as a `.fig` file FigCraft imports with its layout: flex and grid as auto layout,
 * absolutely positioned elements as absolute layers, everything else at its measured place.
 */
export const buildFig = async (
  el: Element,
  name: string,
  readFrame?: ReadFrame
): Promise<FigFile> => {
  const { root, images, warnings } = await captureElement(el, readFrame);
  const message = encodeMessage(figSchema(), "Message", {
    type: "NODE_CHANGES",
    sessionID: 0,
    nodeChanges: nodeChanges(root, name),
    blobs: [],
  });
  const canvas = await encodeCanvas(encodeSchema(figSchema()), message);
  return { bytes: figArchive(canvas, images.values(), name), warnings };
};

import type { SnapNode } from "@/src/capture/model";
import { captureElement } from "@/src/capture/walk";
import type { FramePage, ReadFrame } from "@/src/capture/walk";
import type { ArchiveImage } from "@/src/fig/archive";
import { figArchive } from "@/src/fig/archive";
import { encodeCanvas } from "@/src/fig/canvas";
import { encodeMessage } from "@/src/fig/kiwi/encode";
import { encodeSchema, parseSchema } from "@/src/fig/kiwi/schema";
import type { Schema } from "@/src/fig/kiwi/schema";
import { nodeChanges } from "@/src/fig/node-changes";
import { FIG_SCHEMA_TEXT } from "@/src/fig/schema-text";

/** A built `.fig` file and what its capture left out. */
export interface FigFile {
  /** The `.fig` file's bytes. */
  readonly bytes: Uint8Array;
  /** What the capture left out, once each. */
  readonly warnings: readonly string[];
}

let schema: Schema | undefined;

const figSchema = () => {
  schema ??= parseSchema(FIG_SCHEMA_TEXT);

  return schema;
};

const figFile = async (
  root: SnapNode,
  images: Iterable<ArchiveImage>,
  warnings: readonly string[],
  name: string
) => {
  const { changes, blobs } = nodeChanges(root, name);

  const message = encodeMessage(figSchema(), "Message", {
    type: "NODE_CHANGES",
    sessionID: 0,
    nodeChanges: changes,
    blobs: blobs.map((bytes) => ({ bytes: new Uint8Array(bytes) })),
  });

  const canvas = await encodeCanvas(encodeSchema(figSchema()), message);

  return { bytes: figArchive(canvas, images, name), warnings };
};

/**
 * Capture `el` as a `.fig` file FigCraft imports with its layout: flex and grid as auto layout,
 * absolutely positioned elements as absolute layers, everything else at its measured place.
 *
 * @param el - the element to capture
 * @param name - the file and page name
 * @param readFrame - reads an iframe from another site, when the extension may
 * @returns the `.fig` file and the capture's warnings
 */
export const buildFig = async (
  el: Element,
  name: string,
  readFrame?: ReadFrame
) => {
  const { root, images, warnings } = await captureElement(el, readFrame);

  return await figFile(root, images.values(), warnings, name);
};

/**
 * A `.fig` file of layers captured in another site's iframe and sent back from it.
 *
 * @param page - the layers, images and warnings the frame sent
 * @param name - the file and page name
 * @returns the `.fig` file and the capture's warnings
 */
export const buildFigFromPage = async (page: FramePage, name: string) =>
  await figFile(page.root, page.images, page.warnings, name);

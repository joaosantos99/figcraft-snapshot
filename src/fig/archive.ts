import { storedZip } from "@/src/fig/zip";
import type { ZipEntry } from "@/src/fig/zip";

/** An image a `.fig` file carries, stored at `images/<sha1 hex>`. */
export interface ArchiveImage {
  /** The image's SHA-1 in hex, which the paints that use it name. */
  readonly hex: string;
  readonly bytes: Uint8Array;
}

/**
 * A `.fig` file: the zip FigCraft's importer reads, with `canvas.fig`, `meta.json` (background
 * colour and file name) and each image at `images/<sha1 hex>`.
 *
 * @param canvas - the encoded `canvas.fig`
 * @param images - the images the layers' paints use
 * @param fileName - the name written to `meta.json`
 * @returns the zip's bytes
 */
export const figArchive = (
  canvas: Uint8Array,
  images: Iterable<ArchiveImage>,
  fileName: string
) => {
  const meta = new TextEncoder().encode(
    JSON.stringify({
      client_meta: { background_color: { r: 1, g: 1, b: 1, a: 1 } },
      file_name: fileName,
    })
  );

  const entries: ZipEntry[] = [
    ["canvas.fig", canvas],
    ["meta.json", meta],
  ];

  for (const { hex, bytes } of images) {
    entries.push([`images/${hex}`, bytes]);
  }

  return storedZip(entries);
};

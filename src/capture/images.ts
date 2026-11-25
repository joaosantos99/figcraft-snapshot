import type { Size } from "@/src/capture/background-image";
import { isElement, styleOf } from "@/src/capture/dom";
import type { ImagePaint, ScaleMode } from "@/src/capture/model";
import { toBase64 } from "@/src/clipboard/base64";
import type { ArchiveImage } from "@/src/fig/archive";
import { sha1 } from "@/src/fig/sha1";

/** Where an image's bytes come from; `null` (or a throw) when they can't be read. */
export type ImageSource = () => Uint8Array | null | Promise<Uint8Array | null>;

const percentBytes = (text: string) => {
  const encoder = new TextEncoder();
  const bytes: number[] = [];

  for (let i = 0; i < text.length;) {
    const hex = text.slice(i + 1, i + 3);

    if (text[i] === "%" && /^[\da-f]{2}$/iu.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      i += 3;
    } else {
      const char = String.fromCodePoint(text.codePointAt(i) ?? 0);
      bytes.push(...encoder.encode(char));
      i += char.length;
    }
  }

  return new Uint8Array(bytes);
};

/**
 * The bytes of a `data:` URI: base64 when its header says so, else percent-encoded.
 *
 * @param uri - A `data:` URI.
 * @returns Its decoded body.
 */
export const dataUriBytes = (uri: string) => {
  const comma = uri.indexOf(",");
  const body = uri.slice(comma + 1);

  if (/;base64$/iu.test(uri.slice(0, comma))) {
    return Uint8Array.from(atob(body), (char) => char.codePointAt(0) ?? 0);
  }

  return percentBytes(body);
};

/**
 * The SHA-1 of `bytes` in lowercase hex, the name an image is stored under in the `.fig` file.
 *
 * @param bytes - The image file.
 * @returns 40 hex digits.
 */
export const sha1Hex = (bytes: Uint8Array) =>
  Array.from(sha1(bytes), (byte) => byte.toString(16).padStart(2, "0")).join(
    ""
  );

const canvasPng = (draw: (canvas: HTMLCanvasElement) => void) => {
  const canvas = document.createElement("canvas");
  draw(canvas);

  return dataUriBytes(canvas.toDataURL("image/png"));
};

const loadImage = async (src: string) => {
  const image = new Image();

  const { promise, resolve, reject } =
    Promise.withResolvers<HTMLImageElement>();

  image.addEventListener("load", () => {
    resolve(image);
  });
  image.addEventListener("error", () => {
    reject(new Error("the image did not load"));
  });
  image.src = src;

  return await promise;
};

const NATURAL_SIZE_MS = 3000;

/**
 * The size the browser gives the image at `url` (CSS pixels, before `background-size`), or `null`
 * when it has none (an SVG without width and height) or doesn't load in time. The page has
 * usually loaded it already, so this is quick.
 *
 * @param url - The image's URL.
 * @returns Its width and height, or `null`.
 */
export const naturalSize = async (url: string) => {
  const { promise: timeout, resolve } = Promise.withResolvers<null>();
  setTimeout(() => {
    resolve(null);
  }, NATURAL_SIZE_MS);

  try {
    const image = await Promise.race([loadImage(url), timeout]);

    return image && image.naturalWidth > 0 && image.naturalHeight > 0
      ? ({ w: image.naturalWidth, h: image.naturalHeight } satisfies Size)
      : null;
  } catch {
    return null;
  }
};

/**
 * Whether `bytes` start like a PNG, JPEG, GIF or WebP file, which FigCraft decodes as they are.
 *
 * @param bytes - An image file.
 * @returns Whether FigCraft can decode it as it is.
 */
export const isRasterImage = (bytes: Uint8Array) => {
  const startsWith = (signature: readonly number[], at = 0) =>
    signature.every((byte, i) => bytes[at + i] === byte);

  return (
    startsWith([0x89, 0x50, 0x4e, 0x47]) ||
    startsWith([0xff, 0xd8, 0xff]) ||
    startsWith([0x47, 0x49, 0x46, 0x38]) ||
    (startsWith([0x52, 0x49, 0x46, 0x46]) &&
      startsWith([0x57, 0x45, 0x42, 0x50], 8))
  );
};

const REDRAW_SCALE = 2;

/**
 * `bytes` as FigCraft can decode them: raster files as they are; anything else (SVG, and formats
 * only the browser knows) drawn by the browser into a PNG at twice its size. `type` is the MIME
 * type the bytes came with.
 *
 * @param bytes - An image file.
 * @param type - The MIME type the bytes came with; SVG when it is missing or generic.
 * @returns The bytes, or a PNG the browser drew of them.
 */
export const decodable = async (bytes: Uint8Array, type: string) => {
  if (isRasterImage(bytes)) {
    return bytes;
  }

  const declared = type.split(";")[0]?.trim() ?? "";

  const mime =
    declared === "" || declared === "application/octet-stream"
      ? "image/svg+xml"
      : declared;

  const image = await loadImage(`data:${mime};base64,${toBase64(bytes)}`);

  return canvasPng((canvas) => {
    canvas.width = Math.ceil((image.naturalWidth || 300) * REDRAW_SCALE);
    canvas.height = Math.ceil((image.naturalHeight || 150) * REDRAW_SCALE);
    canvas
      .getContext("2d")
      ?.drawImage(image, 0, 0, canvas.width, canvas.height);
  });
};

const dataUriType = (uri: string) => uri.slice(5, uri.indexOf(","));

/** How long an image may take to download before it is left out, in milliseconds. */
export const IMAGE_TIMEOUT_MS = 10_000;

/**
 * Fetched without credentials; a cross-origin image without CORS fails. A slow or hanging host
 * fails after `timeoutMs`, so one image can't hold up the whole capture.
 *
 * @param url - The image's URL, `data:` URIs too.
 * @param timeoutMs - How long the download may take.
 * @returns A source for its bytes, `null` when the host answers with an error.
 */
export const urlSource =
  (url: string, timeoutMs = IMAGE_TIMEOUT_MS) =>
  async () => {
    if (url.startsWith("data:")) {
      return await decodable(dataUriBytes(url), dataUriType(url));
    }

    const response = await fetch(url, {
      mode: "cors",
      credentials: "omit",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      return null;
    }

    const bytes = new Uint8Array(await response.arrayBuffer());

    return await decodable(bytes, response.headers.get("content-type") ?? "");
  };

const decodedOnPage = (image: HTMLImageElement) => {
  if (!image.complete || image.naturalWidth <= 0) {
    return null;
  }

  try {
    return canvasPng((canvas) => {
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d")?.drawImage(image, 0, 0);
    });
  } catch {
    return null;
  }
};

/**
 * The image as decoded on the page, else (not loaded yet, or cross-origin, which taints the canvas)
 * fetched from its source.
 *
 * @param image - An `<img>` of the page.
 * @returns A source for its bytes.
 */
export const imageElementSource = (image: HTMLImageElement) => async () => {
  const decoded = decodedOnPage(image);

  if (decoded !== null) {
    return decoded;
  }

  const src = image.currentSrc || image.src;

  return src === "" ? null : await urlSource(src)();
};

/**
 * A `<canvas>` as it shows now, as a PNG.
 *
 * @param canvas - A canvas of the page.
 * @returns A source for its PNG bytes.
 */
export const canvasSource = (canvas: HTMLCanvasElement) => () =>
  dataUriBytes(canvas.toDataURL("image/png"));

const utf8Base64 = (text: string) => {
  let binary = "";

  for (const byte of new TextEncoder().encode(text)) {
    binary += String.fromCodePoint(byte);
  }

  return btoa(binary);
};

const SVG_PAINT = [
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "opacity",
  "color",
  "display",
  "visibility",
] as const;

const SVG_SCALE = 2;

/**
 * `svg` as a standalone document: each element with the paint the page's CSS gave it (an SVG
 * drawn as an image gets none of it, and `currentColor` would turn black), the root without the
 * page's positioning and at its size on the page, and the symbols its `<use>`s point to. An SVG
 * loaded as an image is parsed as XML, so the root declares its namespaces.
 *
 * @param svg - An `<svg>` of the page.
 * @param box - Its size on the page.
 * @returns The markup, or `null` when it can't be copied.
 */
export const standaloneSvg = (
  svg: Element,
  box: { readonly width: number; readonly height: number }
) => {
  const clone = svg.cloneNode(true);

  if (!isElement(clone)) {
    return null;
  }

  const originals = [svg, ...svg.querySelectorAll("*")];
  const copies = [clone, ...clone.querySelectorAll("*")];

  for (const [i, copy] of copies.entries()) {
    const original = originals[i];

    if (original !== undefined) {
      const computed = styleOf(original);
      copy.setAttribute(
        "style",
        SVG_PAINT.map(
          (property) => `${property}:${computed.getPropertyValue(property)}`
        ).join(";")
      );
    }
  }

  for (const script of clone.querySelectorAll("script")) {
    script.remove();
  }

  const referenced = [...clone.querySelectorAll("use")].flatMap((use) => {
    const id = (
      use.getAttribute("href") ??
      use.getAttribute("xlink:href") ??
      ""
    ).replace(/^#/u, "");

    if (id === "" || clone.querySelector(`#${CSS.escape(id)}`) !== null) {
      return [];
    }

    const symbol = svg.ownerDocument.querySelector(`#${CSS.escape(id)}`);

    return symbol === null ? [] : [symbol];
  });

  if (referenced.length > 0) {
    const defs = svg.ownerDocument.createElementNS(
      "http://www.w3.org/2000/svg",
      "defs"
    );

    defs.append(...referenced.map((symbol) => symbol.cloneNode(true)));
    clone.prepend(defs);
  }

  clone.setAttribute("width", String(box.width));
  clone.setAttribute("height", String(box.height));
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");

  return new XMLSerializer().serializeToString(clone);
};

/**
 * An inline `<svg>` rasterised as the page draws it, at its size on the page.
 *
 * @param svg - An `<svg>` of the page.
 * @returns A source for its PNG bytes, `null` when it has no size.
 */
export const inlineSvgSource = (svg: Element) => async () => {
  const box = svg.getBoundingClientRect();
  const markup = standaloneSvg(svg, box);

  if (markup === null || box.width <= 0 || box.height <= 0) {
    return null;
  }

  const image = await loadImage(
    `data:image/svg+xml;base64,${utf8Base64(markup)}`
  );

  return canvasPng((canvas) => {
    canvas.width = Math.ceil(box.width * SVG_SCALE);
    canvas.height = Math.ceil(box.height * SVG_SCALE);
    canvas
      .getContext("2d")
      ?.drawImage(image, 0, 0, canvas.width, canvas.height);
  });
};

/** The images a capture's paints use, once each, keyed by their SHA-1. */
export class ImageStore {
  readonly #images = new Map<string, ArchiveImage>();

  /**
   * An image paint for what `source` reads, or `null` when it reads nothing.
   *
   * @param source - Reads the image's bytes.
   * @param scaleMode - How the paint fits the image in its layer.
   * @returns The paint, or `null`.
   */
  async paint(source: ImageSource, scaleMode: ScaleMode) {
    try {
      const bytes = await source();

      if (!bytes || bytes.length === 0) {
        return null;
      }

      const hex = sha1Hex(bytes);

      if (!this.#images.has(hex)) {
        this.#images.set(hex, { hex, bytes });
      }

      return {
        type: "IMAGE",
        hashHex: hex,
        scaleMode,
        opacity: 1,
      } satisfies ImagePaint;
    } catch {
      return null;
    }
  }

  /**
   * Keep an image another frame captured.
   *
   * @param image - The image, keyed by its SHA-1.
   */
  add(image: ArchiveImage) {
    if (!this.#images.has(image.hex)) {
      this.#images.set(image.hex, image);
    }
  }

  /**
   * The pixel size of a stored image, or `null` when the browser can't decode it.
   *
   * @param hex - The image's SHA-1 in hex.
   * @returns Its width and height in pixels, or `null`.
   */
  async pixelSize(hex: string) {
    const image = this.#images.get(hex);

    if (!image) {
      return null;
    }

    try {
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(image.bytes)])
      );

      const size: Size = { w: bitmap.width, h: bitmap.height };
      bitmap.close();

      return size;
    } catch {
      return null;
    }
  }

  /**
   * Every stored image, for the `.fig` archive.
   *
   * @returns The images, each once.
   */
  values() {
    return this.#images.values();
  }
}

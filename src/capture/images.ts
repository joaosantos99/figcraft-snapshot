import type { Paint, ScaleMode } from "@/src/capture/model";
import type { ArchiveImage } from "@/src/fig/archive";

/** Where an image's bytes come from; `null` (or a throw) when they can't be read. */
export type ImageSource = () => Uint8Array | null | Promise<Uint8Array | null>;

/** The bytes of a base64 `data:` URI. */
export const dataUriBytes = (uri: string): Uint8Array => {
  const binary = atob(uri.slice(uri.indexOf(",") + 1));
  return Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0);
};

export const sha1Hex = async (bytes: Uint8Array): Promise<string> => {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-1", new Uint8Array(bytes))
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join(
    ""
  );
};

const canvasPng = (draw: (canvas: HTMLCanvasElement) => void): Uint8Array => {
  const canvas = document.createElement("canvas");
  draw(canvas);
  return dataUriBytes(canvas.toDataURL("image/png"));
};

/** How long an image may take to download before it is left out, in milliseconds. */
export const IMAGE_TIMEOUT_MS = 10_000;

/**
 * Fetched without credentials; a cross-origin image without CORS fails. A slow or hanging host
 * fails after `timeoutMs`, so one image can't hold up the whole capture.
 */
export const urlSource =
  (url: string, timeoutMs = IMAGE_TIMEOUT_MS): ImageSource =>
  async () => {
    if (url.startsWith("data:")) {
      return dataUriBytes(url);
    }
    const response = await fetch(url, {
      mode: "cors",
      credentials: "omit",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  };

/** The image as decoded on the page, else fetched from its source. */
export const imageElementSource =
  (image: HTMLImageElement): ImageSource =>
  async () => {
    if (image.complete && image.naturalWidth > 0) {
      try {
        return canvasPng((canvas) => {
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          canvas.getContext("2d")?.drawImage(image, 0, 0);
        });
      } catch {
        // A cross-origin image taints the canvas: try fetching it instead.
      }
    }
    const src = image.currentSrc || image.src;
    return src === "" ? null : await urlSource(src)();
  };

export const canvasSource =
  (canvas: HTMLCanvasElement): ImageSource =>
  () =>
    dataUriBytes(canvas.toDataURL("image/png"));

const loadImage = async (src: string): Promise<HTMLImageElement> => {
  const image = new Image();
  const { promise, resolve, reject } =
    Promise.withResolvers<HTMLImageElement>();
  image.addEventListener("load", () => {
    resolve(image);
  });
  image.addEventListener("error", () => {
    reject(new Error("the SVG did not load as an image"));
  });
  image.src = src;
  return await promise;
};

const utf8Base64 = (text: string): string => {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) {
    binary += String.fromCodePoint(byte);
  }
  return btoa(binary);
};

/** The SVG properties the page's CSS can set, which an SVG drawn as an image no longer gets. */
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

/** Rasterised at this many pixels per CSS pixel, so it stays sharp when zoomed. */
const SVG_SCALE = 2;

/**
 * `svg` as a standalone document: each element with the paint the page's CSS gave it (an SVG
 * drawn as an image gets none of it, and `currentColor` would turn black), the root without the
 * page's positioning and at its size on the page, and the symbols its `<use>`s point to.
 */
export const standaloneSvg = (
  svg: Element,
  box: { readonly width: number; readonly height: number }
): string | null => {
  const clone = svg.cloneNode(true);
  if (!(clone instanceof Element)) {
    return null;
  }
  const originals = [svg, ...svg.querySelectorAll("*")];
  const copies = [clone, ...clone.querySelectorAll("*")];
  for (const [i, copy] of copies.entries()) {
    const original = originals[i];
    if (original !== undefined) {
      const computed = getComputedStyle(original);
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
  const referenced = [...clone.querySelectorAll("use")]
    .map((use) =>
      (
        use.getAttribute("href") ??
        use.getAttribute("xlink:href") ??
        ""
      ).replace(/^#/u, "")
    )
    .filter(
      (id) => id !== "" && clone.querySelector(`#${CSS.escape(id)}`) === null
    )
    .map((id) => svg.ownerDocument.querySelector(`#${CSS.escape(id)}`))
    .filter((symbol) => symbol !== null);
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
  // An SVG loaded as an image is parsed as XML: it needs its namespaces.
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
  return new XMLSerializer().serializeToString(clone);
};

/** An inline `<svg>` rasterised as the page draws it, at its size on the page. */
export const inlineSvgSource =
  (svg: Element): ImageSource =>
  async () => {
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

  /** An image paint for what `source` reads, or `null` when it reads nothing. */
  async paint(
    source: ImageSource,
    scaleMode: ScaleMode
  ): Promise<Paint | null> {
    try {
      const bytes = await source();
      if (!bytes || bytes.length === 0) {
        return null;
      }
      const hex = await sha1Hex(bytes);
      if (!this.#images.has(hex)) {
        this.#images.set(hex, { hex, bytes });
      }
      return { type: "IMAGE", hashHex: hex, scaleMode, opacity: 1 };
    } catch {
      return null;
    }
  }

  values(): IterableIterator<ArchiveImage> {
    return this.#images.values();
  }
}

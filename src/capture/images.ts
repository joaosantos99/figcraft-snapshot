import type { Rect, Size } from "@/src/capture/background-image";
import { isElement, styleOf } from "@/src/capture/dom";
import type { ImagePaint, Rgba, ScaleMode } from "@/src/capture/model";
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

const base64Bytes = (base64: string) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.codePointAt(i) ?? 0;
  }

  return bytes;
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
    return base64Bytes(body);
  }

  return percentBytes(body);
};

/**
 * The SHA-1 of `bytes` in lowercase hex, the name an image is stored under in the `.fig` file.
 *
 * @param bytes - The image file.
 * @returns 40 hex digits.
 */
export const sha1Hex = async (bytes: Uint8Array) =>
  Array.from(await sha1(bytes), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");

/**
 * Encodes a canvas as PNG without changing its dimensions.
 * @param canvas - The canvas containing the image.
 * @returns The PNG bytes, or `null` if the canvas cannot be encoded.
 */
export const pngBytes = async (canvas: HTMLCanvasElement) => {
  const { promise, resolve } = Promise.withResolvers<Blob | null>();
  canvas.toBlob(resolve, "image/png");
  const blob = await promise;

  return blob && new Uint8Array(await blob.arrayBuffer());
};

const canvasPng = async (draw: (canvas: HTMLCanvasElement) => void) => {
  const canvas = document.createElement("canvas");
  draw(canvas);

  return await pngBytes(canvas);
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

const MASK_SCALE = 2;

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

  return await canvasPng((canvas) => {
    canvas.width = Math.ceil((image.naturalWidth || 300) * REDRAW_SCALE);
    canvas.height = Math.ceil((image.naturalHeight || 150) * REDRAW_SCALE);
    canvas
      .getContext("2d")
      ?.drawImage(image, 0, 0, canvas.width, canvas.height);
  });
};

const dataUriType = (uri: string) => uri.slice(5, uri.indexOf(","));

/** An image file as it was fetched, and the MIME type it came with. */
export interface FetchedImage {
  readonly bytes: Uint8Array;
  readonly type: string;
}

/** How long an image may take to download before it is left out, in milliseconds. */
export const IMAGE_TIMEOUT_MS = 10_000;

const fetchedImage = async (url: string, timeoutMs: number) => {
  if (url.startsWith("data:")) {
    return { bytes: dataUriBytes(url), type: dataUriType(url) };
  }

  const response = await fetch(url, {
    mode: "cors",
    credentials: "omit",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    return null;
  }

  return {
    bytes: new Uint8Array(await response.arrayBuffer()),
    type: response.headers.get("content-type") ?? "",
  } satisfies FetchedImage;
};

/**
 * The bytes of the image file at a URL, as FigCraft decodes them; `null` when there are none.
 */
export type FileBytes = (url: string) => Promise<Uint8Array | null>;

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
    const image = await fetchedImage(url, timeoutMs);

    return image && (await decodable(image.bytes, image.type));
  };

const readUrl = async (url: string) => await urlSource(url)();

/**
 * A box of `color` cut to the shape of the mask image, as a PNG at twice the box's size:
 * how the browser draws an element painted only by its background colour through `mask-image`,
 * as pages draw icons (`mask: url(menu.svg)` on a coloured `<span>`). The
 * mask's alpha decides what shows, and an SVG mask scales as a vector to where `place` puts it.
 *
 * @param file - The mask image's file, as {@link ImageStore.fetched} reads it.
 * @param color - The colour that shows through it.
 * @param box - The element's size.
 * @param place - Where the mask is drawn in the box, given its own size (`null` without one).
 * @returns A source for the PNG's bytes.
 */
export const maskedColorSource =
  (
    file: Promise<FetchedImage | null>,
    color: Rgba,
    box: Size,
    place: (natural: Size | null) => Rect
  ) =>
  async () => {
    const fetched = await file;

    if (fetched === null || box.w <= 0 || box.h <= 0) {
      return null;
    }

    const declared = fetched.type.split(";")[0]?.trim() ?? "";

    const mime =
      isRasterImage(fetched.bytes) || declared.startsWith("image/")
        ? declared || "image/png"
        : "image/svg+xml";

    const image = await loadImage(
      `data:${mime};base64,${toBase64(fetched.bytes)}`
    );

    const rect = place(
      image.naturalWidth > 0 && image.naturalHeight > 0
        ? { w: image.naturalWidth, h: image.naturalHeight }
        : null
    );

    return await canvasPng((canvas) => {
      canvas.width = Math.ceil(box.w * MASK_SCALE);
      canvas.height = Math.ceil(box.h * MASK_SCALE);
      const context = canvas.getContext("2d");

      if (context === null) {
        return;
      }

      context.drawImage(
        image,
        rect.x * MASK_SCALE,
        rect.y * MASK_SCALE,
        rect.w * MASK_SCALE,
        rect.h * MASK_SCALE
      );
      context.globalCompositeOperation = "source-in";
      context.fillStyle = `rgba(${color.r * 255}, ${color.g * 255}, ${color.b * 255}, ${color.a})`;
      context.fillRect(0, 0, canvas.width, canvas.height);
    });
  };

const decodedOnPage = async (image: HTMLImageElement) => {
  if (!image.complete || image.naturalWidth <= 0) {
    return null;
  }

  try {
    return await canvasPng((canvas) => {
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d")?.drawImage(image, 0, 0);
    });
  } catch {
    return null;
  }
};

/**
 * How long the file of an `<img>` the page shows may take to come back before the image is drawn
 * into a PNG instead: the page just loaded that file, so the browser hands it over from its
 * cache in a few milliseconds, and a host that has to be asked again is not waited for.
 */
export const SHOWN_FILE_MS = 250;

const within = async <T>(value: Promise<T>, ms: number) => {
  const { promise: timeout, resolve } = Promise.withResolvers<undefined>();

  const timer = setTimeout(() => {
    resolve(undefined);
  }, ms);

  const first = await Promise.race([value, timeout]);

  clearTimeout(timer);

  return first;
};

/**
 * The image as the page loaded it: its file, which FigCraft decodes as it is, so a photo stays
 * the JPEG it was instead of a PNG several times its size; else the image drawn by the browser
 * into a PNG (a file the browser knows but FigCraft doesn't, or one its host won't hand over
 * again), else fetched from its source (an image still loading, or cross-origin, which taints
 * the canvas).
 *
 * @param image - An `<img>` of the page.
 * @param fileAt - Reads the bytes of the file at a URL.
 * @returns A source for its bytes.
 */
export const imageElementSource =
  (image: HTMLImageElement, fileAt: FileBytes = readUrl) =>
  async () => {
    const src = image.currentSrc || image.src;
    const file = src === "" ? null : fileAt(src).catch(() => null);
    const shown = file && (await within(file, SHOWN_FILE_MS));

    if (shown && isRasterImage(shown)) {
      return shown;
    }

    const decoded = await decodedOnPage(image);

    if (decoded !== null) {
      return decoded;
    }

    return file ? await file : null;
  };

const HAVE_CURRENT_DATA = 2;

const videoFrame = async (video: HTMLVideoElement) => {
  if (video.readyState < HAVE_CURRENT_DATA || video.videoWidth <= 0) {
    return null;
  }

  try {
    return await canvasPng((canvas) => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d")?.drawImage(video, 0, 0);
    });
  } catch {
    return null;
  }
};

/**
 * A `<video>`'s frame as it shows now, else (no frame yet, or cross-origin, which taints the
 * canvas) its poster, fetched from its source.
 *
 * @param video - A video of the page.
 * @param fileAt - Reads the bytes of the file at a URL.
 * @returns A source for its bytes.
 */
export const videoSource =
  (video: HTMLVideoElement, fileAt: FileBytes = readUrl) =>
  async () => {
    const frame = await videoFrame(video);

    if (frame !== null) {
      return frame;
    }

    return video.poster === "" ? null : await fileAt(video.poster);
  };

const isBlank = (canvas: HTMLCanvasElement) => {
  if (canvas.width === 0 || canvas.height === 0) {
    return true;
  }

  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  const context = copy.getContext("2d", { willReadFrequently: true });

  if (context === null) {
    return false;
  }

  context.drawImage(canvas, 0, 0);
  const { data } = context.getImageData(0, 0, copy.width, copy.height);

  for (let alpha = 3; alpha < data.length; alpha += 4) {
    if (data[alpha] !== 0) {
      return false;
    }
  }

  return true;
};

/**
 * A `<canvas>` as it shows now, as a PNG; `null` when it reads back blank, as a WebGL canvas does
 * once the browser has shown its frame (it keeps no pixels to read without
 * `preserveDrawingBuffer`).
 *
 * @param canvas - A canvas of the page.
 * @returns A source for its PNG bytes.
 */
export const canvasSource = (canvas: HTMLCanvasElement) => async () =>
  isBlank(canvas) ? null : await pngBytes(canvas);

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
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "letter-spacing",
  "word-spacing",
  "text-anchor",
  "dominant-baseline",
  "clip-path",
  "mask",
  "filter",
  "marker-start",
  "marker-mid",
  "marker-end",
  "vector-effect",
] as const;

const SVG_SCALE = 2;

type SvgLookup = (id: string) => Element | null;

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const XLINK_NAMESPACE = "http://www.w3.org/1999/xlink";
const SVG_FRAGMENT_URL = /url\(\s*["']?#(?<id>[^"')]+)["']?\s*\)/gu;

const externalSpriteUrl = (svg: Element, href: string) => {
  if (href.startsWith("#")) {
    return null;
  }

  try {
    const url = new URL(href, svg.baseURI);

    const origin =
      svg.ownerDocument.defaultView?.origin ??
      new URL(svg.ownerDocument.URL).origin;

    return url.hash && /^https?:$/u.test(url.protocol) && url.origin === origin
      ? { src: url.href.slice(0, -url.hash.length), id: url.hash.slice(1) }
      : null;
  } catch {
    return null;
  }
};

const readSprite = async (url: string) => {
  try {
    const response = await fetch(url, {
      mode: "same-origin",
      credentials: "same-origin",
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    });

    if (response.ok) {
      const doc = new DOMParser().parseFromString(
        await response.text(),
        "image/svg+xml"
      );

      return doc.documentElement.namespaceURI === SVG_NAMESPACE ? doc : null;
    }
  } catch {
    return null;
  }

  return null;
};

const svgHref = (el: Element) =>
  el.getAttribute("href") ??
  el.getAttributeNS(XLINK_NAMESPACE, "href") ??
  el.getAttribute("xlink:href");

const isSvgTree = (node: Node): node is Document | DocumentFragment | Element =>
  node.nodeType === Node.DOCUMENT_NODE ||
  node.nodeType === Node.DOCUMENT_FRAGMENT_NODE ||
  node.nodeType === Node.ELEMENT_NODE;

const addSvgDefinitions = async (svg: Element, clone: Element) => {
  const tree = svg.getRootNode();

  const lookup: SvgLookup = (id) =>
    id !== "" && isSvgTree(tree)
      ? tree.querySelector(`#${CSS.escape(id)}`)
      : null;

  const defs = svg.ownerDocument.createElementNS(SVG_NAMESPACE, "defs");
  const added = new Map<Element, string>();

  const ids = new Set([
    clone.id,
    ...[...clone.querySelectorAll("[id]")].map((el) => el.id),
  ]);

  const pending: {
    readonly branch: Element;
    readonly find: SvgLookup;
    readonly local: boolean;
  }[] = [];

  let sequence = 0;

  const include = (id: string, find: SvgLookup, local: boolean) => {
    if (local && ids.has(id)) {
      return id;
    }

    const target = find(id);

    if (target?.namespaceURI !== SVG_NAMESPACE || target === svg) {
      return id;
    }

    const existing = added.get(target);

    if (existing !== undefined) {
      return existing;
    }

    let name = `figcraft-sprite-${sequence}`;

    while (ids.has(name)) {
      sequence += 1;
      name = `figcraft-sprite-${sequence}`;
    }

    sequence += 1;

    const copy = target.cloneNode(true);

    if (!isElement(copy)) {
      return id;
    }

    added.set(target, name);
    ids.add(name);
    copy.id = name;

    for (const el of copy.querySelectorAll("[id]")) {
      el.removeAttribute("id");
    }

    defs.append(copy);
    pending.push({ branch: copy, find, local });

    return name;
  };

  const rewrite = (branch: Element, find: SvgLookup, local: boolean) => {
    for (const el of [branch, ...branch.querySelectorAll("*")]) {
      for (const attr of el.attributes) {
        attr.value =
          attr.localName === "href" && attr.value.startsWith("#")
            ? `#${include(attr.value.slice(1), find, local)}`
            : attr.value.replaceAll(
                SVG_FRAGMENT_URL,
                (_, id: string) => `url(#${include(id, find, local)})`
              );
      }
    }
  };

  rewrite(clone, lookup, true);

  for (const { branch, find, local } of pending) {
    rewrite(branch, find, local);
  }

  const external = [
    ...clone.querySelectorAll("use"),
    ...defs.querySelectorAll("use"),
  ].flatMap((use) => {
    const reference = externalSpriteUrl(svg, svgHref(use) ?? "");

    return reference === null ? [] : [{ use, ...reference }];
  });

  const sources = new Map(
    await Promise.all(
      [...new Set(external.map(({ src }) => src))].map(
        async (src) => [src, await readSprite(src)] as const
      )
    )
  );

  const localCount = pending.length;

  for (const { use, src, id } of external) {
    const sprite = sources.get(src);

    const find = (key: string) =>
      sprite?.querySelector(`#${CSS.escape(key)}`) ?? null;

    if (find(id)?.namespaceURI === SVG_NAMESPACE) {
      use.removeAttributeNS(XLINK_NAMESPACE, "href");
      use.removeAttribute("xlink:href");
      use.setAttribute("href", `#${include(id, find, false)}`);
    }
  }

  for (let i = localCount; i < pending.length; i += 1) {
    const entry = pending[i];

    if (entry !== undefined) {
      rewrite(entry.branch, entry.find, entry.local);
    }
  }

  if (defs.hasChildNodes()) {
    clone.prepend(defs);
  }

  return ![...sources.values()].some(
    (sprite) => sprite !== null && sprite.querySelector("style, link") !== null
  );
};

/**
 * `svg` as a detached, standalone element: each element with the paint and font the page's CSS gave it
 * (an SVG drawn as an image gets none of it: `currentColor` would turn black, and `<text>` would
 * fall back to a 16px serif), the root without the
 * page's positioning and at its size on the page, and the symbols its `<use>`s point to. An SVG
 * loaded as an image is parsed as XML, so the root declares its namespaces.
 *
 * @param svg - An `<svg>` of the page.
 * @param box - Its size on the page.
 * @returns The detached element and whether its external styles can be read, or `null`.
 */
export const standaloneSvgElement = async (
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

  const canVectorize = await addSvgDefinitions(svg, clone);

  for (const script of clone.querySelectorAll("script")) {
    script.remove();
  }

  clone.setAttribute("width", String(box.width));
  clone.setAttribute("height", String(box.height));
  clone.setAttribute("xmlns", SVG_NAMESPACE);
  clone.setAttribute("xmlns:xlink", XLINK_NAMESPACE);

  return { element: clone, canVectorize };
};

/**
 * Serializes a standalone copy of an SVG with the definitions its instances need.
 *
 * @param svg - An `<svg>` of the page.
 * @param box - Its size on the page.
 * @returns The standalone markup, or `null` when it can't be copied.
 */
export const standaloneSvg = async (
  svg: Element,
  box: { readonly width: number; readonly height: number }
) => {
  const clone = await standaloneSvgElement(svg, box);

  return clone && new XMLSerializer().serializeToString(clone.element);
};

/**
 * An inline `<svg>` rasterised as the page draws it, at its size on the page.
 *
 * @param svg - An `<svg>` of the page.
 * @param standalone - A detached copy already prepared for the same SVG, if available.
 * @returns A source for its PNG bytes, `null` when it has no size.
 */
export const inlineSvgSource =
  (svg: Element, standalone?: Element | null) => async () => {
    const box = svg.getBoundingClientRect();

    const markup = standalone
      ? new XMLSerializer().serializeToString(standalone)
      : await standaloneSvg(svg, box);

    if (markup === null || box.width <= 0 || box.height <= 0) {
      return null;
    }

    const image = await loadImage(
      `data:image/svg+xml;base64,${utf8Base64(markup)}`
    );

    return await canvasPng((canvas) => {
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
  readonly #fetches = new Map<string, Promise<FetchedImage | null>>();
  readonly #files = new Map<string, Promise<Uint8Array | null>>();

  /**
   * The file at `url` as it was fetched, downloaded once per capture however many layers use it.
   *
   * @param url - The image's URL, `data:` URIs too.
   * @returns The file and its MIME type, `null` when the host answers with an error.
   */
  async fetched(url: string) {
    let fetch = this.#fetches.get(url);

    if (fetch === undefined) {
      fetch = fetchedImage(url, IMAGE_TIMEOUT_MS);
      this.#fetches.set(url, fetch);
    }

    return await fetch;
  }

  /**
   * The bytes of the image file at `url` as FigCraft decodes them, read once per capture.
   *
   * @param url - The image's URL, `data:` URIs too.
   * @returns The bytes, `null` when there are none.
   */
  readonly file: FileBytes = async (url) => {
    let file = this.#files.get(url);

    if (file === undefined) {
      file = this.fetched(url).then(
        async (image) => image && (await decodable(image.bytes, image.type))
      );
      this.#files.set(url, file);
    }

    return await file;
  };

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

      const hex = await sha1Hex(bytes);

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

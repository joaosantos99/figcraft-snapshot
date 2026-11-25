/** The operating system family, which decides the fonts CSS keywords stand for. */
export type Platform = "apple" | "windows" | "other";

const SYSTEM_UI: Readonly<Record<Platform, string | null>> = {
  apple: "SF Pro",
  windows: "Segoe UI",
  other: null,
};

const SYSTEM_KEYWORDS = new Set([
  "-apple-system",
  "blinkmacsystemfont",
  "system-ui",
  "ui-sans-serif",
]);

const GENERIC = new Map([
  ["sans-serif", { apple: "Helvetica", windows: "Arial", other: "Arial" }],
  [
    "serif",
    { apple: "Times", windows: "Times New Roman", other: "Times New Roman" },
  ],
  ["monospace", { apple: "Menlo", windows: "Consolas", other: "Courier New" }],
  [
    "ui-monospace",
    { apple: "SF Mono", windows: "Consolas", other: "Courier New" },
  ],
  [
    "ui-serif",
    { apple: "New York", windows: "Times New Roman", other: "Times New Roman" },
  ],
  ["ui-rounded", { apple: "SF Pro Rounded", windows: "Arial", other: "Arial" }],
  [
    "cursive",
    {
      apple: "Apple Chancery",
      windows: "Comic Sans MS",
      other: "Comic Sans MS",
    },
  ],
  ["fantasy", { apple: "Papyrus", windows: "Impact", other: "Impact" }],
]);

/**
 * The families in a CSS `font-family` list, unquoted.
 *
 * @param fontFamily - A computed `font-family`.
 * @returns The families in order, without quotes or empty entries.
 */
export const familyList = (fontFamily: string) =>
  fontFamily
    .split(",")
    .map((family) => family.trim().replaceAll(/^["']|["']$/gu, ""))
    .filter((family) => family !== "");

/**
 * The family the browser drew a `font-family` list with: the first one it has, with the system UI
 * keywords and the generic families named as the concrete fonts they stand for on `platform`.
 * FigCraft can't look up a CSS keyword, and draws a family it lacks in a fallback that also loses
 * the weight.
 *
 * @param fontFamily - A computed `font-family`.
 * @param platform - The platform the page is shown on.
 * @param isAvailable - Whether the page's document has a family.
 * @returns The family name, `Arial` at worst.
 */
export const pickFamily = (
  fontFamily: string,
  platform: Platform,
  isAvailable: (family: string) => boolean
) => {
  for (const family of familyList(fontFamily)) {
    const key = family.toLowerCase();
    const generic = GENERIC.get(key);

    if (SYSTEM_KEYWORDS.has(key)) {
      const system = SYSTEM_UI[platform];

      if (system !== null) {
        return system;
      }
    } else if (generic !== undefined) {
      return generic[platform];
    } else if (isAvailable(family)) {
      return family;
    }
  }

  return GENERIC.get("sans-serif")?.[platform] ?? "Arial";
};

/**
 * The platform a browser runs on.
 *
 * @param userAgent - The browser's `navigator.userAgent`.
 * @returns `apple`, `windows` or `other`.
 */
export const platformOf = (userAgent: string) => {
  if (/Mac|iPhone|iPad|iPod/u.test(userAgent)) {
    return "apple";
  }

  return /Windows/u.test(userAgent) ? "windows" : "other";
};

const SAMPLE = "mmmmmmmmmmlli1WQ@#";
const BASELINES = ["monospace", "serif"] as const;

const contexts = new WeakMap<Document, CanvasRenderingContext2D | null>();
const found = new WeakMap<Document, Map<string, boolean>>();

const contextOf = (doc: Document) => {
  if (!contexts.has(doc)) {
    contexts.set(doc, doc.createElement("canvas").getContext("2d"));
  }

  return contexts.get(doc) ?? null;
};

/** The parts of a computed style that pick the font text is drawn in. */
export type FontStyle = Pick<
  CSSStyleDeclaration,
  "fontStyle" | "fontWeight" | "fontSize" | "fontFamily"
>;

/**
 * How wide `text` is in `style`'s font, as `doc` draws it; `null` without a canvas.
 *
 * @param text - The text to measure.
 * @param style - The computed style it is drawn in.
 * @param doc - The document whose fonts apply.
 * @returns The width in pixels, or `null`.
 */
export const textWidth = (
  text: string,
  style: FontStyle,
  doc: Document = document
) => {
  const context = contextOf(doc);

  if (!context) {
    return null;
  }

  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

  return context.measureText(text).width;
};

/**
 * Whether `doc` has `family`, installed or loaded as a web font: text in it measures differently
 * from the generic fallbacks it would otherwise get. Each document has its own web fonts, so a
 * same-site iframe's are looked up in its own document.
 *
 * @param family - A family name, unquoted.
 * @param doc - The document whose fonts apply.
 * @returns Whether the family is there; `true` without a canvas to measure with.
 */
export const isFontAvailable = (family: string, doc: Document = document) => {
  const known = found.get(doc) ?? new Map<string, boolean>();
  found.set(doc, known);
  const cached = known.get(family);

  if (cached !== undefined) {
    return cached;
  }

  const context = contextOf(doc);

  if (!context) {
    return true;
  }

  const width = (font: string) => {
    context.font = font;

    return context.measureText(SAMPLE).width;
  };

  const quoted = `"${family.replaceAll('"', "")}"`;

  const has = BASELINES.some(
    (generic) =>
      width(`32px ${quoted}, ${generic}`) !== width(`32px ${generic}`)
  );

  known.set(family, has);

  return has;
};

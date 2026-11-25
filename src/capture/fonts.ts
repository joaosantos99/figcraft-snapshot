export type Platform = "apple" | "windows" | "other";

/** The platform's UI font, which `-apple-system`, `system-ui` and their kin stand for. */
const SYSTEM_UI: Readonly<Record<Platform, string | null>> = {
  apple: "SF Pro",
  windows: "Segoe UI",
  other: null,
};

/** CSS keywords that name the platform's UI font rather than a family. */
const SYSTEM_KEYWORDS = new Set([
  "-apple-system",
  "blinkmacsystemfont",
  "system-ui",
  "ui-sans-serif",
]);

/** Concrete families for the CSS generic families, per platform. */
const GENERIC: Readonly<Record<string, Readonly<Record<Platform, string>>>> = {
  "sans-serif": { apple: "Helvetica", windows: "Arial", other: "Arial" },
  serif: {
    apple: "Times",
    windows: "Times New Roman",
    other: "Times New Roman",
  },
  monospace: { apple: "Menlo", windows: "Consolas", other: "Courier New" },
  "ui-monospace": {
    apple: "SF Mono",
    windows: "Consolas",
    other: "Courier New",
  },
  "ui-serif": {
    apple: "New York",
    windows: "Times New Roman",
    other: "Times New Roman",
  },
  "ui-rounded": { apple: "SF Pro Rounded", windows: "Arial", other: "Arial" },
  cursive: {
    apple: "Apple Chancery",
    windows: "Comic Sans MS",
    other: "Comic Sans MS",
  },
  fantasy: { apple: "Papyrus", windows: "Impact", other: "Impact" },
};

/** The families in a CSS `font-family` list, unquoted. */
export const familyList = (fontFamily: string): string[] =>
  fontFamily
    .split(",")
    .map((family) => family.trim().replaceAll(/^["']|["']$/gu, ""))
    .filter((family) => family !== "");

/**
 * The family the browser drew a `font-family` list with: the first one it has, with the system UI
 * keywords and the generic families named as the concrete fonts they stand for on `platform`.
 * FigCraft can't look up a CSS keyword, and draws a family it lacks in a fallback that also loses
 * the weight.
 */
export const pickFamily = (
  fontFamily: string,
  platform: Platform,
  isAvailable: (family: string) => boolean
): string => {
  for (const family of familyList(fontFamily)) {
    const key = family.toLowerCase();
    if (SYSTEM_KEYWORDS.has(key)) {
      const system = SYSTEM_UI[platform];
      if (system !== null) {
        return system;
      }
    } else if (GENERIC[key] !== undefined) {
      return GENERIC[key][platform];
    } else if (isAvailable(family)) {
      return family;
    }
  }
  return GENERIC["sans-serif"]?.[platform] ?? "Arial";
};

export const platformOf = (userAgent: string): Platform => {
  if (/Mac|iPhone|iPad|iPod/u.test(userAgent)) {
    return "apple";
  }
  return /Windows/u.test(userAgent) ? "windows" : "other";
};

const SAMPLE = "mmmmmmmmmmlli1WQ@#";
const BASELINES = ["monospace", "serif"] as const;

/** A canvas to measure text with, and what it found, per document: each has its own fonts. */
const contexts = new WeakMap<Document, CanvasRenderingContext2D | null>();
const found = new WeakMap<Document, Map<string, boolean>>();

/** A canvas context to measure text with, one per document so its web fonts apply. */
const contextOf = (doc: Document): CanvasRenderingContext2D | null => {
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

/** How wide `text` is in `style`'s font, as `doc` draws it; `null` without a canvas. */
export const textWidth = (
  text: string,
  style: FontStyle,
  doc: Document = document
): number | null => {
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
 */
export const isFontAvailable = (
  family: string,
  doc: Document = document
): boolean => {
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
  const width = (font: string): number => {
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

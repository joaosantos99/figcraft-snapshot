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

let context: CanvasRenderingContext2D | null | undefined;
const available = new Map<string, boolean>();

/**
 * Whether the browser has `family`, installed or loaded as a web font: text in it measures
 * differently from the generic fallbacks it would otherwise get.
 */
export const isFontAvailable = (family: string): boolean => {
  const known = available.get(family);
  if (known !== undefined) {
    return known;
  }
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) {
    return true;
  }
  const width = (font: string): number => {
    if (context) {
      context.font = font;
      return context.measureText(SAMPLE).width;
    }
    return 0;
  };
  const quoted = `"${family.replaceAll('"', "")}"`;
  const found = BASELINES.some(
    (generic) =>
      width(`32px ${quoted}, ${generic}`) !== width(`32px ${generic}`)
  );
  available.set(family, found);
  return found;
};

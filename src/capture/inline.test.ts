import { describe, expect, it } from "@effect/vitest";

import {
  composeText,
  lineNumberer,
  styleRuns,
  transformOwned,
} from "@/src/capture/inline";
import type { ComposeItem } from "@/src/capture/inline";
import type { CharacterStyle } from "@/src/capture/model";

/** A piece whose visible characters all sit on `line`. */
const onLine = (text: string, line: number): ComposeItem => ({
  text,
  lines: Array.from(text, (char) => (/\s/u.test(char) ? null : line)),
});

const BASE: CharacterStyle = {
  family: "Archivo",
  style: "SemiBold",
  size: 72,
  letterSpacing: { value: 0, units: "PIXELS" },
  case: "ORIGINAL",
  decoration: "NONE",
  color: { r: 0, g: 0, b: 0, a: 1 },
};

describe(composeText, () => {
  it("collapses whitespace across pieces as CSS does", () => {
    // GIVEN a heading split into a text node, a span and a text node, with spaces and newlines
    const items = [
      onLine("\n  Interface design, ", 0),
      onLine("rebuilt", 0),
      onLine("  in pure Rust.\n", 0),
    ];

    // WHEN composing them
    const text = composeText(items);

    // THEN runs of whitespace become one space and the ends are trimmed
    expect(text.chars).toBe("Interface design, rebuilt in pure Rust.");
  });

  it("breaks the line where the browser wrapped it", () => {
    // GIVEN text whose last words the browser put on a second line
    const items = [
      onLine("Interface design, ", 0),
      onLine("rebuilt", 0),
      onLine(" in", 1),
      onLine(" pure Rust.", 1),
    ];

    // WHEN composing them
    const text = composeText(items);

    // THEN the space at the wrap becomes a line break
    expect(text.chars).toBe("Interface design, rebuilt\nin pure Rust.");
  });

  it("turns a <br> into a line break without the spaces around it", () => {
    // GIVEN two lines split by a <br>
    const items: ComposeItem[] = [
      onLine("Line one ", 0),
      "break",
      onLine(" Line two", 1),
    ];

    // WHEN composing them
    const text = composeText(items);

    // THEN there is one line break and no stray space
    expect(text.chars).toBe("Line one\nLine two");
  });

  it("records which piece each UTF-16 unit came from", () => {
    // GIVEN a word, a styled word and an emoji, which takes two UTF-16 units
    const items = [onLine("go ", 0), onLine("far", 0), onLine(" 🚀", 0)];

    // WHEN composing them
    const text = composeText(items);

    // THEN every unit names its piece, the emoji twice
    expect(text.owners).toStrictEqual([0, 0, 0, 1, 1, 1, 2, 2, 2]);
  });
});

describe(transformOwned, () => {
  it("applies each piece's text-transform and keeps the owners in step", () => {
    // GIVEN plain text then an uppercased word with a character that grows when uppercased
    const text = { chars: "a straße", owners: [0, 0, 1, 1, 1, 1, 1, 1] };

    // WHEN transforming it
    const shown = transformOwned(text, (owner) =>
      owner === 1 ? "uppercase" : "none"
    );

    // THEN only the second piece changes, and its owners cover the longer text
    expect(shown).toStrictEqual({
      chars: "a STRASSE",
      owners: [0, 0, 1, 1, 1, 1, 1, 1, 1],
    });
  });
});

describe(styleRuns, () => {
  it("names nothing when every piece has the base style", () => {
    // GIVEN owners whose styles are all the base style
    const owners = [0, 0, 1, 1];

    // WHEN computing the style runs
    const runs = styleRuns(owners, () => BASE, BASE);

    // THEN there are no ids and no styles
    expect(runs).toStrictEqual({ ids: [], styles: [] });
  });

  it("gives each different style one id, reused by every unit with it", () => {
    // GIVEN black text, a green word, and black text again
    const green = { ...BASE, color: { r: 0, g: 0.5, b: 0.3, a: 1 } };
    const owners = [0, 0, 1, 1, 2];

    // WHEN computing the style runs
    const runs = styleRuns(
      owners,
      (owner) => (owner === 1 ? green : BASE),
      BASE
    );

    // THEN the green units get id 1 and the table holds the green style
    expect(runs).toStrictEqual({ ids: [0, 0, 1, 1, 0], styles: [green] });
  });
});

describe(lineNumberer, () => {
  it("starts a new line under tight leading, where glyph boxes overlap the next line", () => {
    // GIVEN 78px-tall glyph boxes on a 72px line height
    const place = lineNumberer();
    const boxes = [
      { top: 0, bottom: 78 },
      { top: 0, bottom: 78 },
      { top: 72, bottom: 150 },
    ];

    // WHEN numbering their lines
    const lines = boxes.map(place);

    // THEN the third box is on the second line
    expect(lines).toStrictEqual([0, 0, 1]);
  });

  it("keeps a bigger font on the same line", () => {
    // GIVEN 16px text followed by 24px text on the same baseline, which starts higher
    const place = lineNumberer();
    const boxes = [
      { top: 10, bottom: 30 },
      { top: 2, bottom: 32 },
      { top: 10, bottom: 30 },
    ];

    // WHEN numbering their lines
    const lines = boxes.map(place);

    // THEN all three are on line 0
    expect(lines).toStrictEqual([0, 0, 0]);
  });
});

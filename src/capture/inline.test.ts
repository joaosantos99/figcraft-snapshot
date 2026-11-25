// @vitest-environment happy-dom
import { describe, expect, it } from "@effect/vitest";

import {
  clippedToNothing,
  composeText,
  inlineItems,
  lineNumberer,
  showsNothing,
  styleRuns,
  transformOwned,
} from "@/src/capture/inline";
import type { ClipBoxStyle, ComposeItem } from "@/src/capture/inline";
import type { CharacterStyle } from "@/src/capture/model";

// A computed style that clips in `overflow` and has no borders, for the tests below.
const clipStyle = (overflow: string) =>
  ({
    overflowX: overflow,
    overflowY: overflow,
    borderTopWidth: "0px",
    borderRightWidth: "0px",
    borderBottomWidth: "0px",
    borderLeftWidth: "0px",
  }) satisfies ClipBoxStyle;

// A piece whose visible characters all sit on `line`.
const onLine = (text: string, line: number) =>
  ({
    text,
    lines: Array.from(text, (char) => (/\s/u.test(char) ? null : line)),
  }) satisfies ComposeItem;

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

  it("keeps the spaces and line feeds of preformatted text", () => {
    // GIVEN a code block's text, indented and with a blank line, under white-space: pre
    const items = [
      { ...onLine("  if (x) {\n    go();\n\n  }\n", 0), whiteSpace: "pre" },
    ];

    // WHEN composing them
    const text = composeText(items);

    // THEN every space and line feed stays, but the last line feed draws no line
    expect(text.chars).toBe("  if (x) {\n    go();\n\n  }");
  });

  it("keeps line feeds but collapses spaces under pre-line", () => {
    // GIVEN text with runs of spaces around a line feed under white-space: pre-line
    const items = [
      { ...onLine("one   two  \n   three", 0), whiteSpace: "pre-line" },
    ];

    // WHEN composing them
    const text = composeText(items);

    // THEN spaces collapse, and the ones next to the line feed go
    expect(text.chars).toBe("one two\nthree");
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

describe(showsNothing, () => {
  it("sees a run clipped to a sliver as showing nothing", () => {
    // GIVEN the box a screen-reader-only run reports: full width in a 1px box
    const hidden = showsNothing({ width: 45.9, height: 1, right: 0 }, 0);

    // THEN the page shows no text and neither should the paste
    expect(hidden).toBeTruthy();
  });

  it("sees a run drawn wholly left of the page as showing nothing", () => {
    // GIVEN the box of text a hanging indent drew at −9999px
    const hidden = showsNothing({ width: 117, height: 20, right: -9882 }, 0);

    expect(hidden).toBeTruthy();
  });

  it("keeps a run off the viewport's left only while the page is scrolled that far", () => {
    // GIVEN the same box, with the page scrolled 500px right of its start
    const hidden = showsNothing({ width: 117, height: 20, right: -9882 }, 500);

    // THEN the run is still left of the page's own canvas
    expect(hidden).toBeTruthy();
  });

  it("keeps a run that reaches back onto the page", () => {
    // GIVEN a box whose right edge is at −1px, with the page scrolled 50px right
    const hidden = showsNothing({ width: 40, height: 20, right: -1 }, 50);

    // THEN 49px of it are on the page's canvas
    expect(hidden).toBeFalsy();
  });

  it("keeps a run the element shows in full", () => {
    // GIVEN the box of text the page draws
    const hidden = showsNothing({ width: 72.2, height: 19.5, right: 340 }, 0);

    expect(hidden).toBeFalsy();
  });
});

describe(clippedToNothing, () => {
  it("sees text hidden by a 1px box that keeps its overflow", () => {
    // GIVEN full rectangles for "Skip to content" in an element 1px tall with `overflow: hidden`
    const hidden = clippedToNothing(
      clipStyle("hidden"),
      { left: 0, top: 16, right: 1, bottom: 17 },
      { left: 0, top: 16, right: 97, bottom: 34 }
    );

    // THEN only a 1px strip of the text can show: the page shows none of it
    expect(hidden).toBeTruthy();
  });

  it("keeps text an overflowing box shows in full", () => {
    // GIVEN the same rectangles, with the overflow visible
    const hidden = clippedToNothing(
      clipStyle("visible"),
      { left: 0, top: 16, right: 1, bottom: 17 },
      { left: 0, top: 16, right: 97, bottom: 34 }
    );

    expect(hidden).toBeFalsy();
  });

  it("keeps text the box clips only past a legible part", () => {
    // GIVEN a banner box that cuts a 40px line in half: 20px of it show
    const hidden = clippedToNothing(
      clipStyle("hidden"),
      { left: 0, top: 0, right: 200, bottom: 20 },
      { left: 0, top: 0, right: 200, bottom: 40 }
    );

    expect(hidden).toBeFalsy();
  });

  it("keeps the box's own border out of the part that shows", () => {
    // GIVEN a 2px box that is all border: the padding box, all the clipping shows, is empty
    const hidden = clippedToNothing(
      {
        ...clipStyle("hidden"),
        borderTopWidth: "1px",
        borderRightWidth: "1px",
        borderBottomWidth: "1px",
        borderLeftWidth: "1px",
      },
      { left: 0, top: 0, right: 2, bottom: 2 },
      { left: 0, top: 0, right: 60, bottom: 20 }
    );

    expect(hidden).toBeTruthy();
  });
});

describe(inlineItems, () => {
  it("leaves out line breaks the page hides at its width", () => {
    // GIVEN a paragraph with one shown and one hidden <br>
    const el = document.createElement("p");
    el.innerHTML = `One<br>two<br style="display: none"> three`;
    document.body.append(el);

    // WHEN reading its inline items
    const items = inlineItems(el, getComputedStyle(el));

    // THEN only the shown <br> breaks the line
    expect(items?.filter((item) => item === "break")).toHaveLength(1);
  });
});

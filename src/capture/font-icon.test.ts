import { describe, expect, it } from "vitest";

import { privateUseGlyph } from "@/src/capture/font-icon";

describe(privateUseGlyph, () => {
  it("recognizes one private-use code point, including supplementary planes", () => {
    // GIVEN computed CSS strings containing one private-use character
    const chars = ["\uE941", "\u{F0001}", "\u{100001}"];

    // WHEN reading each computed content value
    const result = chars.map((char) => privateUseGlyph(`"${char}"`));

    // THEN each character comes back intact
    expect(result).toStrictEqual(chars);
  });

  it("leaves ordinary text, ligature names, and multiple glyphs alone", () => {
    // GIVEN computed CSS strings that aren't a single private-use character
    const contents = [
      "none",
      "normal",
      '""',
      '"A"',
      '"print"',
      '"\u2022"',
      '"\uE941\uE942"',
    ];

    // WHEN reading each computed content value
    const result = contents.map(privateUseGlyph);

    // THEN nothing is treated as an icon
    expect(result).toStrictEqual(contents.map(() => null));
  });
});

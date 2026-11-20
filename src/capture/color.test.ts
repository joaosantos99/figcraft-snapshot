import { describe, expect, it } from "@effect/vitest";

import { parseRgb } from "@/src/capture/color";

describe(parseRgb, () => {
  it("reads pure red, which the canvas probe used to drop", () => {
    // GIVEN pure red as computed styles give it
    const css = "rgb(255, 0, 0)";

    // WHEN parsing it
    const color = parseRgb(css);

    // THEN it is red
    expect(color).toStrictEqual({ r: 1, g: 0, b: 0, a: 1 });
  });

  it("reads alpha as a number or a percentage, with commas or spaces", () => {
    // GIVEN half-transparent black in each syntax
    const colors = [
      "rgba(0, 0, 0, 0.5)",
      "rgb(0 0 0 / 0.5)",
      "rgb(0 0 0 / 50%)",
    ];

    // WHEN parsing them
    const alphas = colors.map((css) => parseRgb(css)?.a);

    // THEN each is half transparent
    expect(alphas).toStrictEqual([0.5, 0.5, 0.5]);
  });

  it("leaves other colour syntaxes to the canvas", () => {
    // GIVEN colours that aren't rgb()
    const colors = ["#f00", "red", "oklch(0.6 0.2 30)"];

    // WHEN parsing them
    const parsed = colors.map(parseRgb);

    // THEN none is read here
    expect(parsed).toStrictEqual([null, null, null]);
  });
});

import { describe, expect, it } from "@effect/vitest";

import {
  faceStyle,
  isCollapsed,
  isTurned,
  fontWeightOf,
  radiusOf,
  scaleModeOf,
  strokeFrom,
  textAlignOf,
  transformText,
} from "@/src/capture/style";

describe(faceStyle, () => {
  it("names faces by weight, adding Italic", () => {
    // GIVEN weights with and without italics
    const faces: [number, boolean][] = [
      [400, false],
      [400, true],
      [650, false],
      [700, true],
    ];

    // WHEN naming their faces
    const names = faces.map(([weight, italic]) => faceStyle(weight, italic));

    // THEN weights round to the nearest hundred
    expect(names).toStrictEqual(["Regular", "Italic", "Bold", "Bold Italic"]);
  });
});

describe(fontWeightOf, () => {
  it("reads keywords and numbers", () => {
    // GIVEN computed font weights
    const weights = ["bold", "normal", "300", "oops"];

    // WHEN reading them
    const numbers = weights.map(fontWeightOf);

    // THEN unknown values fall back to 400
    expect(numbers).toStrictEqual([700, 400, 300, 400]);
  });
});

describe(radiusOf, () => {
  it("reads pixel radii and resolves percentages against the width", () => {
    // GIVEN corners in px and %, one elliptical
    const style = {
      borderTopLeftRadius: "4px",
      borderTopRightRadius: "10%",
      borderBottomRightRadius: "8px 2px",
      borderBottomLeftRadius: "0px",
    };

    // WHEN reading them for a 200px-wide box
    const radius = radiusOf(style, 200);

    // THEN each corner keeps its first value
    expect(radius).toStrictEqual({ tl: 4, tr: 20, br: 8, bl: 0 });
  });
});

describe(scaleModeOf, () => {
  it("maps object-fit to image scale modes", () => {
    // GIVEN object-fit values
    const fits = ["contain", "fill", "cover", "none"];

    // WHEN mapping them
    const modes = fits.map(scaleModeOf);

    // THEN cover and the rest fill
    expect(modes).toStrictEqual(["FIT", "STRETCH", "FILL", "FILL"]);
  });
});

describe(textAlignOf, () => {
  it("maps text-align, with end as right", () => {
    // GIVEN text-align values
    const aligns = ["center", "end", "justify", "start"];

    // WHEN mapping them
    const mapped = aligns.map(textAlignOf);

    // THEN start falls back to left
    expect(mapped).toStrictEqual(["CENTER", "RIGHT", "JUSTIFIED", "LEFT"]);
  });
});

describe(transformText, () => {
  it("applies text-transform as the browser shows it", () => {
    // GIVEN a phrase
    const text = "hello wide world";

    // WHEN transforming it each way
    const shown = ["uppercase", "capitalize", "none"].map((how) =>
      transformText(text, how)
    );

    // THEN capitalize raises each word's first letter
    expect(shown).toStrictEqual([
      "HELLO WIDE WORLD",
      "Hello Wide World",
      "hello wide world",
    ]);
  });
});

describe(strokeFrom, () => {
  const grey = { r: 0.9, g: 0.9, b: 0.9, a: 1 };
  const none = { width: 0, color: null };

  it("keeps a lone top border a top line", () => {
    // GIVEN a 1px grey top border and no other sides
    const sides = [{ width: 1, color: grey }, none, none, none];

    // WHEN reading the stroke
    const stroke = strokeFrom(sides);

    // THEN only the top side has weight
    expect(stroke).toStrictEqual({
      color: grey,
      weight: 1,
      independent: true,
      weights: [1, 0, 0, 0],
    });
  });

  it("is one weight all round for an even border", () => {
    // GIVEN a 2px border on every side
    const sides = Array.from({ length: 4 }, () => ({ width: 2, color: grey }));

    // WHEN reading the stroke
    const stroke = strokeFrom(sides);

    // THEN the sides aren't independent
    expect(stroke?.independent).toBeFalsy();
  });

  it("has no stroke when no side shows", () => {
    // GIVEN a transparent border
    const sides = Array.from({ length: 4 }, () => ({
      width: 1,
      color: { ...grey, a: 0 },
    }));

    // WHEN reading the stroke
    const stroke = strokeFrom(sides);

    // THEN there is none
    expect(stroke).toBeNull();
  });
});

describe("transformText capitalize", () => {
  it("capitalises words that start with an accented letter, and only their first letter", () => {
    // GIVEN words with accents, a diaeresis, a tilde and an apostrophe
    const text = "élan naïve ñandú don't";

    // WHEN capitalising it
    const shown = transformText(text, "capitalize");

    // THEN each word's first letter is uppercase and nothing inside a word is
    expect(shown).toBe("Élan Naïve Ñandú Don't");
  });
});

describe(isTurned, () => {
  it("tells rotation and skew from moves and scales", () => {
    // GIVEN no transform, a move, a scale, a 45° turn, a skew and a 3D turn about z
    const transforms = [
      "none",
      "matrix(1, 0, 0, 1, 20, 10)",
      "matrix(2, 0, 0, 2, 0, 0)",
      "matrix(0.707107, 0.707107, -0.707107, 0.707107, 0, 0)",
      "matrix(1, 0, 0.36397, 1, 0, 0)",
      "matrix3d(0.5, 0.866025, 0, 0, -0.866025, 0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)",
    ];

    // WHEN checking each
    const turned = transforms.map(isTurned);

    // THEN only the turn, the skew and the 3D turn count
    expect(turned).toStrictEqual([false, false, false, true, true, true]);
  });
});

describe(isCollapsed, () => {
  it("finds transforms that squash the box to nothing", () => {
    // GIVEN scale(0), scale(0.5), a 3D scale(0) and no transform
    const transforms = [
      "matrix(0, 0, 0, 0, 0, 0)",
      "matrix(0.5, 0, 0, 0.5, 0, 0)",
      "matrix3d(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)",
      "none",
    ];

    // WHEN asking whether each collapses
    const collapsed = transforms.map(isCollapsed);

    // THEN only the zero scales do
    expect(collapsed).toStrictEqual([true, false, true, false]);
  });
});

// @vitest-environment happy-dom
import { describe, expect, it } from "@effect/vitest";

import { listOrdinal, markerText } from "@/src/capture/marker";

describe(markerText, () => {
  it("writes numbers, letters, numerals and bullets", () => {
    // GIVEN list styles and numbers
    const markers: [string, number][] = [
      ["decimal", 2],
      ["lower-alpha", 28],
      ["upper-roman", 14],
      ["disc", 1],
      ['"- "', 1],
    ];

    // WHEN writing their markers
    const texts = markers.map(([type, n]) => markerText(type, n));

    // THEN each reads as the browser draws it, with the space after it
    expect(texts).toStrictEqual(["2. ", "ab. ", "XIV. ", "• ", "- "]);
  });

  it("has no marker for none", () => {
    // GIVEN a list without markers
    const type = "none";

    // WHEN writing its marker
    const text = markerText(type, 1);

    // THEN there is none
    expect(text).toBeNull();
  });
});

describe(listOrdinal, () => {
  it("counts from the list's start and takes an item's value", () => {
    // GIVEN a list starting at 3 whose third item jumps to 10
    const list = document.createElement("ol");
    list.setAttribute("start", "3");
    list.innerHTML = `<li></li><li></li><li value="10"></li><li></li>`;
    document.body.append(list);

    // WHEN numbering its items
    const numbers = [...list.children].map(listOrdinal);

    // THEN they count on from each
    expect(numbers).toStrictEqual([3, 4, 10, 11]);
  });

  it("counts down a reversed list from its length", () => {
    // GIVEN a reversed list of three items
    const list = document.createElement("ol");
    list.setAttribute("reversed", "");
    list.innerHTML = `<li></li><li></li><li></li>`;
    document.body.append(list);

    // WHEN numbering its items
    const numbers = [...list.children].map(listOrdinal);

    // THEN they count down to 1
    expect(numbers).toStrictEqual([3, 2, 1]);
  });
});

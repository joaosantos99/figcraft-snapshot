// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "@effect/vitest";

import {
  describeElement,
  isPickable,
  isWholePageShortcut,
  isWholeSiteShortcut,
  stepFrom,
} from "@/src/picker/target";

const press = (metaKey: boolean, ctrlKey: boolean, shiftKey = false) => ({
  key: "Enter",
  metaKey,
  ctrlKey,
  shiftKey,
});

const find = (selector: string) => {
  const el = document.querySelector(selector);

  if (!el) {
    throw new Error(`no ${selector} in the fixture`);
  }

  return el;
};

describe("picker targets", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <main id="main">
        <div id="first" class="card wide"><span id="inner"></span></div>
        <div id="second"></div>
      </main>`;
  });

  describe(isPickable, () => {
    it("rejects the page roots", () => {
      // GIVEN the html and body elements
      const roots = [document.documentElement, document.body];

      // WHEN asking whether they can be picked
      const pickable = roots.map(isPickable);

      // THEN neither can
      expect(pickable).toStrictEqual([false, false]);
    });

    it("accepts an element on the page", () => {
      // GIVEN an element inside the body
      const main = find("#main");

      // WHEN asking whether it can be picked
      const pickable = isPickable(main);

      // THEN it can
      expect(pickable).toBeTruthy();
    });
  });

  describe(stepFrom, () => {
    it("walks parents, children and siblings", () => {
      // GIVEN an element with a parent, a child and a next sibling
      const first = find("#first");

      // WHEN stepping in each direction
      const steps = {
        parent: stepFrom(first, "parent"),
        child: stepFrom(first, "child"),
        next: stepFrom(first, "next"),
        previous: stepFrom(find("#second"), "previous"),
      };

      // THEN each step lands on that neighbour
      expect(steps).toStrictEqual({
        parent: find("#main"),
        child: find("#inner"),
        next: find("#second"),
        previous: first,
      });
    });

    it("stops at the edges", () => {
      // GIVEN elements with no child or no next sibling
      const [inner, second] = [find("#inner"), find("#second")];

      // WHEN stepping past those edges
      const steps = [stepFrom(inner, "child"), stepFrom(second, "next")];

      // THEN there is nothing to step to
      expect(steps).toStrictEqual([undefined, undefined]);
    });

    it("goes up from the top of the page to the whole page, and back down into the body", () => {
      // GIVEN an element right under <body>
      const main = find("#main");

      // WHEN stepping up, then down again
      const up = stepFrom(main, "parent");
      const down = up && stepFrom(up, "child");

      // THEN up is the whole page and down is the body's first element
      expect([up, down]).toStrictEqual([document.documentElement, main]);
    });

    it("has no siblings or parent for the whole page", () => {
      // GIVEN the whole page
      const page = document.documentElement;

      // WHEN stepping up or sideways
      const steps = [
        stepFrom(page, "parent"),
        stepFrom(page, "previous"),
        stepFrom(page, "next"),
      ];

      // THEN there is nothing there
      expect(steps).toStrictEqual([undefined, undefined, undefined]);
    });
  });

  describe(describeElement, () => {
    it("names the element by its id and rounds its size", () => {
      // GIVEN an element with an id and a fractional size
      const first = find("#first");

      // WHEN describing it
      const label = describeElement(first, { width: 320.4, height: 179.6 });

      // THEN the label has its tag, id and rounded size
      expect(label).toBe("div#first · 320 × 180");
    });

    it("falls back to the first class when there is no id", () => {
      // GIVEN an element with classes but no id
      const card = find("#first");
      card.removeAttribute("id");

      // WHEN describing it
      const label = describeElement(card, { width: 1, height: 2 });

      // THEN the label uses its first class
      expect(label).toBe("div.card · 1 × 2");
    });
  });

  describe("whole page label", () => {
    it("names the whole page", () => {
      // GIVEN the document's root element
      const page = document.documentElement;

      // WHEN describing it
      const label = describeElement(page, { width: 1280, height: 4200.4 });

      // THEN it says whole page and its size
      expect(label).toBe("Whole page · 1280 × 4200");
    });
  });

  describe(isWholePageShortcut, () => {
    it("is ⌘↵ on Apple platforms and Ctrl+↵ elsewhere", () => {
      // GIVEN Enter with ⌘, Enter with Ctrl, and Enter alone
      const presses = [
        press(true, false),
        press(false, true),
        press(false, false),
      ];

      // WHEN checking each on a Mac and on Windows
      const onMac = presses.map((event) => isWholePageShortcut(event, true));

      const onWindows = presses.map((event) =>
        isWholePageShortcut(event, false)
      );

      // THEN only ⌘↵ counts on the Mac and only Ctrl+↵ on Windows
      expect([onMac, onWindows]).toStrictEqual([
        [true, false, false],
        [false, true, false],
      ]);
    });

    it("leaves Enter with Shift to the whole-site shortcut", () => {
      // GIVEN ⌘⇧↵ and Ctrl+Shift+↵
      const presses = [press(true, false, true), press(false, true, true)];

      // WHEN checking them on the platform each belongs to
      const matches = [
        isWholePageShortcut(presses[0] ?? press(false, false), true),
        isWholePageShortcut(presses[1] ?? press(false, false), false),
      ];

      // THEN neither copies the whole page
      expect(matches).toStrictEqual([false, false]);
    });
  });

  describe(isWholeSiteShortcut, () => {
    it("is ⌘⇧↵ on Apple platforms and Ctrl+Shift+↵ elsewhere", () => {
      // GIVEN Enter with ⌘⇧, with Ctrl+Shift, with ⌘ alone, and with Shift alone
      const presses = [
        press(true, false, true),
        press(false, true, true),
        press(true, false),
        press(false, false, true),
      ];

      // WHEN checking each on a Mac and on Windows
      const onMac = presses.map((event) => isWholeSiteShortcut(event, true));

      const onWindows = presses.map((event) =>
        isWholeSiteShortcut(event, false)
      );

      // THEN only ⌘⇧↵ counts on the Mac and only Ctrl+Shift+↵ on Windows
      expect([onMac, onWindows]).toStrictEqual([
        [true, false, false, false],
        [false, true, false, false],
      ]);
    });
  });
});

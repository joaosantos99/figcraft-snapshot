import { describe, expect, it } from "@effect/vitest";

import {
  copiedMessage,
  crawlingMessage,
  failedMessage,
  pasteShortcut,
  pressToCopyMessage,
  siteCopiedMessage,
  wholePageShortcut,
  wholeSiteShortcut,
} from "@/src/picker/messages";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";

describe(pasteShortcut, () => {
  it("uses ⌘V on Apple platforms and Ctrl+V elsewhere", () => {
    // GIVEN a Mac and a Windows user agent
    const agents = [MAC, WINDOWS];

    // WHEN naming the paste shortcut
    const shortcuts = agents.map(pasteShortcut);

    // THEN each gets its own
    expect(shortcuts).toStrictEqual(["⌘V", "Ctrl+V"]);
  });
});

describe(copiedMessage, () => {
  it("says what was left out, or counts it", () => {
    // GIVEN no warnings, one, and two
    const warnings = [
      [],
      ["iframes from other sites were left out"],
      ["a", "b"],
    ];

    // WHEN writing the message for each
    const messages = warnings.map((list) => copiedMessage(list, MAC));

    // THEN the warning, or the count, follows the paste hint
    expect(messages).toStrictEqual([
      "Snapshot copied — press ⌘V in FigCraft",
      "Snapshot copied — press ⌘V in FigCraft · iframes from other sites were left out",
      "Snapshot copied — press ⌘V in FigCraft · 2 things left out",
    ]);
  });
});

describe(failedMessage, () => {
  it("gives the error's message", () => {
    // GIVEN a clipboard error
    const error = new Error("Document is not focused.");

    // WHEN writing the message
    const message = failedMessage(error);

    // THEN it says why
    expect(message).toBe(
      "Couldn't copy the snapshot: Document is not focused."
    );
  });
});

describe(wholePageShortcut, () => {
  it("is ⌘↵ on Apple platforms and Ctrl+↵ elsewhere", () => {
    // GIVEN a Mac and a Windows user agent
    const agents = [MAC, WINDOWS];

    // WHEN naming the whole-page shortcut
    const shortcuts = agents.map(wholePageShortcut);

    // THEN each gets its own
    expect(shortcuts).toStrictEqual(["⌘↵", "Ctrl+↵"]);
  });
});

describe(wholeSiteShortcut, () => {
  it("is ⌘⇧↵ on Apple platforms and Ctrl+Shift+↵ elsewhere", () => {
    // GIVEN a Mac and a Windows user agent
    const agents = [MAC, WINDOWS];

    // WHEN naming the whole-site shortcut
    const shortcuts = agents.map(wholeSiteShortcut);

    // THEN each gets its own
    expect(shortcuts).toStrictEqual(["⌘⇧↵", "Ctrl+Shift+↵"]);
  });
});

describe(crawlingMessage, () => {
  it("says which page of how many, its path, and how to stop", () => {
    // GIVEN the fourth page of seventeen known
    const at = { page: 4, known: 17, path: "/pricing" };

    // WHEN describing the copy's progress
    const message = crawlingMessage(at.page, at.known, at.path);

    // THEN the bar shows all of it
    expect(message).toBe("Copying the site · 4 of 17 · /pricing · Esc to stop");
  });

  it("never knows of fewer pages than the one it is on", () => {
    // GIVEN a page past the count of pages known when it started
    const at = { page: 3, known: 2, path: "/a" };

    // WHEN describing the copy's progress
    const message = crawlingMessage(at.page, at.known, at.path);

    // THEN it counts at least that page
    expect(message).toBe("Copying the site · 3 of 3 · /a · Esc to stop");
  });
});

describe(siteCopiedMessage, () => {
  it("counts the pages and says what was left out", () => {
    // GIVEN a copy of one page and one of three with a warning
    const copies = [
      siteCopiedMessage(1, [], MAC),
      siteCopiedMessage(3, ["stopped at 50 pages"], WINDOWS),
    ];

    // WHEN reading the messages
    const [one, three] = copies;

    // THEN each counts its pages, with the paste shortcut and the warning
    expect([one, three]).toStrictEqual([
      "Site copied, 1 page — press ⌘V in FigCraft",
      "Site copied, 3 pages — press Ctrl+V in FigCraft · stopped at 50 pages",
    ]);
  });
});

describe(pressToCopyMessage, () => {
  it("asks for Enter to copy the pages", () => {
    // GIVEN twelve pages ready
    const pages = 12;

    // WHEN asking for the key press
    const message = pressToCopyMessage(pages);

    // THEN the bar says how many and which keys
    expect(message).toBe(
      "12 pages ready · press Enter to copy · Esc to drop them"
    );
  });
});

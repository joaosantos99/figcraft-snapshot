import { describe, expect, it } from "@effect/vitest";

import {
  copiedMessage,
  failedMessage,
  pasteShortcut,
  wholePageShortcut,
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
  it("counts what was left out", () => {
    // GIVEN no warnings, one, and two
    const warnings = [[], ["a"], ["a", "b"]];

    // WHEN writing the message for each
    const messages = warnings.map((list) => copiedMessage(list, MAC));

    // THEN the count follows the paste hint
    expect(messages).toStrictEqual([
      "Snapshot copied — press ⌘V in FigCraft",
      "Snapshot copied — press ⌘V in FigCraft (1 thing left out)",
      "Snapshot copied — press ⌘V in FigCraft (2 things left out)",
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

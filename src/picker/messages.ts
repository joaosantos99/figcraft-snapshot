/** Whether the user agent is an Apple platform, where shortcuts use ⌘ instead of Ctrl. */
export const isApple = (userAgent: string): boolean =>
  /Mac|iPhone|iPad|iPod/u.test(userAgent);

/** The paste shortcut on this platform. */
export const pasteShortcut = (userAgent: string): string =>
  isApple(userAgent) ? "⌘V" : "Ctrl+V";

/** The picker's whole-page shortcut on this platform. */
export const wholePageShortcut = (userAgent: string): string =>
  isApple(userAgent) ? "⌘↵" : "Ctrl+↵";

/** The bar's message while the page scrolls through to reveal what only shows on scroll. */
export const REVEALING_MESSAGE = "Revealing the page…";

/** The bar's message once the snapshot is on the clipboard. */
export const copiedMessage = (
  warnings: readonly string[],
  userAgent: string
): string => {
  const copied = `Snapshot copied — press ${pasteShortcut(userAgent)} in FigCraft`;
  if (warnings.length === 0) {
    return copied;
  }
  return `${copied} (${warnings.length} ${warnings.length === 1 ? "thing" : "things"} left out)`;
};

/** The bar's message when the snapshot couldn't be copied. */
export const failedMessage = (error: unknown): string =>
  `Couldn't copy the snapshot: ${error instanceof Error ? error.message : String(error)}`;

/** The bar's message when a copy left out iframes from other sites for lack of permission. */
export const OTHER_SITES_OFFER =
  "Copied without the iframes from other sites. Include them?";

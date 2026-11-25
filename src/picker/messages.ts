/**
 * Whether the user agent is an Apple platform, where shortcuts use ⌘ instead of Ctrl.
 *
 * @param userAgent - The browser's user agent string.
 * @returns Whether it names a Mac, iPhone, iPad or iPod.
 */
export const isApple = (userAgent: string) =>
  /Mac|iPhone|iPad|iPod/u.test(userAgent);

/**
 * The paste shortcut on this platform.
 *
 * @param userAgent - The browser's user agent string.
 * @returns `⌘V` on Apple platforms, `Ctrl+V` elsewhere.
 */
export const pasteShortcut = (userAgent: string) =>
  isApple(userAgent) ? "⌘V" : "Ctrl+V";

/**
 * The picker's whole-page shortcut on this platform.
 *
 * @param userAgent - The browser's user agent string.
 * @returns `⌘↵` on Apple platforms, `Ctrl+↵` elsewhere.
 */
export const wholePageShortcut = (userAgent: string) =>
  isApple(userAgent) ? "⌘↵" : "Ctrl+↵";

/** The bar's message while the page scrolls through to reveal what only shows on scroll. */
export const REVEALING_MESSAGE = "Revealing the page…";

/** The bar's message while the copy retries with the now-allowed iframes. */
export const ALLOWED_MESSAGE = "Copying the page with its iframes…";

/**
 * The bar's message once the snapshot is on the clipboard. One kind of thing left out says what
 * it was; several are counted, to keep the bar short.
 *
 * @param warnings - What the capture left out, one per kind.
 * @param userAgent - The browser's user agent string, for the paste shortcut.
 * @returns The message for the bar.
 */
export const copiedMessage = (
  warnings: readonly string[],
  userAgent: string
) => {
  const copied = `Snapshot copied — press ${pasteShortcut(userAgent)} in FigCraft`;

  if (warnings.length === 0) {
    return copied;
  }

  return warnings.length === 1
    ? `${copied} · ${warnings[0]}`
    : `${copied} · ${warnings.length} things left out`;
};

/**
 * The bar's message when the snapshot couldn't be copied.
 *
 * @param cause - What the copy failed with.
 * @returns The message for the bar, with the error's message.
 */
export const failedMessage = (cause: unknown) =>
  `Couldn't copy the snapshot: ${cause instanceof Error ? cause.message : String(cause)}`;

/** The bar's message when a copy left out iframes from other sites for lack of permission. */
export const OTHER_SITES_OFFER =
  "Copied without the iframes from other sites. Include them?";

/** The bar while picking inside another site's iframe, whose own picker has the keys. */
export const FRAME_PICKING_MESSAGE =
  "Picking inside the iframe · ↑ at its top to come back · Esc to cancel";

/** The bar when another site's iframe never answered, so nothing could be picked inside it. */
export const FRAME_SILENT_MESSAGE = "Couldn't pick inside this iframe";

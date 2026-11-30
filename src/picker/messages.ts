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

/**
 * The picker's whole-site shortcut on this platform.
 *
 * @param userAgent - The browser's user agent string.
 * @returns `⌘⇧↵` on Apple platforms, `Ctrl+Shift+↵` elsewhere.
 */
export const wholeSiteShortcut = (userAgent: string) =>
  isApple(userAgent) ? "⌘⇧↵" : "Ctrl+Shift+↵";

/** The bar's message while the page scrolls through to reveal what only shows on scroll. */
export const REVEALING_MESSAGE = "Revealing the page…";

/** The bar's message while the copy retries with the now-allowed iframes. */
export const ALLOWED_MESSAGE = "Copying the page with its iframes…";

const withWarnings = (message: string, warnings: readonly string[]) => {
  if (warnings.length === 0) {
    return message;
  }

  return warnings.length === 1
    ? `${message} · ${warnings[0]}`
    : `${message} · ${warnings.length} things left out`;
};

/**
 * The bar's message once the snapshot is on the clipboard. One kind of thing left out says what
 * it was; several are counted, to keep the bar short.
 *
 * @param warnings - What the capture left out, one per kind.
 * @param userAgent - The browser's user agent string, for the paste shortcut.
 * @returns The message for the bar.
 */
export const copiedMessage = (warnings: readonly string[], userAgent: string) =>
  withWarnings(
    `Snapshot copied — press ${pasteShortcut(userAgent)} in FigCraft`,
    warnings
  );

const pagesCount = (pages: number) =>
  pages === 1 ? "1 page" : `${pages} pages`;

/**
 * The bar's message while a site copy is on a page.
 *
 * @param page - Which page it is on, counting from 1.
 * @param known - How many pages it knows of so far.
 * @param path - The page's path.
 * @returns The message for the bar.
 */
export const crawlingMessage = (page: number, known: number, path: string) =>
  `Copying the site · ${page} of ${Math.max(page, known)} · ${path} · Esc to stop`;

/**
 * The bar's message once a site copy is on the clipboard, with what was left out like
 * `copiedMessage`.
 *
 * @param pages - How many pages it holds.
 * @param warnings - What the copy left out, one per kind.
 * @param userAgent - The browser's user agent string, for the paste shortcut.
 * @returns The message for the bar.
 */
export const siteCopiedMessage = (
  pages: number,
  warnings: readonly string[],
  userAgent: string
) =>
  withWarnings(
    `Site copied, ${pagesCount(pages)} — press ${pasteShortcut(userAgent)} in FigCraft`,
    warnings
  );

/**
 * The bar's message when a site copy is ready but the clipboard refused it, having lost the
 * focus or the gesture while the copy ran: a key press gives it both again.
 *
 * @param pages - How many pages the copy holds.
 * @returns The message for the bar.
 */
export const pressToCopyMessage = (pages: number) =>
  `${pagesCount(pages)} ready · press Enter to copy · Esc to drop them`;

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

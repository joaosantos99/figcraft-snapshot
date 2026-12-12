import { toBase64 } from "@/src/clipboard/base64";
import { designClipboardHtml } from "@/src/clipboard/design-html";
import { debugError, debugStep } from "@/src/debug/debug";
import { formatBytes } from "@/src/debug/log";

const copyHtml = (html: string) => {
  let put = false;

  const fill = (event: ClipboardEvent) => {
    if (event.clipboardData === null) {
      return;
    }

    event.clipboardData.setData("text/html", html);
    event.preventDefault();
    event.stopImmediatePropagation();
    put = true;
  };

  window.addEventListener("copy", fill, { capture: true });

  try {
    // oxlint-disable-next-line typescript/no-deprecated
    document.execCommand("copy");
  } finally {
    window.removeEventListener("copy", fill, { capture: true });
  }

  if (!put) {
    throw new DOMException("The copy command was refused", "NotAllowedError");
  }
};

/**
 * Put a `.fig` file on the clipboard the way FigCraft pastes design layers. The write starts at
 * once with the file still being built, so it happens while the click or key that asked for it
 * still counts as a user gesture. Pages that aren't a secure context (`http://`) have no Clipboard
 * API, so there the file is copied with the `copy` command once it is built, which works while the
 * user activation of that click or key lasts (about 5 s).
 *
 * @param fig - the `.fig` file's bytes, while they are still being built
 */
export const writeFigToClipboard = async (fig: Promise<Uint8Array>) => {
  debugStep(
    "clipboard write started",
    `user activation ${"userActivation" in navigator ? String(navigator.userActivation.isActive) : "unknown"}, page focused ${String(document.hasFocus())}`
  );

  const html = fig.then((bytes) => {
    const text = designClipboardHtml(toBase64(bytes));
    debugStep("clipboard data ready", `${formatBytes(text.length)} of HTML`);

    return text;
  });

  try {
    if ("clipboard" in navigator) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": html.then(
            (text) => new Blob([text], { type: "text/html" })
          ),
        }),
      ]);
    } else {
      copyHtml(await html);
    }

    debugStep("clipboard written");
  } catch (error) {
    debugError("clipboard write refused", error);
    throw error;
  }
};

/** Puts a `.fig` file on the clipboard, its bytes possibly still being built. */
export type FigWrite = (fig: Promise<Uint8Array>) => Promise<void>;

/**
 * A clipboard write started now, for a `.fig` file handed over later. Safari allows a write only
 * while the handler of the click or key that asked for it runs, not after an `await`, so the
 * picker starts it there and the capture fills it. The first call hands its file to that write;
 * later calls start writes of their own.
 *
 * @returns the write, to call with the file
 */
export const startFigWrite = () => {
  const first = Promise.withResolvers<Uint8Array>();
  const started = writeFigToClipboard(first.promise);
  let handed = false;

  const write: FigWrite = async (fig) => {
    if (handed) {
      await writeFigToClipboard(fig);

      return;
    }

    handed = true;
    fig.then(first.resolve).catch(first.reject);
    await started;
  };

  return write;
};

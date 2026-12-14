import { stagedMarkup } from "@/src/site/srcdoc";

/** How long a page gets to load before the crawl moves on without it. */
export const LOAD_TIMEOUT_MS = 20_000;

/** Why a page couldn't be loaded on the stage. */
export type StageMiss = "slow" | "unreadable" | "stopped";

/** A page loaded on the stage, with the address it landed at, or why it couldn't be. */
export type StageLoad =
  | { readonly kind: "loaded"; readonly win: Window; readonly url: string }
  | { readonly kind: "missed"; readonly miss: StageMiss };

const missed = (miss: StageMiss) => {
  const load: StageLoad = { kind: "missed", miss };

  return load;
};

const loaded = (win: Window, url: string) => {
  const load: StageLoad = { kind: "loaded", win, url };

  return load;
};

const STAGE_STYLE = {
  position: "fixed",
  inset: "0",
  width: "100%",
  height: "100%",
  margin: "0",
  border: "0",
  padding: "0",
  background: "#fff",
  "z-index": "2147483646",
};

const readable = (frame: HTMLIFrameElement) => {
  const win = frame.contentWindow;

  return frame.contentDocument?.documentElement && win ? win : undefined;
};

const fetchPage = async (url: string, signal: AbortSignal) => {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(LOAD_TIMEOUT_MS)]),
    });

    const type = response.headers.get("content-type") ?? "";

    if (
      !type.includes("html") ||
      URL.parse(response.url)?.origin !== URL.parse(url)?.origin
    ) {
      return null;
    }

    return {
      url: response.url,
      html: stagedMarkup(await response.text(), response.url),
    };
  } catch {
    return null;
  }
};

/**
 * Open the stage a site copy loads its pages on: an iframe over the whole viewport, so each page
 * lays out and renders at the tab's size (lazy images load, reveals play, `100vh` holds), and,
 * being on the same origin, is read through `contentDocument`. It sits in a closed shadow root,
 * out of reach of the page's styles, just under the picker's bar. It is `inert`, so the page in it
 * can't take the focus the clipboard write needs, nor the keys that stop the copy. Each page gets
 * a new iframe, so the tab's history doesn't grow a step per page.
 *
 * A page that refuses to be framed (`X-Frame-Options: DENY`, `frame-ancestors 'none'`) is fetched
 * instead and shown as the iframe's `srcdoc`, which those headers don't cover, with a `<base>` at
 * its address; once one page needed that, the rest of the site are fetched straight away. A page
 * that never loads in 20 s is `slow`, unless it is readable by then. One the stage can't read
 * either way is `unreadable`: it redirected to another site, or isn't a page. Stopping the copy
 * while a page loads gives up on it at once, `stopped`.
 *
 * @param doc - The page the copy started on.
 * @returns How to load a page on the stage (giving up when its signal aborts), and how to take
 * it down.
 */
export const openStage = (doc: Document) => {
  const host = doc.createElement("figcraft-snapshot-stage");
  const shadow = host.attachShadow({ mode: "closed" });
  doc.documentElement.append(host);
  let frame: HTMLIFrameElement | undefined;
  let fetchFirst = false;

  const show = async (
    signal: AbortSignal,
    place: (frame: HTMLIFrameElement) => void,
    url?: string
  ) => {
    frame?.remove();
    const next = doc.createElement("iframe");
    frame = next;
    next.inert = true;
    next.tabIndex = -1;

    for (const [property, value] of Object.entries(STAGE_STYLE)) {
      next.style.setProperty(property, value, "important");
    }

    const { promise, resolve } = Promise.withResolvers<StageLoad>();
    const landed = (win: Window) => loaded(win, url ?? win.location.href);

    const timer = setTimeout(() => {
      const win = readable(next);
      signal.removeEventListener("abort", stop);

      resolve(
        win && win.document.readyState !== "loading"
          ? landed(win)
          : missed("slow")
      );
    }, LOAD_TIMEOUT_MS);

    const stop = () => {
      clearTimeout(timer);
      resolve(missed("stopped"));
    };

    signal.addEventListener("abort", stop, { once: true });

    next.addEventListener(
      "load",
      () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);

        const win = readable(next);
        resolve(win ? landed(win) : missed("unreadable"));
      },
      { once: true }
    );

    place(next);
    shadow.append(next);

    return await promise;
  };

  const load = async (url: string, signal: AbortSignal) => {
    if (!fetchFirst) {
      const framed = await show(signal, (next) => {
        next.src = url;
      });

      if (framed.kind === "loaded" || framed.miss !== "unreadable") {
        return framed;
      }
    }

    const page = await fetchPage(url, signal);

    if (signal.aborted) {
      return missed("stopped");
    }

    if (page === null) {
      return missed("unreadable");
    }

    fetchFirst = true;

    return await show(
      signal,
      (next) => {
        next.srcdoc = page.html;
      },
      page.url
    );
  };

  const close = () => {
    host.remove();
  };

  return { load, close };
};

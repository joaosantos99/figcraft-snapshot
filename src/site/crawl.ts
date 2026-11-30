import { revealPage } from "@/src/capture/reveal";
import { captureElement } from "@/src/capture/walk";
import type { Capture, ReadFrame } from "@/src/capture/walk";
import { crawlUrl, pageLinks, pagePath } from "@/src/site/links";
import { MAX_PAGES, SiteQueue } from "@/src/site/queue";
import { LOAD_TIMEOUT_MS, openStage } from "@/src/site/stage";
import type { StageMiss } from "@/src/site/stage";

/** A page a site copy captured, named by its path. */
export interface SitePage {
  readonly name: string;
  readonly capture: Capture;
}

/** Where a site copy is: the page it is on (counting from 1), of how many it knows, and its path. */
export interface CrawlProgress {
  readonly page: number;
  readonly known: number;
  readonly path: string;
}

/** How a site copy runs. */
export interface CrawlOptions {
  /** Reads the pages of other sites' iframes, when the extension may. */
  readonly readFrame?: ReadFrame;
  /** Told each page the copy moves on to. */
  readonly progress: (progress: CrawlProgress) => void;
  /** Stops the copy, which keeps the pages it has. */
  readonly signal: AbortSignal;
}

/** The warning for pages the stage couldn't read. */
export const UNREADABLE_PAGES =
  "pages that refuse to be framed, or that lead to another site, were left out";

/** The warning for pages that took too long to load. */
export const SLOW_PAGES = `pages slower than ${LOAD_TIMEOUT_MS / 1000} s were left out`;

/** The warning for pages that loaded but showed nothing to capture. */
export const EMPTY_PAGES = "pages with nothing to capture were left out";

/** The warning for a copy that stopped at the most pages. */
export const CAPPED = `stopped at ${MAX_PAGES} pages`;

/** The warning for a copy stopped with Esc. */
export const STOPPED = "stopped before the last page";

const MISSES = {
  slow: SLOW_PAGES,
  unreadable: UNREADABLE_PAGES,
  stopped: STOPPED,
} as const satisfies Record<StageMiss, string>;

const capturePage = async (win: Window, readFrame?: ReadFrame) => {
  await win.document.fonts.ready;
  await revealPage(win);

  try {
    return await captureElement(win.document.documentElement, readFrame);
  } catch {
    return null;
  }
};

/**
 * Copy every page of the site `win` shows, from the one it is on: that page as it is, then, breadth
 * first, the pages of the same origin it links to, each loaded on the stage over it, scrolled
 * through and captured, until none is left or 50 were captured. Stopping keeps the pages captured.
 *
 * @param win - The page the copy starts on.
 * @param options - How to read other sites' iframes, where to report progress, and how to stop.
 * @returns The pages, in the order they were captured, and what the crawl left out (each page's
 * capture says what it left out of the page).
 */
export const crawlSite = async (
  win: Window,
  { readFrame, progress, signal }: CrawlOptions
) => {
  const doc = win.document;
  const { origin, href } = doc.location;
  const start = crawlUrl(href, href, origin) ?? href;
  const queue = new SiteQueue(start);
  const pages: SitePage[] = [];
  const warnings = new Set<string>();

  const keep = (url: string, capture: Capture, links: readonly string[]) => {
    pages.push({ name: pagePath(url), capture });
    queue.add(links);
    queue.captured();
  };

  progress({ page: 1, known: 1, path: pagePath(start) });
  await revealPage(win);
  keep(
    start,
    await captureElement(doc.documentElement, readFrame),
    pageLinks(doc, origin)
  );

  const stage = openStage(doc);

  const visit = async (url: string) => {
    progress({
      page: queue.count + 1,
      known: queue.known,
      path: pagePath(url),
    });
    const load = await stage.load(url, signal);

    if (load.kind === "missed") {
      warnings.add(MISSES[load.miss]);

      return;
    }

    const { win: page } = load;
    const { href: at } = page.location;
    const landed = crawlUrl(at, at, origin);

    if (landed === null) {
      warnings.add(UNREADABLE_PAGES);

      return;
    }

    if (!queue.arrived(url, landed)) {
      return;
    }

    const capture = await capturePage(page, readFrame);

    if (signal.aborted) {
      return;
    }

    if (capture) {
      keep(landed, capture, pageLinks(page.document, origin));
    } else {
      warnings.add(EMPTY_PAGES);
    }
  };

  try {
    for (
      let url = queue.next();
      url !== undefined && !signal.aborted;
      url = queue.next()
    ) {
      // oxlint-disable-next-line no-await-in-loop -- one page at a time: they share the stage
      await visit(url);
    }
  } finally {
    stage.close();
  }

  if (signal.aborted) {
    warnings.add(STOPPED);
  } else if (queue.capped) {
    warnings.add(CAPPED);
  }

  return { pages, warnings: [...warnings] };
};

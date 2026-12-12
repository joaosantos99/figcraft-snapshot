const STEP_VIEWPORTS = 0.8;

const STEP_MS = 120;

const MAX_STEPS = 200;

const ANIMATIONS_MAX_MS = 2000;

/**
 * The next scroll position from `y` towards `end` in steps of most of a `viewport`, or `null` there.
 *
 * @param y - The scroll position now.
 * @param viewport - The viewport's height.
 * @param end - The furthest the page scrolls.
 * @returns The next position, or `null` at the end.
 */
export const nextScroll = (y: number, viewport: number, end: number) =>
  y >= end - 1
    ? null
    : Math.min(end, y + Math.max(1, viewport * STEP_VIEWPORTS));

const pause = async (ms: number) => {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  setTimeout(resolve, ms);
  await promise;
};

/** The parts of a window that scrolling moves. */
export interface ScrolledWindow {
  readonly scrollX: number;
  readonly scrollY: number;
  readonly scrollTo: (options?: ScrollToOptions) => void;
}

/**
 * Scroll `win` to (`x`, `y`), returning how to put it back where it was.
 *
 * @param win - The window to scroll.
 * @param x - The horizontal scroll position.
 * @param y - The vertical scroll position.
 * @returns A function that scrolls it back.
 */
export const scrolledTo = (win: ScrolledWindow, x: number, y: number) => {
  const { scrollX, scrollY } = win;
  win.scrollTo({ left: x, top: y, behavior: "instant" });

  return () => {
    win.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
  };
};

const frame = async (win: Window) => {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  const timer = setTimeout(resolve, STEP_MS);

  win.requestAnimationFrame(() => {
    resolve(undefined);
  });

  await promise;
  clearTimeout(timer);
};

/** What tells whether the page reacted to being scrolled: a count that grows as it does. */
export interface Reactions {
  readonly count: () => number;
  readonly stop: () => void;
}

/**
 * Count how the page reacts to scrolling: changes to its DOM (reveal classes, lazy loaders swapping
 * `src`, content appended) and images or other resources that finish loading.
 *
 * @param doc - The page's document.
 * @returns The count so far, and how to stop counting.
 */
export const watchReactions = (doc: Document) => {
  let count = 0;

  const observer = new MutationObserver((records) => {
    count += records.length;
  });

  const loaded = () => {
    count += 1;
  };

  observer.observe(doc, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });

  doc.addEventListener("load", loaded, true);

  return {
    count: () => count,
    stop: () => {
      observer.disconnect();
      doc.removeEventListener("load", loaded, true);
    },
  } satisfies Reactions;
};

/**
 * Wait after a scroll for as long as the page needs: two frames, so intersection observers have
 * run, then, if the page reacted to this scroll or any before it, the rest of the full step.
 *
 * @param win - The page's window.
 * @param reactions - How the page has reacted so far.
 * @param before - The count when this scroll was made.
 * @param reacting - Whether the page reacted to an earlier scroll.
 * @returns Whether the page has reacted, now or before.
 */
export const settle = async (
  win: Window,
  reactions: Reactions,
  before: number,
  reacting: boolean
) => {
  const start = performance.now();

  await frame(win);
  await frame(win);

  const reacted = reacting || reactions.count() > before;

  if (reacted) {
    await pause(Math.max(0, STEP_MS - (performance.now() - start)));
  }

  return reacted;
};

const animationsSettled = async (doc: Document) => {
  const finite = doc
    .getAnimations()
    .filter(
      (animation) =>
        animation.effect?.getComputedTiming().iterations !==
        Number.POSITIVE_INFINITY
    );

  await Promise.race([
    Promise.allSettled(
      finite.map(async (animation) => await animation.finished)
    ),
    pause(ANIMATIONS_MAX_MS),
  ]);
};

/**
 * Scroll the page to its end and back to where it was, so what only shows once scrolled into view
 * (reveal animations, lazy images) is there to capture, then wait for those animations to finish.
 * The end is read again at each step, for pages that load more as they scroll. Each step scrolls
 * most of a viewport, for at most 200 steps: about 140,000px on a 900px-tall viewport. The first
 * step waits 120 ms, long enough for debounced scroll handlers; the next ones wait two frames
 * while the page stays still, and 120 ms each once it has reacted to a scroll (its DOM changed,
 * something loaded), as a page that reacts once will again. Only animations with an end (reveals,
 * fades) are waited for, not ones that loop forever, and for 2 seconds at most.
 *
 * @param win - The page's window.
 */
export const revealPage = async (win: Window) => {
  const doc = win.document;
  const scroller = doc.scrollingElement ?? doc.documentElement;
  const { scrollX, scrollY } = win;
  const reactions = watchReactions(doc);
  let reacting = true;
  let y = 0;

  try {
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const before = reactions.count();
      win.scrollTo({ left: scrollX, top: y, behavior: "instant" });
      // oxlint-disable-next-line no-await-in-loop -- each step waits for the page to react to the last
      reacting = await settle(win, reactions, before, reacting);

      if (step === 0) {
        reacting = reactions.count() > before;
      }

      const next = nextScroll(
        y,
        win.innerHeight,
        scroller.scrollHeight - win.innerHeight
      );

      if (next === null) {
        break;
      }

      y = next;
    }
  } finally {
    const before = reactions.count();
    win.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
    await settle(win, reactions, before, reacting);
    reactions.stop();
  }

  await animationsSettled(doc);
};

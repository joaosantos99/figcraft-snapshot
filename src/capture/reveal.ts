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
 * most of a viewport and waits for the page to react (intersection observers, lazy loads), for at
 * most 200 steps: about 140,000px on a 900px-tall viewport. Only animations with an end (reveals,
 * fades) are waited for, not ones that loop forever, and for 2 seconds at most.
 *
 * @param win - The page's window.
 */
export const revealPage = async (win: Window) => {
  const doc = win.document;
  const scroller = doc.scrollingElement ?? doc.documentElement;
  const { scrollX, scrollY } = win;
  let y = 0;

  for (let step = 0; step < MAX_STEPS; step += 1) {
    win.scrollTo({ left: scrollX, top: y, behavior: "instant" });
    // oxlint-disable-next-line no-await-in-loop -- each step waits for the page to react to the last
    await pause(STEP_MS);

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

  win.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
  await pause(STEP_MS);
  await animationsSettled(doc);
};

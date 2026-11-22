/** How far each step scrolls, as a share of the viewport, so everything passes through view. */
const STEP = 0.8;
/** How long each step waits for the page to react (intersection observers, lazy loads). */
const STEP_MS = 120;
/** At most this many steps: about 140,000px on a 900px-tall viewport. */
const MAX_STEPS = 200;
/** How long to wait at most for the animations the scroll started. */
const SETTLE_MS = 2000;

/** The next scroll position from `y` towards `end` in steps of most of a `viewport`, or `null` there. */
export const nextScroll = (
  y: number,
  viewport: number,
  end: number
): number | null =>
  y >= end - 1 ? null : Math.min(end, y + Math.max(1, viewport * STEP));

const pause = async (ms: number): Promise<void> => {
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

/** Scroll `win` to (`x`, `y`), returning how to put it back where it was. */
export const scrolledTo = (
  win: ScrolledWindow,
  x: number,
  y: number
): (() => void) => {
  const { scrollX, scrollY } = win;
  win.scrollTo({ left: x, top: y, behavior: "instant" });
  return () => {
    win.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
  };
};

/** Wait for the animations that have an end (reveals, fades), not ones that loop forever. */
const animationsSettled = async (doc: Document): Promise<void> => {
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
    pause(SETTLE_MS),
  ]);
};

/**
 * Scroll the page to its end and back to where it was, so what only shows once scrolled into view
 * (reveal animations, lazy images) is there to capture, then wait for those animations to finish.
 * The end is read again at each step, for pages that load more as they scroll.
 */
export const revealPage = async (win: Window): Promise<void> => {
  const doc = win.document;
  const scroller = doc.scrollingElement ?? doc.documentElement;
  const { scrollX, scrollY } = win;
  let y = 0;
  for (let step = 0; step < MAX_STEPS; step += 1) {
    win.scrollTo({ left: scrollX, top: y, behavior: "instant" });
    // Each step needs the page to react to the last one before the next.
    // oxlint-disable-next-line no-await-in-loop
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

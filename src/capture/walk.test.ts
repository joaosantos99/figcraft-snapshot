import { describe, expect, it } from "@effect/vitest";

import type { ClipBox, FrameStyle } from "@/src/capture/walk";
import { clippedAway, clipsContent, frameFit } from "@/src/capture/walk";

/** A 100×100 box with `overflow-x` and `overflow-y`, whose content reaches `scroll`. */
const clipBox = (
  overflowX: string,
  overflowY: string,
  scroll?: { readonly w: number; readonly h: number }
): ClipBox => ({
  overflowX,
  overflowY,
  scrollWidth: scroll?.w ?? 100,
  scrollHeight: scroll?.h ?? 100,
  clientWidth: 100,
  clientHeight: 100,
});

describe(clipsContent, () => {
  it("clips for every overflow but visible", () => {
    // GIVEN boxes hiding, clipping, scrolling and showing their overflow
    const boxes = ["hidden", "clip", "auto", "scroll", "visible"].map(
      (overflow) => clipBox(overflow, overflow)
    );

    // WHEN asking whether each clips
    const clips = boxes.map(clipsContent);

    // THEN all but the visible one do
    expect(clips).toStrictEqual([true, true, true, true, false]);
  });

  it("clips one axis when it hides more than spills along the other", () => {
    // GIVEN a page's main clipping a wide carousel, 4px of it spilling below
    const box = clipBox("clip", "visible", { w: 7000, h: 104 });

    // WHEN asking whether it clips
    const clips = clipsContent(box);

    // THEN it does
    expect(clips).toBeTruthy();
  });

  it("leaves one axis unclipped when content spills along the other", () => {
    // GIVEN a bar clipping sideways with a menu hanging below it
    const box = clipBox("clip", "visible", { w: 100, h: 400 });

    // WHEN asking whether it clips
    const clips = clipsContent(box);

    // THEN it doesn't, so the menu stays
    expect(clips).toBeFalsy();
  });
});

describe(frameFit, () => {
  it("sizes an iframe's layer to its whole page and the frame's own edges", () => {
    // GIVEN an iframe with a 2px border and 4px padding, around a page scrolling to 2000px
    const style: FrameStyle = {
      borderTopWidth: "2px",
      borderRightWidth: "2px",
      borderBottomWidth: "2px",
      borderLeftWidth: "2px",
      paddingTop: "4px",
      paddingRight: "4px",
      paddingBottom: "4px",
      paddingLeft: "4px",
    };

    // WHEN fitting its layer to the whole of the page
    const fit = frameFit(style, { w: 800, h: 2000 });

    // THEN it holds the page with the border and padding around it
    expect(fit).toStrictEqual({ w: 812, h: 2012 });
  });

  it("keeps an empty page from shrinking the layer below its edges", () => {
    // GIVEN the same iframe around a page that hasn't laid anything out
    const style: FrameStyle = {
      borderTopWidth: "2px",
      borderRightWidth: "2px",
      borderBottomWidth: "2px",
      borderLeftWidth: "2px",
      paddingTop: "0px",
      paddingRight: "0px",
      paddingBottom: "0px",
      paddingLeft: "0px",
    };

    // WHEN fitting its layer to nothing
    const fit = frameFit(style, { w: 0, h: 0 });

    // THEN it still covers the frame's own edges
    expect(fit).toStrictEqual({ w: 4, h: 4 });
  });
});

describe(clippedAway, () => {
  it("sees a zero `clip` rectangle as showing nothing", () => {
    // GIVEN the classic screen-reader-only rule's computed `clip`
    // WHEN asking whether the box shows anything
    const hidden = clippedAway({
      clip: "rect(0px, 0px, 0px, 0px)",
      clipPath: "none",
    });

    // THEN nothing of it shows
    expect(hidden).toBeTruthy();
  });

  it("keeps a `clip` rectangle that still has an area", () => {
    // GIVEN a clip that leaves a band of the box
    const hidden = clippedAway({
      clip: "rect(0px, 40px, 20px, 0px)",
      clipPath: "none",
    });

    expect(hidden).toBeFalsy();
  });

  it("sees `clip-path: inset(50%)` as showing nothing", () => {
    // GIVEN the modern screen-reader-only rule
    const hidden = clippedAway({ clip: "auto", clipPath: "inset(50%)" });

    expect(hidden).toBeTruthy();
  });

  it("keeps an inset that cuts only some sides by half or more", () => {
    // GIVEN an inset that leaves a strip along one edge
    const hidden = clippedAway({ clip: "auto", clipPath: "inset(50% 0%)" });

    expect(hidden).toBeFalsy();
  });

  it("keeps an inset in pixels, which depends on the box's size", () => {
    // GIVEN an inset the box's size decides, which a tall box survives
    const hidden = clippedAway({ clip: "auto", clipPath: "inset(50px)" });

    expect(hidden).toBeFalsy();
  });

  it("sees a circle or ellipse of radius 0 as showing nothing", () => {
    // GIVEN a clip-path shape with no radius
    const hidden = clippedAway({
      clip: "auto",
      clipPath: "circle(0px at 50% 50%)",
    });

    expect(hidden).toBeTruthy();
  });

  it("keeps the defaults, which clip nothing", () => {
    // GIVEN an element without a clip or a clip-path
    const hidden = clippedAway({ clip: "auto", clipPath: "none" });

    expect(hidden).toBeFalsy();
  });
});

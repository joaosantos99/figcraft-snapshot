import { describe, expect, it } from "@effect/vitest";

import type { FrameStyle } from "@/src/capture/walk";
import { frameFit } from "@/src/capture/walk";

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

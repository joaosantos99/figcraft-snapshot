import {
  boxChildren,
  isElement,
  isHtmlElement,
  isText,
  styleOf,
} from "@/src/capture/dom";
import type { CharacterStyle } from "@/src/capture/model";
import { transformText } from "@/src/capture/style";
import { lineCount } from "@/src/capture/text";
import type { TextRun } from "@/src/capture/text";

/** A text node, with the computed style of the element it sits in. */
export interface Piece {
  readonly node: Text;
  readonly style: CSSStyleDeclaration;
}

/** A piece of text, or a `<br>`. */
export type InlineItem = Piece | "break";

const REPLACED = new Set([
  "IMG",
  "PICTURE",
  "VIDEO",
  "AUDIO",
  "CANVAS",
  "IFRAME",
  "OBJECT",
  "EMBED",
  "INPUT",
  "SELECT",
  "TEXTAREA",
  "BUTTON",
]);

const BOX_LAYOUTS = new Set(["flex", "inline-flex", "grid", "inline-grid"]);

const px = (value: string) => Number.parseFloat(value) || 0;

const isTransparent = (color: string) =>
  color === "transparent" || /^rgba\(.*,\s*0\)$/u.test(color);

const isPlainInline = (el: Element, style: CSSStyleDeclaration) =>
  isHtmlElement(el) &&
  !REPLACED.has(el.tagName) &&
  style.display === "inline" &&
  (style.position === "static" || style.position === "relative") &&
  style.visibility === "visible" &&
  px(style.opacity) === 1 &&
  isTransparent(style.backgroundColor) &&
  style.backgroundImage === "none" &&
  [
    style.borderTopWidth,
    style.borderRightWidth,
    style.borderBottomWidth,
    style.borderLeftWidth,
    style.paddingLeft,
    style.paddingRight,
    style.marginLeft,
    style.marginRight,
  ].every((value) => px(value) === 0);

/**
 * The text of an element that holds only inline text (text, plain inline elements around text and
 * `<br>`), in page order, so it can become one text layer with styled runs; `null` for anything
 * else (boxes, images, controls, flex or grid content, preformatted text). It reads through shadow
 * roots and slots, as the browser lays the text out, and skips what has `display: none`, hidden
 * `<br>`s too: pages keep breaks for other widths and hide them at this one.
 *
 * @param el - The element.
 * @param style - Its computed style.
 * @returns Its pieces of text and breaks, or `null`.
 */
export const inlineItems = (el: Element, style: CSSStyleDeclaration) => {
  if (BOX_LAYOUTS.has(style.display) || style.whiteSpace.startsWith("pre")) {
    return null;
  }

  const items: InlineItem[] = [];

  const visit = (parent: Element, parentStyle: CSSStyleDeclaration) => {
    for (const child of boxChildren(parent)) {
      if (isText(child)) {
        items.push({ node: child, style: parentStyle });
      } else if (isElement(child)) {
        const childStyle = styleOf(child);

        if (childStyle.display === "none") {
          continue;
        }

        if (child.tagName === "BR") {
          items.push("break");
          continue;
        }

        if (!isPlainInline(child, childStyle) || !visit(child, childStyle)) {
          return false;
        }
      }
    }

    return true;
  };

  if (!visit(el, style)) {
    return null;
  }

  const hasText = items.some(
    (item) => item !== "break" && (item.node.nodeValue ?? "").trim() !== ""
  );

  return hasText ? items : null;
};

/** For each UTF-16 unit of a piece, the line it was drawn on, or `null` (spaces, undrawn units). */
export type UnitLines = readonly (number | null)[];

/**
 * Numbers lines from 0 as characters' boxes come in reading order. A box starts a new line when
 * its top is below the middle of the line so far: with tight leading a line's glyph boxes reach
 * into the next line, and a bigger font on the same line starts higher, not lower.
 *
 * @returns A function taking each box's top and bottom, in reading order, and giving its line.
 */
export const lineNumberer = () => {
  let line = -1;
  let top = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;

  return (box: { readonly top: number; readonly bottom: number }) => {
    if (box.top > (top + bottom) / 2 || line === -1) {
      line += 1;
      ({ top, bottom } = box);
    } else {
      top = Math.min(top, box.top);
      bottom = Math.max(bottom, box.bottom);
    }

    return line;
  };
};

const unitsAt = (text: string, i: number) =>
  (text.codePointAt(i) ?? 0) > 0xff_ff ? 2 : 1;

const codePointStarts = (text: string, start: number, end: number) => {
  const starts: number[] = [];

  for (let i = start; i < end; i += unitsAt(text, i)) {
    starts.push(i);
  }

  return starts;
};

/**
 * Number the lines the browser drew `items` on, from 0 across all of them. One layout query per
 * word: its characters share its line. A word broken across lines (a long URL) is measured a
 * character at a time, and a piece on one line only needs its first word measured.
 *
 * @param items - The pieces of one run of text, in page order.
 * @returns For each piece its units' lines, `null` for a break.
 */
export const measureLines = (items: readonly InlineItem[]) => {
  const place = lineNumberer();

  const lineOf = (rect: DOMRect | undefined) =>
    rect === undefined ? null : place(rect);

  return items.map((item) => {
    if (item === "break") {
      return null;
    }

    const { node } = item;
    const text = node.nodeValue ?? "";
    const range = node.ownerDocument.createRange();

    const drawn = (start: number, end: number) => {
      range.setStart(node, start);
      range.setEnd(node, end);

      return [...range.getClientRects()].filter(
        (rect) => rect.width > 0 || rect.height > 0
      );
    };

    range.selectNodeContents(node);
    const single = lineCount(range.getClientRects()) <= 1;

    const lines: (number | null)[] = Array.from(
      { length: text.length },
      () => null
    );

    let shared: number | null = null;

    for (const word of text.matchAll(/\S+/gu)) {
      const starts = codePointStarts(
        text,
        word.index,
        word.index + word[0].length
      );

      if (single && shared !== null) {
        for (const i of starts) {
          lines[i] = shared;
        }

        continue;
      }

      const rects = drawn(word.index, word.index + word[0].length);

      if (lineCount(rects) <= 1) {
        const line = lineOf(rects[0]);
        shared = line ?? shared;

        for (const i of starts) {
          lines[i] = line;
        }
      } else {
        for (const i of starts) {
          lines[i] = lineOf(drawn(i, i + unitsAt(text, i))[0]);
        }
      }
    }

    return lines;
  });
};

/**
 * A piece's text, the line of each of its UTF-16 units and its computed `white-space` (`normal`
 * when left out), or a `<br>`.
 */
export type ComposeItem =
  | {
      readonly text: string;
      readonly lines: UnitLines;
      readonly whiteSpace?: string;
    }
  | "break";

/** One text made of several pieces, each UTF-16 unit tagged with the piece it came from. */
export interface ComposedText {
  readonly chars: string;
  /** For each UTF-16 unit of `chars`, the index of the item it came from. */
  readonly owners: readonly number[];
}

const whiteSpaceRules = (whiteSpace = "normal") => {
  const keepsBreaks =
    whiteSpace.startsWith("pre") || whiteSpace === "break-spaces";

  return { keepsBreaks, keepsSpaces: keepsBreaks && whiteSpace !== "pre-line" };
};

const keptRange = (chars: string, kept: readonly boolean[]) => {
  const visible = (unit: number) =>
    kept[unit] === true || !/\s/u.test(chars[unit] ?? "");

  let start = 0;
  let end = chars.length;

  while (start < end && !visible(start)) {
    start += 1;
  }

  while (end > start && !visible(end - 1)) {
    end -= 1;
  }

  return { start, end: chars[end - 1] === "\n" ? end - 1 : end };
};

/**
 * The characters `items` show, as one text: whitespace collapsed as CSS does (spaces and line
 * feeds kept where `white-space` preserves them), and a line break wherever a `<br>` broke the
 * line or the browser wrapped it, so the lines stay as the page drew them even where FigCraft's
 * fonts are narrower or wider.
 *
 * @param items - Each piece's text and lines, in page order.
 * @returns The text, and which item each of its units came from.
 */
export const composeText = (items: readonly ComposeItem[]) => {
  let chars = "";
  const owners: number[] = [];
  const kept: boolean[] = [];
  let line: number | null = null;

  const push = (text: string, owner: number, keep: boolean) => {
    chars += text;
    owners.push(...Array.from({ length: text.length }, () => owner));
    kept.push(...Array.from({ length: text.length }, () => keep));
  };

  const dropCollapsedSpace = () => {
    if (chars.endsWith(" ") && kept.at(-1) === false) {
      chars = chars.slice(0, -1);
      owners.pop();
      kept.pop();
    }
  };

  const breakLine = (owner: number) => {
    if (chars.endsWith(" ")) {
      chars = `${chars.slice(0, -1)}\n`;
      kept[kept.length - 1] = false;
    } else if (chars !== "" && !chars.endsWith("\n")) {
      push("\n", owner, false);
    }
  };

  const addSpace = (
    char: string,
    owner: number,
    rules: ReturnType<typeof whiteSpaceRules>
  ) => {
    if (rules.keepsBreaks && char === "\n") {
      if (!rules.keepsSpaces) {
        dropCollapsedSpace();
      }

      push(char, owner, true);
      line = null;
    } else if (rules.keepsSpaces) {
      push(char, owner, true);
    } else if (chars !== "" && !chars.endsWith(" ") && !chars.endsWith("\n")) {
      push(" ", owner, false);
    }
  };

  const addVisible = (char: string, owner: number, charLine: number | null) => {
    if (line !== null && charLine !== null && charLine > line) {
      breakLine(owner);
    }

    line = charLine ?? line;
    push(char, owner, true);
  };

  for (const [index, item] of items.entries()) {
    if (item === "break") {
      dropCollapsedSpace();
      push("\n", owners.at(-1) ?? index, false);
      line = null;
      continue;
    }

    const rules = whiteSpaceRules(item.whiteSpace);

    for (let i = 0; i < item.text.length;) {
      const char = String.fromCodePoint(item.text.codePointAt(i) ?? 0);

      if (/\s/u.test(char)) {
        addSpace(char, index, rules);
      } else {
        addVisible(char, index, item.lines[i] ?? null);
      }

      i += char.length;
    }
  }

  const { start, end } = keptRange(chars, kept);

  return {
    chars: chars.slice(start, end),
    owners: owners.slice(start, end),
  } satisfies ComposedText;
};

/**
 * `text` with each item's text-transform applied, keeping each UTF-16 unit's owner.
 *
 * @param text - The composed text.
 * @param transformOf - The `text-transform` of the item at an index.
 * @returns The transformed text, and which item each of its units came from.
 */
export const transformOwned = (
  text: ComposedText,
  transformOf: (owner: number) => string
) => {
  let chars = "";
  const owners: number[] = [];

  for (let start = 0; start < text.chars.length;) {
    const owner = text.owners[start] ?? 0;
    let end = start + 1;

    while (end < text.chars.length && text.owners[end] === owner) {
      end += 1;
    }

    const shown = transformText(
      text.chars.slice(start, end),
      transformOf(owner)
    );

    chars += shown;
    owners.push(...Array.from({ length: shown.length }, () => owner));
    start = end;
  }

  return { chars, owners } satisfies ComposedText;
};

/**
 * Character style ids for `owners`: 0 where an item's style is `base`, else 1 + its index in the
 * returned styles. `ids` is empty when everything has the base style.
 *
 * @param owners - For each UTF-16 unit, the item it came from.
 * @param characterStyleAt - The style of the item at an index.
 * @param base - The text layer's own style.
 * @returns Each unit's style id, and the styles other than `base`.
 */
export const styleRuns = (
  owners: readonly number[],
  characterStyleAt: (owner: number) => CharacterStyle,
  base: CharacterStyle
) => {
  const baseKey = JSON.stringify(base);
  const styles: CharacterStyle[] = [];
  const idOf = new Map<string, number>([[baseKey, 0]]);

  const ids = owners.map((owner) => {
    const style = characterStyleAt(owner);
    const key = JSON.stringify(style);
    let id = idOf.get(key);

    if (id === undefined) {
      styles.push(style);
      id = styles.length;
      idOf.set(key, id);
    }

    return id;
  });

  return { ids: ids.some((id) => id !== 0) ? ids : [], styles };
};

const drawnBox = (items: readonly InlineItem[]) => {
  let box: { left: number; top: number; right: number; bottom: number } | null =
    null;

  for (const item of items) {
    if (item === "break") {
      continue;
    }

    const range = item.node.ownerDocument.createRange();
    range.selectNodeContents(item.node);
    const rect = range.getBoundingClientRect();

    if (rect.width > 0 || rect.height > 0) {
      box = box
        ? {
            left: Math.min(box.left, rect.left),
            top: Math.min(box.top, rect.top),
            right: Math.max(box.right, rect.right),
            bottom: Math.max(box.bottom, rect.bottom),
          }
        : {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
          };
    }
  }

  return (
    box &&
    new DOMRect(box.left, box.top, box.right - box.left, box.bottom - box.top)
  );
};

/**
 * Whether what the box around drawn characters shows is nothing: the element's own clipping kept
 * it to a sliver (a screen-reader-only run reports full rectangles in a 1px box), or the page
 * never had it on its canvas (the hanging-indent hack draws at −9999px). Either would paste as
 * text the page never showed.
 *
 * @param box - The box around the characters the browser drew.
 * @param scrollX - How far the page is scrolled sideways.
 * @returns Whether the text would paste as something the page never showed.
 */
export const showsNothing = (
  box: Pick<DOMRect, "width" | "height" | "right">,
  scrollX: number
) => box.width < 2 || box.height < 2 || box.right + scrollX <= 0;

/** The parts of a computed style that say what a box clips and how thick its edges are. */
export type ClipBoxStyle = Pick<
  CSSStyleDeclaration,
  | "overflowX"
  | "overflowY"
  | "borderTopWidth"
  | "borderRightWidth"
  | "borderBottomWidth"
  | "borderLeftWidth"
>;

/**
 * Whether the element, which keeps what overflows its box, shows almost none of `box`: what
 * shows of the characters' rectangles is their overlap with the element's padding box, and the
 * browser reports those rectangles unclipped. A screen-reader-only element (1px tall,
 * `overflow: hidden`) hides its text this way.
 *
 * @param style - The element's computed style.
 * @param rect - The element's border box.
 * @param box - The box around its drawn characters.
 * @returns Whether less than 2px of the text shows either way.
 */
export const clippedToNothing = (
  style: ClipBoxStyle,
  rect: Pick<DOMRect, "left" | "top" | "right" | "bottom">,
  box: Pick<DOMRect, "left" | "top" | "right" | "bottom">
) => {
  if (style.overflowX === "visible" && style.overflowY === "visible") {
    return false;
  }

  const left = Math.max(box.left, rect.left + px(style.borderLeftWidth));
  const top = Math.max(box.top, rect.top + px(style.borderTopWidth));
  const right = Math.min(box.right, rect.right - px(style.borderRightWidth));

  const bottom = Math.min(
    box.bottom,
    rect.bottom - px(style.borderBottomWidth)
  );

  return right - left < 2 || bottom - top < 2;
};

/**
 * `items` as one run of text in the element at `rect` with computed `style`: its characters, line
 * breaks and styled stretches, placed where the browser drew them, at the box its lines take.
 * With `ownsElement` (the element holds only this text), the run also takes the content box's
 * height: its line boxes, which is how FigCraft sizes text too, where the glyphs alone are
 * shorter. The run never wraps: every line the browser drew already ends in a line break, and
 * wrapping again in FigCraft's font, often a little wider than the page's, would break the lines
 * twice.
 *
 * @param items - The element's pieces of text and breaks.
 * @param style - The element's computed style.
 * @param rect - The element's border box.
 * @param characterStyleOf - The character style for a computed style.
 * @param ownsElement - Whether the element holds only this text.
 * @returns The run, or `null` when nothing shows.
 */
export const inlineRun = (
  items: readonly InlineItem[],
  style: CSSStyleDeclaration,
  rect: DOMRect,
  characterStyleOf: (style: CSSStyleDeclaration) => CharacterStyle,
  ownsElement = false
) => {
  const box = drawnBox(items);

  if (box === null) {
    return null;
  }

  const piece = items.find((item): item is Piece => item !== "break");
  const scrollX = piece?.node.ownerDocument.defaultView?.scrollX ?? 0;

  if (showsNothing(box, scrollX) || clippedToNothing(style, rect, box)) {
    return null;
  }

  const lines = measureLines(items);

  const composed = composeText(
    items.map((item, i) =>
      item === "break"
        ? item
        : {
            text: item.node.nodeValue ?? "",
            lines: lines[i] ?? [],
            whiteSpace: item.style.whiteSpace,
          }
    )
  );

  const styleAt = (owner: number) => {
    const item = items[owner];

    return item === undefined || item === "break" ? style : item.style;
  };

  const text = transformOwned(
    composed,
    (owner) => styleAt(owner).textTransform
  );

  if (text.chars === "") {
    return null;
  }

  const runs = styleRuns(
    text.owners,
    (owner) => characterStyleOf(styleAt(owner)),
    characterStyleOf(style)
  );

  const top = px(style.borderTopWidth) + px(style.paddingTop);
  const bottom = px(style.borderBottomWidth) + px(style.paddingBottom);

  return {
    chars: text.chars,
    box: {
      x: box.left - rect.left,
      y: ownsElement ? top : box.top - rect.top,
      w: box.width,
      h: ownsElement ? rect.height - top - bottom : box.height,
    },
    wraps: false,
    characterStyleIds: runs.ids,
    characterStyles: runs.styles,
  } satisfies TextRun;
};

import {
  boxChildren,
  isElement,
  isHtmlElement,
  isText,
  styleOf,
} from "@/src/capture/dom";
import { fontIconOf } from "@/src/capture/font-icon";
import { linkOf } from "@/src/capture/link";
import type { CharacterStyle } from "@/src/capture/model";
import { textAlignOf, transformText } from "@/src/capture/style";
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

const COLLAPSIBLE = /[\t\n\f\r ]/u;

const WORD = /[^\t\n\f\r ]+/gu;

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
 * @param children - Its children as laid out, when already read.
 * @returns Its pieces of text and breaks, or `null`.
 */
export const inlineItems = (
  el: Element,
  style: CSSStyleDeclaration,
  children: readonly Node[] = boxChildren(el)
) => {
  if (BOX_LAYOUTS.has(style.display) || style.whiteSpace.startsWith("pre")) {
    return null;
  }

  const items: InlineItem[] = [];

  const visit = (
    parent: Element,
    parentStyle: CSSStyleDeclaration,
    nodes: readonly Node[] = boxChildren(parent)
  ) => {
    for (const child of nodes) {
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

        if (
          !isPlainInline(child, childStyle) ||
          fontIconOf(child) !== null ||
          !visit(child, childStyle)
        ) {
          return false;
        }
      }
    }

    return true;
  };

  if (!visit(el, style, children)) {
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

    for (const word of text.matchAll(WORD)) {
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
    kept[unit] === true || !COLLAPSIBLE.test(chars[unit] ?? "");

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

      if (COLLAPSIBLE.test(char)) {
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
  const idOfOwner = new Map<number, number>();

  const ownerId = (owner: number) => {
    const style = characterStyleAt(owner);
    const key = JSON.stringify(style);
    let id = idOf.get(key);

    if (id === undefined) {
      styles.push(style);
      id = styles.length;
      idOf.set(key, id);
    }

    idOfOwner.set(owner, id);

    return id;
  };

  const ids = owners.map((owner) => idOfOwner.get(owner) ?? ownerId(owner));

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

const isPiece = (item: InlineItem): item is Piece => item !== "break";

const edgeSpaceDrawn = (items: readonly InlineItem[], atEnd: boolean) => {
  const ordered = atEnd ? items.toReversed() : items;

  for (const item of ordered) {
    if (!isPiece(item)) {
      return false;
    }

    const text = item.node.nodeValue ?? "";
    const units = text.split("").map((unit) => COLLAPSIBLE.test(unit));
    const visible = atEnd ? units.lastIndexOf(false) : units.indexOf(false);

    const [start, end] = atEnd
      ? [visible + 1, text.length]
      : [0, visible === -1 ? text.length : visible];

    if (start < end && !whiteSpaceRules(item.style.whiteSpace).keepsSpaces) {
      const range = item.node.ownerDocument.createRange();
      range.setStart(item.node, start);
      range.setEnd(item.node, end);

      if ([...range.getClientRects()].some((rect) => rect.width > 0)) {
        return true;
      }
    }

    if (visible !== -1) {
      return false;
    }
  }

  return false;
};

const withDrawnEdgeSpaces = (
  composed: ComposedText,
  items: readonly InlineItem[]
) => {
  const first = items.findIndex(isPiece);
  const last = items.findLastIndex(isPiece);
  const leading = !/^\s/u.test(composed.chars) && edgeSpaceDrawn(items, false);
  const trailing = !/\s$/u.test(composed.chars) && edgeSpaceDrawn(items, true);

  return {
    chars: `${leading ? " " : ""}${composed.chars}${trailing ? " " : ""}`,
    owners: [
      ...(leading ? [first] : []),
      ...composed.owners,
      ...(trailing ? [last] : []),
    ],
  } satisfies ComposedText;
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

const linked = (base: CharacterStyle, link: string | null) =>
  link === null ? base : ({ ...base, link } satisfies CharacterStyle);

/**
 * The line height a run's lines are drawn at: the tallest of its element's and its pieces', as a
 * line box grows to the tallest inline box on it. A badge sets `font-size: 0; line-height: 0` on
 * its box and the real ones on the text inside. An element whose line height is `normal` keeps it.
 *
 * @param own - The element's computed `line-height`.
 * @param pieces - The computed `line-height` of each piece of its text.
 * @returns The computed `line-height` to draw the run at.
 */
export const drawnLineHeight = (own: string, pieces: readonly string[]) => {
  const ownPx = Number.parseFloat(own);

  if (!Number.isFinite(ownPx)) {
    return own;
  }

  const tallest = Math.max(
    ownPx,
    ...pieces.flatMap((piece) => {
      const value = Number.parseFloat(piece);

      return Number.isFinite(value) ? [value] : [];
    })
  );

  return tallest === ownPx ? own : `${tallest}px`;
};

/**
 * The line boxes around a run's glyphs. The browser measures inline text by its glyphs (an inline
 * element's box, a range's rectangles) and centres each line's glyphs in its line height, where
 * FigCraft sizes a text layer to its lines from the top: a layer the glyphs' height would grow
 * down and draw its text lower than the page did.
 *
 * @param glyphs - Where the glyphs reach, top and height.
 * @param lineHeight - The computed `line-height` the lines are drawn at.
 * @param lines - How many lines the run has.
 * @returns The top and height of its lines; the glyphs' when the line height is `normal`.
 */
export const aroundGlyphs = (
  glyphs: { readonly y: number; readonly h: number },
  lineHeight: string,
  lines: number
) => {
  const line = Number.parseFloat(lineHeight);

  if (!Number.isFinite(line) || line <= 0) {
    return { y: glyphs.y, h: glyphs.h };
  }

  const h = line * lines;

  return { y: glyphs.y - (h - glyphs.h) / 2, h };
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

  const piece = items.find(isPiece);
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

  if (composed.chars === "") {
    return null;
  }

  const styleAt = (owner: number) => {
    const item = items[owner];

    return item === undefined || item === "break" ? style : item.style;
  };

  const text = transformOwned(
    withDrawnEdgeSpaces(composed, items),
    (owner) => styleAt(owner).textTransform
  );

  if (text.chars === "") {
    return null;
  }

  const linkAt = (owner: number) => {
    const item = items[owner];

    return item === undefined || item === "break" ? null : linkOf(item.node);
  };

  const links = new Set([...new Set(text.owners)].map(linkAt));
  const [shared = null] = links.size === 1 ? links : [];

  const runs = styleRuns(
    text.owners,
    (owner) => linked(characterStyleOf(styleAt(owner)), linkAt(owner)),
    linked(characterStyleOf(style), shared)
  );

  const top = px(style.borderTopWidth) + px(style.paddingTop);
  const bottom = px(style.borderBottomWidth) + px(style.paddingBottom);

  const lineHeight = drawnLineHeight(
    style.lineHeight,
    items.flatMap((item) => (isPiece(item) ? [item.style.lineHeight] : []))
  );

  const vertical =
    ownsElement && style.display !== "inline"
      ? { y: top, h: rect.height - top - bottom }
      : aroundGlyphs(
          { y: box.top - rect.top, h: box.height },
          lineHeight,
          text.chars.split("\n").length
        );

  return {
    chars: text.chars,
    box: {
      x: box.left - rect.left,
      y: vertical.y,
      w: box.width,
      h: vertical.h,
    },
    wraps: false,
    characterStyleIds: runs.ids,
    characterStyles: runs.styles,
    ...(shared !== null && { link: shared }),
    ...(lineHeight !== style.lineHeight && { lineHeight }),
  } satisfies TextRun;
};

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const lineBoxes = (items: readonly InlineItem[]) => {
  const place = lineNumberer();
  const boxes: Edges[] = [];

  for (const item of items) {
    if (!isPiece(item)) {
      continue;
    }

    const range = item.node.ownerDocument.createRange();
    range.selectNodeContents(item.node);

    for (const rect of range.getClientRects()) {
      if (rect.width > 0) {
        const line = place(rect);
        const box = boxes[line];

        boxes[line] = box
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
  }

  return boxes;
};

const unionOf = (boxes: readonly Edges[]) => ({
  left: Math.min(...boxes.map((box) => box.left)),
  top: Math.min(...boxes.map((box) => box.top)),
  right: Math.max(...boxes.map((box) => box.right)),
  bottom: Math.max(...boxes.map((box) => box.bottom)),
});

/**
 * The lines of a left-aligned run, split where its first line starts right of the others: text
 * that follows an inline box (a padded `<code>`, a badge) on its line and wraps. FigCraft starts
 * every line of a text layer at the same left edge, so that first line becomes a layer of its own,
 * placed where the browser drew it, and the lines after it another.
 *
 * @param run - The run, its lines ending in line breaks.
 * @param lines - The box around each line the browser drew it on, in page coordinates.
 * @param rect - The element's border box, which the run's box is relative to.
 * @param lineHeight - The computed `line-height` its lines are drawn at, which the parts' boxes
 *   are grown to around the glyphs.
 * @returns The run, or its first line and the rest.
 */
export const splitIndentedRun = (
  run: TextRun,
  lines: readonly Edges[],
  rect: Pick<DOMRect, "left" | "top">,
  lineHeight = "normal"
) => {
  const [first, ...rest] = lines;
  const breakAt = run.chars.indexOf("\n");

  if (
    first === undefined ||
    rest.length === 0 ||
    breakAt === -1 ||
    run.chars.split("\n").length !== lines.length ||
    first.left <= unionOf(rest).left + 1
  ) {
    return [run];
  }

  const placed = (box: Edges, count: number) => ({
    x: box.left - rect.left,
    w: box.right - box.left,
    ...aroundGlyphs(
      { y: box.top - rect.top, h: box.bottom - box.top },
      lineHeight,
      count
    ),
  });

  const ids = (start: number, end?: number) =>
    run.characterStyleIds.length === 0
      ? []
      : run.characterStyleIds.slice(start, end);

  return [
    {
      ...run,
      chars: run.chars.slice(0, breakAt),
      box: placed(first, 1),
      characterStyleIds: ids(0, breakAt),
    },
    {
      ...run,
      chars: run.chars.slice(breakAt + 1),
      box: placed(unionOf(rest), rest.length),
      characterStyleIds: ids(breakAt + 1),
    },
  ] satisfies TextRun[];
};

/**
 * `items` as text layers' runs: one, as {@link inlineRun} makes it, or, for left-aligned text
 * whose first line starts right of its others, that line and the rest apart.
 *
 * @param items - The element's pieces of text and breaks.
 * @param style - The element's computed style.
 * @param rect - The element's border box.
 * @param characterStyleOf - The character style for a computed style.
 * @param ownsElement - Whether the element holds only this text.
 * @returns The runs, none when nothing shows.
 */
export const inlineRuns = (
  items: readonly InlineItem[],
  style: CSSStyleDeclaration,
  rect: DOMRect,
  characterStyleOf: (style: CSSStyleDeclaration) => CharacterStyle,
  ownsElement = false
) => {
  const run = inlineRun(items, style, rect, characterStyleOf, ownsElement);

  if (run === null) {
    return [];
  }

  const align = textAlignOf(style.textAlign);

  return align === "LEFT" || align === "JUSTIFIED"
    ? splitIndentedRun(
        run,
        lineBoxes(items),
        rect,
        run.lineHeight ?? style.lineHeight
      )
    : [run];
};

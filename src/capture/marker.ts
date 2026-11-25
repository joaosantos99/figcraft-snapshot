import { isElement, styleOf } from "@/src/capture/dom";

const ROMAN: readonly [number, string][] = [
  [1000, "m"],
  [900, "cm"],
  [500, "d"],
  [400, "cd"],
  [100, "c"],
  [90, "xc"],
  [50, "l"],
  [40, "xl"],
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];

const roman = (n: number) => {
  let rest = n;
  let out = "";

  for (const [value, digits] of ROMAN) {
    while (rest >= value) {
      out += digits;
      rest -= value;
    }
  }

  return out;
};

const latinLetters = (n: number) => {
  let rest = n;
  let out = "";

  while (rest > 0) {
    rest -= 1;
    out = String.fromCodePoint(97 + (rest % 26)) + out;
    rest = Math.floor(rest / 26);
  }

  return out;
};

const BULLETS = new Map([
  ["disc", "•"],
  ["circle", "◦"],
  ["square", "▪"],
]);

/**
 * The text a list item's marker shows for `list-style-type` and its number, with the space after
 * it: `"1. "`, `"• "`. `null` for no marker, or a counter style it doesn't know.
 *
 * @param type - The computed `list-style-type`, a quoted string too.
 * @param ordinal - The item's number in its list.
 * @returns The marker's text, or `null`.
 */
export const markerText = (type: string, ordinal: number) => {
  const quoted = /^"(?<text>.*)"$/u.exec(type)?.groups?.text;

  if (quoted !== undefined) {
    return quoted === "" ? null : quoted;
  }

  const bullet = BULLETS.get(type);

  if (bullet !== undefined) {
    return `${bullet} `;
  }

  if (type === "decimal") {
    return `${ordinal}. `;
  }

  if (type === "decimal-leading-zero") {
    return `${ordinal < 10 && ordinal >= 0 ? "0" : ""}${ordinal}. `;
  }

  if (ordinal <= 0) {
    return null;
  }

  switch (type) {
    case "lower-alpha":
    case "lower-latin": {
      return `${latinLetters(ordinal)}. `;
    }

    case "upper-alpha":
    case "upper-latin": {
      return `${latinLetters(ordinal).toUpperCase()}. `;
    }

    case "lower-roman": {
      return `${roman(ordinal)}. `;
    }

    case "upper-roman": {
      return `${roman(ordinal).toUpperCase()}. `;
    }

    default: {
      return null;
    }
  }
};

const isListItem = (node: Node): node is Element =>
  isElement(node) && styleOf(node).display === "list-item";

/**
 * The number a list item counts as in its list: the list's `start`, `reversed` and `value`s.
 *
 * @param item - A list item.
 * @returns Its number.
 */
export const listOrdinal = (item: Element) => {
  const list = item.parentElement;
  const items = list ? [...list.childNodes].filter(isListItem) : [item];
  const reversed = list?.hasAttribute("reversed") === true;
  const start = Number.parseInt(list?.getAttribute("start") ?? "", 10);
  let n = reversed ? items.length : 1;

  if (Number.isFinite(start)) {
    n = start;
  }

  for (const other of items) {
    const value = Number.parseInt(other.getAttribute("value") ?? "", 10);

    if (Number.isFinite(value)) {
      n = value;
    }

    if (other === item) {
      return n;
    }

    n += reversed ? -1 : 1;
  }

  return n;
};

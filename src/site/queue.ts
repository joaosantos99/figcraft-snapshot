/** The most pages one site copy captures, the start page included. */
export const MAX_PAGES = 50;

/**
 * The pages a site copy has left to visit, breadth first from the start page: the pages it links
 * to, then the pages they link to, and so on. Each address is visited once, and so is a page
 * reached at a second address by a redirect. It stops handing out pages once `max` were captured.
 */
export class SiteQueue {
  readonly #seen = new Set<string>();
  readonly #waiting: string[] = [];
  readonly #max: number;
  #captured = 0;

  /**
   * @param start - The start page's address, captured first and never visited again.
   * @param max - The most pages to capture, the start page included.
   */
  constructor(start: string, max = MAX_PAGES) {
    this.#seen.add(start);
    this.#max = max;
  }

  /**
   * Queue the pages a captured page links to, leaving out those already seen.
   *
   * @param urls - The pages' addresses.
   */
  add(urls: Iterable<string>) {
    for (const url of urls) {
      if (!this.#seen.has(url)) {
        this.#seen.add(url);
        this.#waiting.push(url);
      }
    }
  }

  /**
   * The next page to visit.
   *
   * @returns Its address, or `undefined` when none is left or enough pages were captured.
   */
  next() {
    return this.#captured >= this.#max ? undefined : this.#waiting.shift();
  }

  /**
   * Note where a visit ended up, which a redirect can change.
   *
   * @param asked - The address the visit asked for.
   * @param landed - The address the page loaded at.
   * @returns Whether the page is new: `false` when a redirect landed on a page already seen.
   */
  arrived(asked: string, landed: string) {
    if (asked === landed) {
      return true;
    }

    if (this.#seen.has(landed)) {
      return false;
    }

    this.#seen.add(landed);

    return true;
  }

  /** Count a captured page towards the most there may be. */
  captured() {
    this.#captured += 1;
  }

  /**
   * How many pages were captured.
   *
   * @returns The count.
   */
  get count() {
    return this.#captured;
  }

  /**
   * How many pages the copy knows of: those captured and those waiting, up to the most there may be.
   *
   * @returns The count.
   */
  get known() {
    return Math.min(this.#max, this.#captured + this.#waiting.length);
  }

  /**
   * Whether the copy stopped at the most pages with some still waiting.
   *
   * @returns Whether it was capped.
   */
  get capped() {
    return this.#captured >= this.#max && this.#waiting.length > 0;
  }
}

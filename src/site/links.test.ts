// @vitest-environment happy-dom
import { describe, expect, it } from "@effect/vitest";

import { crawlUrl, pageLinks, pagePath } from "@/src/site/links";

const ORIGIN = "https://example.com";
const BASE = "https://example.com/docs/intro";

describe(crawlUrl, () => {
  it("keeps a page of the same origin, resolved against the base", () => {
    // GIVEN a relative link
    const href = "../pricing";

    // WHEN turning it into an address to visit
    const url = crawlUrl(href, BASE, ORIGIN);

    // THEN it is the page on the site
    expect(url).toBe("https://example.com/pricing");
  });

  it("drops the hash and keeps the query", () => {
    // GIVEN a link with a query and a hash
    const href = "/blog?page=2#comments";

    // WHEN turning it into an address to visit
    const url = crawlUrl(href, BASE, ORIGIN);

    // THEN only the hash is gone
    expect(url).toBe("https://example.com/blog?page=2");
  });

  it("leaves out links that aren't pages of the site", () => {
    // GIVEN links to another origin, another scheme, mail, FTP, a PDF and an image
    const hrefs = [
      "https://other.example/about",
      "http://example.com/insecure",
      "mailto:hi@example.com",
      "ftp://example.com/file",
      "/files/report.PDF",
      "/logo.png",
    ];

    // WHEN turning each into an address to visit
    const urls = hrefs.map((href) => crawlUrl(href, BASE, ORIGIN));

    // THEN none is visited
    expect(urls).toStrictEqual(hrefs.map(() => null));
  });
});

describe(pageLinks, () => {
  it("lists each page once, in order, without downloads", () => {
    // GIVEN a page linking to the site twice over, elsewhere, and to a download
    document.body.innerHTML = `
      <a href="/b">B</a>
      <a href="/a#top">A</a>
      <a href="/b">B again</a>
      <a href="https://other.example/">Other</a>
      <a href="/export" download>Export</a>`;

    // WHEN collecting its links
    const links = pageLinks(document, document.location.origin);

    // THEN each page of the site appears once, where it first appears
    expect(links).toStrictEqual([
      new URL("/b", document.baseURI).href,
      new URL("/a", document.baseURI).href,
    ]);
  });
});

describe(pagePath, () => {
  it("names a page by its path and query", () => {
    // GIVEN the home page and a paged list
    const urls = ["https://example.com/", "https://example.com/blog?page=2"];

    // WHEN naming them
    const paths = urls.map(pagePath);

    // THEN each is its path
    expect(paths).toStrictEqual(["/", "/blog?page=2"]);
  });
});

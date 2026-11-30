const PAGE_PROTOCOLS = new Set(["http:", "https:"]);

const NOT_A_PAGE =
  /\.(?:pdf|zip|gz|tgz|rar|7z|dmg|exe|pkg|apk|png|jpe?g|gif|webp|avif|svg|ico|bmp|tiff?|mp4|webm|mov|m4v|mp3|wav|ogg|flac|xml|json|csv|txt|rss|atom|css|js|mjs|map|woff2?|ttf|otf)$/iu;

/**
 * The address the crawl visits for a link, or `null` when it isn't a page of the site: on
 * another origin, not http(s), or a file (a PDF, an image, a feed). The hash goes, since it only
 * scrolls the same page; the query stays, since it can make a page of its own.
 *
 * @param href - The link's `href`, as written.
 * @param base - The address relative links resolve against: the page's base URI.
 * @param origin - The site's origin.
 * @returns The page's address, or `null`.
 */
export const crawlUrl = (href: string, base: string, origin: string) => {
  const url = URL.parse(href.trim(), base);

  if (
    url === null ||
    !PAGE_PROTOCOLS.has(url.protocol) ||
    url.origin !== origin ||
    NOT_A_PAGE.test(url.pathname)
  ) {
    return null;
  }

  url.hash = "";

  return url.href;
};

/**
 * The site's pages a document links to, once each, in the order they appear. Links that download
 * a file are left out.
 *
 * @param doc - The page, from any window.
 * @param origin - The site's origin.
 * @returns The pages' addresses.
 */
export const pageLinks = (doc: Document, origin: string) => [
  ...new Set(
    [...doc.querySelectorAll("a[href]")].flatMap((link) => {
      const url = link.hasAttribute("download")
        ? null
        : crawlUrl(link.getAttribute("href") ?? "", doc.baseURI, origin);

      return url === null ? [] : [url];
    })
  ),
];

/**
 * How a page is named in the bar and as its layer: its path, with its query.
 *
 * @param url - The page's address.
 * @returns The path and query, such as `/pricing` or `/blog?page=2`.
 */
export const pagePath = (url: string) => {
  const parsed = URL.parse(url);

  return parsed === null ? url : `${parsed.pathname}${parsed.search}`;
};

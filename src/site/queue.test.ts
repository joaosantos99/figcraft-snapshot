import { describe, expect, it } from "@effect/vitest";

import { SiteQueue } from "@/src/site/queue";

const drain = (queue: SiteQueue) => {
  const visited: string[] = [];

  for (let url = queue.next(); url !== undefined; url = queue.next()) {
    visited.push(url);
    queue.captured();
  }

  return visited;
};

describe(SiteQueue, () => {
  it("hands out pages breadth first, each once", () => {
    // GIVEN a start page linking to /a and /b, and /a linking back and on to /c
    const queue = new SiteQueue("/");
    queue.captured();
    queue.add(["/a", "/b"]);
    const first = queue.next();
    queue.captured();
    queue.add(["/", "/b", "/c"]);

    // WHEN visiting the rest
    const rest = drain(queue);

    // THEN the start page's links come before /a's, and none twice
    expect([first, ...rest]).toStrictEqual(["/a", "/b", "/c"]);
  });

  it("skips a page a redirect lands on twice", () => {
    // GIVEN a start page at / and a link to /index.html, which redirects to /
    const queue = new SiteQueue("/");
    queue.add(["/index.html"]);

    // WHEN the visit lands back on the start page
    const fresh = queue.arrived("/index.html", "/");

    // THEN it isn't a new page
    expect(fresh).toBeFalsy();
  });

  it("stops at the most pages, saying it stopped with some left", () => {
    // GIVEN a queue of at most 3 pages, with the start page captured and 4 linked
    const queue = new SiteQueue("/", 3);
    queue.captured();
    queue.add(["/a", "/b", "/c", "/d"]);

    // WHEN visiting all it hands out
    const visited = drain(queue);

    // THEN it stops at 3 pages in all, capped
    expect({ visited, count: queue.count, capped: queue.capped }).toStrictEqual(
      { visited: ["/a", "/b"], count: 3, capped: true }
    );
  });
});

// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { snapNode } from "@/src/capture/model";
import { encodeMessage } from "@/src/fig/kiwi/encode";
import { parseSchema } from "@/src/fig/kiwi/schema";
import { nodeChanges } from "@/src/fig/node-changes";
import { FIG_SCHEMA_TEXT } from "@/src/fig/schema-text";

describe("nodeChanges of a vector layer", () => {
  it("emits a VECTOR change naming its blob and normalized size", () => {
    // GIVEN a captured vector with its network
    const root = snapNode({
      kind: "FRAME",
      name: "root",
      w: 20,
      h: 20,
      children: [
        snapNode({
          kind: "VECTOR",
          name: "v",
          w: 10,
          h: 8,
          network: {
            vertices: [
              { x: 0, y: 0 },
              { x: 10, y: 0 },
            ],
            segments: [{ a: 0, ta: [1, 1], b: 1, tb: [-1, -1] }],
            regions: [{ nonZero: true, loops: [[0]] }],
            size: { w: 10, h: 8 },
          },
        }),
      ],
    });

    // WHEN the node changes are built
    const { changes, blobs } = nodeChanges([root], "test");
    // THEN the vector's change names blob 0, and one blob holds its network
    const vector = changes.find((change) => change.type === "VECTOR");

    if (vector === undefined) {
      throw new Error("no VECTOR change among the node changes");
    }

    expect(vector.vectorData).toMatchObject({
      vectorNetworkBlob: 0,
      normalizedSize: { x: 10, y: 8 },
    });
    expect(blobs).toHaveLength(1);
  });

  it("encodes into the Message the schema knows, blobs and all", () => {
    // GIVEN a vector capture like the one above
    const root = snapNode({
      kind: "FRAME",
      name: "root",
      w: 10,
      h: 10,
      children: [
        snapNode({
          kind: "VECTOR",
          name: "v",
          w: 10,
          h: 10,
          network: {
            vertices: [{ x: 0, y: 0 }],
            segments: [],
            regions: [],
            size: { w: 10, h: 10 },
          },
        }),
      ],
    });

    const { changes, blobs } = nodeChanges([root], "test");

    // WHEN the message encodes by the schema
    const message = encodeMessage(parseSchema(FIG_SCHEMA_TEXT), "Message", {
      type: "NODE_CHANGES",
      sessionID: 0,
      nodeChanges: changes,
      blobs: blobs.map((bytes) => ({ bytes })),
    });

    // THEN it encodes without error, and its bytes are not empty
    expect(message.length).toBeGreaterThan(0);
  });
});

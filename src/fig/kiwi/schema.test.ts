import { describe, expect, it } from "@effect/vitest";

import { encodeSchema, parseSchema } from "@/src/fig/kiwi/schema";

const SCHEMA = `
enum Kind A=0 B=5
struct Point float x, float y
message Thing Kind kind=1, Point[] points=3
`;

const ascii = (text: string) => [...new TextEncoder().encode(text), 0];

describe(parseSchema, () => {
  it("reads enums, structs and messages with their values and ids", () => {
    // GIVEN schema text with one of each kind
    const text = SCHEMA;

    // WHEN parsing it
    const schema = parseSchema(text);

    // THEN each definition has its fields, typed and numbered
    expect(schema.definitions).toStrictEqual([
      {
        name: "Kind",
        kind: "enum",
        fields: [
          { name: "A", type: null, array: false, value: 0 },
          { name: "B", type: null, array: false, value: 5 },
        ],
      },
      {
        name: "Point",
        kind: "struct",
        fields: [
          { name: "x", type: { builtin: "float" }, array: false, value: 1 },
          { name: "y", type: { builtin: "float" }, array: false, value: 2 },
        ],
      },
      {
        name: "Thing",
        kind: "message",
        fields: [
          { name: "kind", type: { definition: 0 }, array: false, value: 1 },
          { name: "points", type: { definition: 1 }, array: true, value: 3 },
        ],
      },
    ]);
  });

  it("rejects a field of an unknown type", () => {
    // GIVEN a struct naming a type the schema doesn't define
    const text = "struct Point Unknown x";

    // WHEN parsing it
    const parse = () => parseSchema(text);

    // THEN it says which type
    expect(parse).toThrow("schema: unknown type Unknown");
  });

  it("rejects a message reusing a field id", () => {
    // GIVEN a message with two fields numbered 1
    const text = "message Thing int a=1, int b=1";

    // WHEN parsing it
    const parse = () => parseSchema(text);

    // THEN it names the duplicate
    expect(parse).toThrow("schema: duplicate field id 1 in Thing");
  });
});

describe(encodeSchema, () => {
  it("writes each definition's name, kind, fields, types, array flags and values", () => {
    // GIVEN a parsed schema
    const schema = parseSchema(SCHEMA);

    // WHEN encoding it
    const bytes = [...encodeSchema(schema)];

    // THEN built-in types are negated indices (float = ~4, zigzagged to 9) and others are indices
    expect(bytes).toStrictEqual([
      3,
      ...ascii("Kind"),
      0,
      2,
      ...ascii("A"),
      0,
      0,
      0,
      ...ascii("B"),
      0,
      0,
      5,
      ...ascii("Point"),
      1,
      2,
      ...ascii("x"),
      9,
      0,
      1,
      ...ascii("y"),
      9,
      0,
      2,
      ...ascii("Thing"),
      2,
      2,
      ...ascii("kind"),
      0,
      0,
      1,
      ...ascii("points"),
      2,
      1,
      3,
    ]);
  });
});

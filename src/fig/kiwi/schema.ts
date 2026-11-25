import { ByteWriter } from "@/src/fig/kiwi/writer";

/** kiwi's built-in types, in the order their (negated) indices name them in a binary schema. */
export const BUILTIN_TYPES = [
  "bool",
  "byte",
  "int",
  "uint",
  "float",
  "string",
  "int64",
  "uint64",
] as const;

/** The name of one of kiwi's built-in types. */
export type BuiltinType = (typeof BUILTIN_TYPES)[number];

/** A field's type: a built-in, or the index of another definition. */
export type FieldType =
  | { readonly builtin: BuiltinType }
  | { readonly definition: number };

/** A field of a struct or message, or a value of an enum. */
export interface Field {
  readonly name: string;
  /** `null` for an enum value. */
  readonly type: FieldType | null;
  readonly array: boolean;
  /** The enum value, or the field id. */
  readonly value: number;
}

/** One enum, struct or message of a schema. */
export interface Definition {
  readonly name: string;
  readonly kind: "enum" | "struct" | "message";
  readonly fields: readonly Field[];
}

/** A parsed schema: its definitions in order, and each definition's index by name. */
export interface Schema {
  readonly definitions: readonly Definition[];
  readonly indexOf: ReadonlyMap<string, number>;
}

const KIND_BYTE = { enum: 0, struct: 1, message: 2 } as const;

const enumFields = (name: string, tokens: readonly string[]) => {
  const seen = new Set<string>();

  return tokens.map((token, i) => {
    const eq = token.indexOf("=");
    const fieldName = eq === -1 ? token : token.slice(0, eq);

    if (seen.has(fieldName)) {
      throw new Error(`schema: duplicate value ${fieldName} in ${name}`);
    }

    seen.add(fieldName);

    return {
      name: fieldName,
      type: null,
      array: false,
      value: eq === -1 ? i : Number.parseInt(token.slice(eq + 1), 10),
    };
  });
};

const fieldType = (typeName: string, indexOf: ReadonlyMap<string, number>) => {
  const builtin = BUILTIN_TYPES.find((name) => name === typeName);

  if (builtin !== undefined) {
    return { builtin };
  }

  const definition = indexOf.get(typeName);

  if (definition === undefined) {
    throw new Error(`schema: unknown type ${typeName}`);
  }

  return { definition };
};

const recordFields = (
  name: string,
  kind: "struct" | "message",
  tokens: readonly string[],
  indexOf: ReadonlyMap<string, number>
) => {
  const fields: Field[] = [];
  const seenNames = new Set<string>();
  const seenIds = new Set<number>();
  let id = 1;

  for (const part of tokens.join(" ").split(",")) {
    const trimmed = part.trim();

    if (trimmed === "") {
      continue;
    }

    const space = trimmed.indexOf(" ");

    if (space === -1) {
      throw new Error(`schema: bad field \`${trimmed}\` in ${name}`);
    }

    const typeName = trimmed.slice(0, space);
    const declared = trimmed.slice(space + 1).trim();
    const eq = declared.indexOf("=");
    const fieldName = eq === -1 ? declared : declared.slice(0, eq);
    const value = eq === -1 ? id : Number.parseInt(declared.slice(eq + 1), 10);
    const array = typeName.endsWith("[]");

    if (seenNames.has(fieldName)) {
      throw new Error(`schema: duplicate field ${fieldName} in ${name}`);
    }

    seenNames.add(fieldName);

    if (kind === "message") {
      if (value === 0) {
        throw new Error(`schema: field id 0 in ${name}`);
      }

      if (seenIds.has(value)) {
        throw new Error(`schema: duplicate field id ${value} in ${name}`);
      }

      seenIds.add(value);
    }

    fields.push({
      name: fieldName,
      type: fieldType(array ? typeName.slice(0, -2) : typeName, indexOf),
      array,
      value,
    });
    id += 1;
  }

  return fields;
};

/**
 * Parse kiwi schema text: one definition per line, `enum Name A=0 B=1`,
 * `struct Name type field, …` or `message Name type field=id, …`.
 *
 * @param text - the schema text
 * @returns the definitions and their indices by name
 */
export const parseSchema = (text: string) => {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

  const indexOf = new Map<string, number>();

  for (const [i, line] of lines.entries()) {
    const [, name] = line.split(/\s+/u);

    if (name !== undefined && !indexOf.has(name)) {
      indexOf.set(name, i);
    }
  }

  const definitions = lines.map((line) => {
    const [kind = "", name = "", ...rest] = line.split(/\s+/u);

    if (kind === "enum") {
      return {
        name,
        kind,
        fields: enumFields(name, rest),
      } satisfies Definition;
    }

    if (kind === "struct" || kind === "message") {
      return {
        name,
        kind,
        fields: recordFields(name, kind, rest, indexOf),
      } satisfies Definition;
    }

    throw new Error(`schema: unknown kind ${kind}`);
  });

  return { definitions, indexOf } satisfies Schema;
};

/**
 * The binary schema: the definition count, then per definition its name, kind byte and field count,
 * and per field its name, type (a built-in as its negated index, else the definition index),
 * array flag and value.
 *
 * @param schema - the parsed schema
 * @returns the binary schema
 */
export const encodeSchema = (schema: Schema) => {
  const writer = new ByteWriter();
  writer.varUInt(schema.definitions.length);

  for (const definition of schema.definitions) {
    writer.string(definition.name);
    writer.byte(KIND_BYTE[definition.kind]);
    writer.varUInt(definition.fields.length);

    for (const field of definition.fields) {
      writer.string(field.name);

      if (field.type === null) {
        writer.varInt(0);
      } else if ("builtin" in field.type) {
        writer.varInt(~BUILTIN_TYPES.indexOf(field.type.builtin));
      } else {
        writer.varInt(field.type.definition);
      }

      writer.byte(field.array ? 1 : 0);
      writer.varUInt(field.value);
    }
  }

  return writer.finish();
};

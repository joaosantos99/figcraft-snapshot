import type {
  BuiltinType,
  Definition,
  Field,
  FieldType,
  Schema,
} from "@/src/fig/kiwi/schema";
import { ByteWriter } from "@/src/fig/kiwi/writer";

/** A value to encode: enum values by name (or number), structs and messages as records. */
export type KiwiValue =
  | boolean
  | number
  | string
  | Uint8Array
  | readonly KiwiValue[]
  | KiwiRecord;

/** A struct or message: field values by field name; an `undefined` field is left out of a message. */
export interface KiwiRecord {
  readonly [field: string]: KiwiValue | undefined;
}

const MAX_DEPTH = 64;

const fieldsByName = new WeakMap<Definition, ReadonlyMap<string, Field>>();

const namedFields = (definition: Definition) => {
  const known = fieldsByName.get(definition);

  if (known !== undefined) {
    return known;
  }

  const fields = new Map(
    definition.fields.map((field) => [field.name, field] as const)
  );

  fieldsByName.set(definition, fields);

  return fields;
};

const isList = (value: KiwiValue): value is readonly KiwiValue[] =>
  Array.isArray(value);

const isRecord = (value: KiwiValue): value is KiwiRecord =>
  typeof value === "object" &&
  !Array.isArray(value) &&
  !(value instanceof Uint8Array);

const isNumber = (value: KiwiValue): value is number =>
  typeof value === "number";

const isString = (value: KiwiValue): value is string =>
  typeof value === "string";

const enumValue = (definition: Definition, value: KiwiValue) => {
  if (isNumber(value)) {
    return value;
  }

  return isString(value)
    ? namedFields(definition).get(value)?.value
    : undefined;
};

const numberOf = (value: KiwiValue, what: string) => {
  if (!isNumber(value)) {
    throw new TypeError(`encode: ${what} needs a number`);
  }

  return value;
};

const writeBuiltin = (
  writer: ByteWriter,
  type: BuiltinType,
  value: KiwiValue
) => {
  switch (type) {
    case "bool": {
      writer.byte(value === true ? 1 : 0);

      return;
    }

    case "byte": {
      writer.byte(numberOf(value, type));

      return;
    }

    case "int":
    case "int64": {
      writer.varInt(numberOf(value, type));

      return;
    }

    case "uint":
    case "uint64": {
      writer.varUInt(numberOf(value, type));

      return;
    }

    case "float": {
      writer.varFloat(numberOf(value, type));

      return;
    }

    case "string": {
      if (!isString(value)) {
        throw new TypeError("encode: string needs a string");
      }

      writer.string(value);

      return;
    }

    default: {
      throw new Error(`encode: unknown built-in ${String(type)}`);
    }
  }
};

class Encoder {
  readonly #schema: Schema;
  readonly #writer = new ByteWriter();

  constructor(schema: Schema) {
    this.#schema = schema;
  }

  value(type: FieldType, value: KiwiValue, depth: number) {
    if (depth > MAX_DEPTH) {
      throw new Error("encode: nested too deeply");
    }

    if ("builtin" in type) {
      writeBuiltin(this.#writer, type.builtin, value);
    } else {
      this.definition(type.definition, value, depth);
    }
  }

  field(field: Field, value: KiwiValue, depth: number) {
    const { type } = field;

    if (type === null) {
      throw new Error(`encode: ${field.name} is an enum value, not a field`);
    }

    if (!field.array) {
      this.value(type, value, depth);

      return;
    }

    if (
      "builtin" in type &&
      type.builtin === "byte" &&
      value instanceof Uint8Array
    ) {
      this.#writer.varUInt(value.length);
      this.#writer.bytes(value);

      return;
    }

    if (!isList(value)) {
      throw new TypeError(`encode: ${field.name} needs a list`);
    }

    this.#writer.varUInt(value.length);

    for (const item of value) {
      this.value(type, item, depth);
    }
  }

  definition(index: number, value: KiwiValue, depth: number) {
    const definition = this.#schema.definitions[index];

    if (definition === undefined) {
      throw new Error(`encode: no definition ${index}`);
    }

    if (definition.kind === "enum") {
      const found = enumValue(definition, value);

      if (found === undefined) {
        throw new Error(
          `encode: ${JSON.stringify(value)} is not a value of ${definition.name}`
        );
      }

      this.#writer.varUInt(found);

      return;
    }

    if (!isRecord(value)) {
      throw new TypeError(`encode: ${definition.name} needs a record`);
    }

    if (definition.kind === "struct") {
      for (const field of definition.fields) {
        const fieldValue = value[field.name];

        if (fieldValue === undefined) {
          throw new Error(
            `encode: ${definition.name} needs field ${field.name}`
          );
        }

        this.field(field, fieldValue, depth + 1);
      }

      return;
    }

    const fields = namedFields(definition);

    for (const [name, fieldValue] of Object.entries(value)) {
      if (fieldValue === undefined) {
        continue;
      }

      const field = fields.get(name);

      if (field === undefined) {
        throw new Error(`encode: ${definition.name} has no field ${name}`);
      }

      this.#writer.varUInt(field.value);
      this.field(field, fieldValue, depth + 1);
    }

    this.#writer.varUInt(0);
  }

  finish() {
    return this.#writer.finish();
  }
}

/**
 * Encode `value` as the definition named `name` in `schema`. A struct writes every field in schema
 * order; a message writes the fields it has, each after its id, then a 0.
 *
 * @param schema - the parsed schema holding the definition
 * @param name - the definition to encode `value` as
 * @param value - the record to encode
 * @returns the encoded bytes
 */
export const encodeMessage = (
  schema: Schema,
  name: string,
  value: KiwiRecord
) => {
  const index = schema.indexOf.get(name);

  if (index === undefined) {
    throw new Error(`encode: the schema has no ${name}`);
  }

  const encoder = new Encoder(schema);
  encoder.definition(index, value, 0);

  return encoder.finish();
};

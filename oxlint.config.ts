import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import vitest from "ultracite/oxlint/vitest";

export default defineConfig({
  env: core.env,
  extends: [core, vitest],
  ignorePatterns: core.ignorePatterns,
  options: { typeAware: true },
  overrides: [
    {
      // Binary encoders: kiwi varints, float bit rotation, CRC-32. `| 0` wraps to int32, which
      // Math.trunc doesn't.
      files: ["src/fig/**"],
      rules: { "no-bitwise": "off", "unicorn/prefer-math-trunc": "off" },
    },
    {
      // CSS values like `12px` need parseFloat: `Number("12px")` is NaN.
      files: ["src/capture/**", "src/fig/**", "src/picker/**"],
      rules: { "unicorn/prefer-number-coercion": "off" },
    },
  ],
});

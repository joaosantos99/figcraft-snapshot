import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import { selectJsPlugins } from "ultracite/oxlint/js-plugins";
import landmines from "ultracite/oxlint/landmines";
import vitest from "ultracite/oxlint/vitest";

const docPlugins = selectJsPlugins(["tsdoc", "jsdoc-js"]);

export default defineConfig({
  env: core.env,
  extends: [core, vitest, docPlugins, antiSlop, landmines],
  ignorePatterns: core.ignorePatterns,
  jsPlugins: [...docPlugins.jsPlugins, ...landmines.jsPlugins],
  options: { typeAware: true },
  overrides: [
    {
      files: ["src/fig/**"],
      rules: { "no-bitwise": "off", "unicorn/prefer-math-trunc": "off" },
    },
    {
      files: ["src/capture/**", "src/fig/**", "src/picker/**"],
      rules: { "unicorn/prefer-number-coercion": "off" },
    },
    {
      files: ["**/*.test.ts"],
      rules: { "landmines-style/no-comments": "off" },
    },
  ],
});

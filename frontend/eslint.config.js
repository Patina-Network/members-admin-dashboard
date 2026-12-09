import js from "@eslint/js";
import { createTypeScriptImportResolver } from "eslint-import-resolver-typescript";
import { importX } from "eslint-plugin-import-x";
import jsxA11y from "eslint-plugin-jsx-a11y";
import perfectionist from "eslint-plugin-perfectionist";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

import dashboard from "./lint/dashboard-plugin.js";

const apiHookMessage = "Use a hook from @/lib/api/queries.";

export default tseslint.config(
  {
    plugins: {
      perfectionist,
    },
    rules: {
      "perfectionist/sort-imports": "error",
    },
  },
  { ignores: ["dist", "coverage", "src/lib/api/generated"] },
  {
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      reactHooks.configs.flat["recommended-latest"],
      jsxA11y.flatConfigs.recommended,
    ],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      "react-refresh": reactRefresh,
      "import-x": importX,
      dashboard,
      react,
    },
    settings: {
      "import-x/resolver-next": [createTypeScriptImportResolver()],
    },
    rules: {
      "react-hooks/exhaustive-deps": "error",
      "dashboard/alias-imports": "error",
      "dashboard/no-comments": "error",
      "dashboard/route-private-imports": "error",
      "dashboard/no-effects-outside-hooks": "error",
      "dashboard/max-one-use-state": "error",
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/lib/api/hey-api",
              message: apiHookMessage,
            },
            {
              name: "@tanstack/react-query",
              importNames: [
                "useQuery",
                "useQueries",
                "useMutation",
                "useInfiniteQuery",
                "useSuspenseQuery",
                "useQueryClient",
              ],
              message: apiHookMessage,
            },
          ],
          patterns: [
            {
              group: ["@/lib/api/generated", "@/lib/api/generated/**"],
              message: apiHookMessage,
            },
          ],
        },
      ],
      "react/jsx-newline": [
        "error",
        {
          prevent: true,
          allowMultilines: false,
        },
      ],
      "react/jsx-key": [2, { checkFragmentShorthand: true }],
      "react-refresh/only-export-components": [
        "error",
        { allowConstantExport: true },
      ],
      "@typescript-eslint/no-namespace": ["off"],
      "@typescript-eslint/no-non-null-assertion": ["error"],
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/strict-boolean-expressions": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-unnecessary-condition": "error",
      "import-x/no-cycle": "error",
      eqeqeq: "error",
      "no-console": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "ExportDefaultDeclaration",
          message: "Use a named export.",
        },
      ],
      "max-lines-per-function": ["error", { max: 80, skipBlankLines: true }],
      "max-statements": ["error", { max: 15 }],
    },
  },
  {
    files: ["src/lib/**"],
    rules: {
      "no-restricted-imports": "off",
    },
  },
  {
    files: ["**/*.test.{ts,tsx}", "src/lib/test/**"],
    rules: {
      "no-restricted-imports": "off",
      "max-lines-per-function": "off",
      "max-statements": "off",
    },
  },
  {
    files: ["*.config.ts", "**/*.module.d.css.ts"],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
);

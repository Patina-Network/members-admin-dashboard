import js from "@eslint/js";
import perfectionist from "eslint-plugin-perfectionist";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

import dashboard from "./lint/dashboard-plugin.js";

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
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
      dashboard,
      react: react,
    },
    settings: {
      "import/resolver": {
        alias: {
          map: [["@", "./src"]],
          extensions: [".ts", ".tsx", ".js", ".jsx"],
        },
      },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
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
              message: "Use a hook from @/lib/api/queries.",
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
              message: "Use a hook from @/lib/api/queries.",
            },
          ],
          patterns: [
            {
              group: ["@/lib/api/generated", "@/lib/api/generated/**"],
              message: "Use a hook from @/lib/api/queries.",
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
        "warn",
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
    },
  },
  {
    files: ["src/lib/**"],
    rules: {
      "no-restricted-imports": "off",
    },
  },
);

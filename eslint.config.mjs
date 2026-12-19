import path from "node:path";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores([
    "**/.next/**",
    "**/.turbo/**",
    "**/next-env.d.ts",
    "**/migrations/**",
  ]),
  {
    files: ["packages/**/*.{ts,tsx,mts}"],
    extends: [tseslint.configs.recommended],
  },
  {
    files: ["apps/web/**/*.{ts,tsx,mjs}"],
    extends: [nextVitals, nextTypescript],
    settings: {
      next: { rootDir: path.join(import.meta.dirname, "apps/web") },
    },
  },
  {
    // Modules talk to each other only through their public entry points:
    // "@/modules/<name>" (safe in the browser) and "@/modules/<name>/server".
    files: ["apps/web/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@/modules/[^/]+/(?!server$).+",
              message:
                "Import from the module's index or /server entry point, not its internals.",
            },
          ],
        },
      ],
    },
  },
  prettier,
]);

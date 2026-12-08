import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { ignoreRestSiblings: true }],
    },
  },
  {
    files: ["app/**", "components/**", "lib/**"],
    ignores: ["app/api/**", "lib/base-path.ts", "lib/__tests__/**"],
    rules: {
      "no-restricted-globals": ["error", {
        name: "fetch",
        message: "Use apiFetch from @/lib/base-path: a bare fetch misses the CC_TAP_BASE_PATH prefix.",
      }],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "proxy/**",
    "bin/**",
    ".claude/**",
  ]),
]);

export default eslintConfig;

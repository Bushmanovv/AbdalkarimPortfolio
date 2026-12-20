import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

/** @type {import("eslint").Linter.Config[]} */
const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "out/**",
      "next-env.d.ts",
      // Third-party decoders (three.js Basis / Draco builds) copied in by
      // scripts/workshop/sync-assets.sh. Minified upstream code, git-ignored,
      // never edited here — so it is not held to this project's rules.
      "public/workshop/vendor/**",
    ],
  },
  ...coreWebVitals,
  ...typescript,
];

export default eslintConfig;

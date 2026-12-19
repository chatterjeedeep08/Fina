import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import process from 'node:process';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist/**', 'coverage/**', '**/*.config.*'] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        // turbo runs each package's lint script from that package's folder
        tsconfigRootDir: process.cwd(),
      },
    },
  },
);

import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import process from 'node:process';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist/**', 'coverage/**', '**/*.config.*', '**/*.mjs'] },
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
  {
    // app.user_id must only be set transaction-locally, through withUser().
    // A session-level SET would leak one user's id to the next request that
    // gets the same pooled connection.
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      /* eslint-disable no-restricted-syntax -- the selectors below match their own text */
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/\\bSET\\s+(SESSION\\s+)?app\\.user_id/i]',
          message: 'Use withUser() from @fina/db instead of SET app.user_id.',
        },
        {
          selector: 'TemplateElement[value.raw=/\\bSET\\s+(SESSION\\s+)?app\\.user_id/i]',
          message: 'Use withUser() from @fina/db instead of SET app.user_id.',
        },
      ],
      /* eslint-enable no-restricted-syntax */
    },
  },
);

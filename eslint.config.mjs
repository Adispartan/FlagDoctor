import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/site-dist/**',
      '**/coverage/**',
      'package-lock.json',
      'docs/**',
      'prompts/**',
      'packages/core/test/fixtures/**',
      'packages/cli/test/fixtures/**',
    ],
  },
  ...tseslint.configs.recommended,
);

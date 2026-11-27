import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'package-lock.json',
      'docs/**',
      'prompts/**',
      'packages/core/test/fixtures/**',
    ],
  },
  ...tseslint.configs.recommended,
);

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fromRoot = (relativePath: string): string =>
  fileURLToPath(new URL(relativePath, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@flagdoctor\/shared-types$/,
        replacement: fromRoot('./packages/shared-types/src/index.ts'),
      },
      {
        find: /^@flagdoctor\/core\/server$/,
        replacement: fromRoot('./packages/core/src/server.ts'),
      },
      {
        find: /^@flagdoctor\/core$/,
        replacement: fromRoot('./packages/core/src/index.ts'),
      },
      {
        find: /^@flagdoctor\/cli$/,
        replacement: fromRoot('./packages/cli/src/index.tsx'),
      },
      {
        find: /^@flagdoctor\/api$/,
        replacement: fromRoot('./packages/api/src/index.ts'),
      },
      {
        find: /^@flagdoctor\/web$/,
        replacement: fromRoot('./packages/web/src/index.ts'),
      },
    ],
  },
  test: {
    environment: 'node',
    include: ['packages/**/*.test.ts', 'packages/**/*.test.tsx'],
  },
});

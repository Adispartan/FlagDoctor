import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalProvider } from '@flagdoctor/core';

let root: string;

async function write(relativePath: string, content: string | Buffer): Promise<void> {
  const target = path.join(root, relativePath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content);
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'flagdoctor-source-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('LocalProvider', () => {
  it('returns stable POSIX-relative paths and file metadata', async () => {
    await write('src/b.ts', 'export const b = 2;\n');
    await write('src/a.ts', 'export const a = 1;\n');

    const files = await new LocalProvider({ root }).listFiles();
    expect(files.map((file) => file.relativePath)).toEqual(['src/a.ts', 'src/b.ts']);
    expect(files[0]).toMatchObject({ extension: '.ts' });
    expect(files[0]?.sizeBytes).toBeGreaterThan(0);
    expect(files[0]?.modifiedAt).not.toBeNull();
    expect(files.every((file) => !file.relativePath.includes('\\'))).toBe(true);
  });

  it('respects .gitignore', async () => {
    await write('.gitignore', '# comment\nignored.txt\nbuild-output/\n');
    await write('ignored.txt', 'secret-ish but ignored');
    await write('build-output/generated.ts', 'export {};\n');
    await write('kept.ts', 'export {};\n');

    const files = await new LocalProvider({ root }).listFiles();
    expect(files.map((file) => file.relativePath)).toEqual(['kept.ts']);
  });

  it('respects nested .gitignore files, including anchored patterns and negation', async () => {
    await write('.gitignore', '*.log\n');
    await write('src/.gitignore', 'generated/\n!keep.log\n');
    await write('debug.log', 'log');
    await write('src/debug.log', 'log');
    await write('src/keep.log', 'log');
    await write('src/generated/file.ts', 'export {};\n');
    await write('src/main.ts', 'export {};\n');

    const files = await new LocalProvider({ root }).listFiles();
    expect(files.map((file) => file.relativePath)).toEqual(['src/keep.log', 'src/main.ts']);
  });

  it('applies nested .gitignore paths only within their own directory', async () => {
    await write('src/.gitignore', 'docs/private.md\n');
    await write('src/docs/private.md', 'private');
    await write('src/docs/public.md', 'public');
    await write('docs/private.md', 'unaffected');

    const files = await new LocalProvider({ root }).listFiles();
    expect(files.map((file) => file.relativePath)).toEqual([
      'docs/private.md',
      'src/docs/public.md',
    ]);
  });

  it('applies include and exclude patterns', async () => {
    await write('src/keep.ts', 'export {};\n');
    await write('src/skip.ts', 'export {};\n');
    await write('docs/note.md', '# note\n');

    const files = await new LocalProvider({
      root,
      include: ['src/**/*.ts'],
      exclude: ['**/skip.ts'],
    }).listFiles();
    expect(files.map((file) => file.relativePath)).toEqual(['src/keep.ts']);
  });

  it('skips binary, oversized and generated files', async () => {
    await write('ok.ts', 'export {};\n');
    await write('image.png', Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    await write('big.ts', 'x'.repeat(200));
    await write('with-null.ts', Buffer.from([0x61, 0x00, 0x62]));
    await write('node_modules/pkg/index.ts', 'export {};\n');
    await write('.git/config', '[core]\n');
    await write('dist/index.js', 'module.exports = {};\n');

    const files = await new LocalProvider({ root, maxFileBytes: 50 }).listFiles();
    expect(files.map((file) => file.relativePath)).toEqual(['ok.ts']);
  });

  it('rejects traversal and absolute paths when reading', async () => {
    const provider = new LocalProvider({ root });
    await expect(provider.readFile('../outside.txt')).rejects.toThrow(/escapes repository root/);
    await expect(provider.readFile(path.join(root, 'outside.txt'))).rejects.toThrow(
      /escapes repository root/,
    );
    await expect(provider.readFile('')).rejects.toThrow(/non-empty relative path/);
  });

  it('defaults the root to the current working directory', () => {
    expect(new LocalProvider().rootPath).toBe(path.resolve(process.cwd()));
  });
});

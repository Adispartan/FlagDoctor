import { open, readFile, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  sourceProviderOptionsSchema,
  type ResolvedSourceProviderOptions,
  type SourceFile,
  type SourceProviderOptions,
} from '@flagdoctor/shared-types';
import { createIgnoreMatcher, toPosixPath } from './gitignore.js';
import type { SourceProvider } from './SourceProvider.js';

const DEFAULT_EXCLUDED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.svelte-kit',
  'vendor',
  'target',
  '.venv',
  'venv',
  '__pycache__',
]);

const DEFAULT_EXCLUDE_PATTERNS = [
  '**/.git/**',
  '**/node_modules/**',
  '**/dist/**',
  '**/build/**',
  '**/out/**',
  '**/coverage/**',
  '**/.next/**',
  '**/vendor/**',
  '**/target/**',
  '**/.venv/**',
  '**/venv/**',
  '**/__pycache__/**',
  '**/*.min.js',
  '**/*.map',
  '**/*.tsbuildinfo',
  '.gitignore',
  '**/.gitignore',
  '.env',
  '**/.env',
  '**/.env.*',
];

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.bmp',
  '.webp',
  '.ico',
  '.svgz',
  '.pdf',
  '.zip',
  '.gz',
  '.tar',
  '.rar',
  '.7z',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.o',
  '.a',
  '.class',
  '.jar',
  '.pyc',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.otf',
  '.mp3',
  '.mp4',
  '.mov',
  '.avi',
  '.wasm',
  '.sqlite',
  '.db',
]);

async function readGitignore(rootPath: string): Promise<string[]> {
  let content: string;
  try {
    content = await readFile(path.join(rootPath, '.gitignore'), 'utf8');
  } catch {
    return [];
  }
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

async function looksBinary(filePath: string): Promise<boolean> {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(1024);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return buffer.subarray(0, bytesRead).includes(0);
  } finally {
    await handle.close();
  }
}

/**
 * Local filesystem source provider. The root is explicit or defaults to the
 * current working directory. Nothing in a scanned repository is executed.
 */
export class LocalProvider implements SourceProvider {
  readonly rootPath: string;
  private readonly options: ResolvedSourceProviderOptions;
  private readonly isExcluded: (relativePath: string) => boolean;
  private readonly isIncluded: (relativePath: string) => boolean;

  constructor(options: SourceProviderOptions = {}) {
    const parsed = sourceProviderOptionsSchema.parse(options);
    this.options = parsed;
    this.rootPath = path.resolve(parsed.root ?? process.cwd());
    this.isExcluded = createIgnoreMatcher([...DEFAULT_EXCLUDE_PATTERNS, ...parsed.exclude]);
    this.isIncluded = parsed.include.length > 0 ? createIgnoreMatcher(parsed.include) : () => true;
  }

  async listFiles(): Promise<SourceFile[]> {
    const gitignorePatterns = this.options.respectGitignore
      ? await readGitignore(this.rootPath)
      : [];
    const isGitIgnored = createIgnoreMatcher(gitignorePatterns);
    const files: SourceFile[] = [];
    await this.walk(this.rootPath, isGitIgnored, files);
    return files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  }

  async readFile(relativePath: string): Promise<string> {
    const resolved = await this.resolveInsideRoot(relativePath);
    return readFile(resolved, 'utf8');
  }

  private async walk(
    directory: string,
    isGitIgnored: (relativePath: string) => boolean,
    files: SourceFile[],
  ): Promise<void> {
    if (files.length >= this.options.maxFiles) return;
    const entries = await readdir(directory, { withFileTypes: true });

    for (const entry of entries) {
      if (files.length >= this.options.maxFiles) return;
      if (entry.isSymbolicLink()) continue;

      const absolutePath = path.join(directory, entry.name);
      const relativePath = toPosixPath(path.relative(this.rootPath, absolutePath));
      if (relativePath.startsWith('../') || relativePath.startsWith('/')) continue;

      if (entry.isDirectory()) {
        if (
          DEFAULT_EXCLUDED_DIRS.has(entry.name.toLowerCase()) ||
          this.isExcluded(relativePath) ||
          isGitIgnored(relativePath) ||
          isGitIgnored(`${relativePath}/`)
        ) {
          continue;
        }
        await this.walk(absolutePath, isGitIgnored, files);
        continue;
      }

      if (!entry.isFile()) continue;
      if (
        !this.isIncluded(relativePath) ||
        this.isExcluded(relativePath) ||
        isGitIgnored(relativePath)
      ) {
        continue;
      }

      const info = await stat(absolutePath);
      if (info.size > this.options.maxFileBytes) continue;
      const extension = path.extname(entry.name).toLowerCase();
      if (BINARY_EXTENSIONS.has(extension)) continue;
      if (await looksBinary(absolutePath)) continue;

      files.push({
        relativePath,
        sizeBytes: info.size,
        extension,
        modifiedAt: info.mtime.toISOString(),
      });
    }
  }

  private async resolveInsideRoot(relativePath: string): Promise<string> {
    if (typeof relativePath !== 'string' || relativePath.trim() === '') {
      throw new Error('Source path must be a non-empty relative path');
    }
    if (path.isAbsolute(relativePath) || relativePath.includes('\0')) {
      throw new Error(`Source path escapes repository root: ${relativePath}`);
    }

    const resolved = path.resolve(this.rootPath, relativePath);
    if (!this.isInsideRoot(resolved)) {
      throw new Error(`Source path escapes repository root: ${relativePath}`);
    }

    // Resolve symlinks too: a link inside the root must not point outside it.
    const real = await realpath(resolved).catch(() => resolved);
    if (!this.isInsideRoot(real)) {
      throw new Error(`Source path escapes repository root: ${relativePath}`);
    }
    return resolved;
  }

  private isInsideRoot(candidate: string): boolean {
    const withSeparator = this.rootPath.endsWith(path.sep)
      ? this.rootPath
      : `${this.rootPath}${path.sep}`;
    return candidate === this.rootPath || candidate.startsWith(withSeparator);
  }
}

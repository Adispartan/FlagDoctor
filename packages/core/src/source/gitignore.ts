import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ignore = require('ignore') as (options?: unknown) => {
  add(patterns: string[]): { ignores(pathname: string): boolean };
};

export function toPosixPath(value: string): string {
  return value.split('\\').join('/');
}

/** Build a matcher for gitignore-style patterns over POSIX relative paths. */
export function createIgnoreMatcher(
  patterns: readonly string[],
): (relativePath: string) => boolean {
  const matcher = ignore().add([...patterns]);
  return (relativePath: string): boolean => matcher.ignores(toPosixPath(relativePath));
}

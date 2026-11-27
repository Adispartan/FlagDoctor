import type { SourceFile } from '@flagdoctor/shared-types';

export type { SourceFile };

/**
 * Read-only abstraction over a source repository. Implementations list stable
 * file metadata and read file contents; they never execute repository code.
 */
export interface SourceProvider {
  readonly rootPath: string;
  listFiles(): Promise<SourceFile[]>;
  readFile(relativePath: string): Promise<string>;
}

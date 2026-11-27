import {
  wrapperDefinitionSchema,
  type FlagReference,
  type WrapperDefinitionInput,
} from '@flagdoctor/shared-types';
import type { SourceProvider } from '../source/SourceProvider.js';
import { extractJavaReferences, extractJsTsReferences } from './extractors/index.js';
import { parseSource } from './parser.js';
import { languageForFile, passesPrefilter } from './prefilter.js';
import type { ScanDiagnostic, ScanResult } from './types.js';

export interface ScannerOptions {
  readonly provider: SourceProvider;
  readonly repository?: string | null;
  readonly commit?: string | null;
  readonly wrappers?: readonly WrapperDefinitionInput[];
  readonly maxFiles?: number;
  readonly maxFileBytes?: number;
  readonly signal?: AbortSignal;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Hybrid scanner: text prefilter -> Tree-sitter AST -> SDK extractors.
 * Keyword matches are never emitted as references; only AST matches are.
 */
export async function scanSources(options: ScannerOptions): Promise<ScanResult> {
  const wrappers = (options.wrappers ?? []).map((wrapper) =>
    wrapperDefinitionSchema.parse(wrapper),
  );
  const maxFiles = options.maxFiles ?? 2000;
  const maxFileBytes = options.maxFileBytes ?? 2_000_000;
  const wrapperNames = wrappers.map((wrapper) => wrapper.name);
  const references: FlagReference[] = [];
  const diagnostics: ScanDiagnostic[] = [];
  let scannedFiles = 0;
  let skippedFiles = 0;

  const files = await options.provider.listFiles();
  for (const file of files) {
    if (options.signal?.aborted) break;
    if (scannedFiles >= maxFiles || file.sizeBytes > maxFileBytes) {
      skippedFiles += 1;
      continue;
    }
    const language = languageForFile(file.relativePath);
    if (!language) {
      skippedFiles += 1;
      continue;
    }

    let content: string;
    try {
      content = await options.provider.readFile(file.relativePath);
    } catch (error) {
      diagnostics.push({
        filePath: file.relativePath,
        line: 1,
        column: 1,
        kind: 'read_error',
        message: messageOf(error),
      });
      skippedFiles += 1;
      continue;
    }

    if (!passesPrefilter(content, wrapperNames)) {
      skippedFiles += 1;
      continue;
    }

    try {
      const tree = await parseSource(language, content);
      if (tree.rootNode.hasError) {
        diagnostics.push({
          filePath: file.relativePath,
          line: 1,
          column: 1,
          kind: 'parse_error',
          message: 'Tree-sitter reported syntax errors; extraction continued for parsed nodes',
        });
      }
      const context = {
        repository: options.repository ?? null,
        filePath: file.relativePath,
        commit: options.commit ?? null,
        wrappers,
      };
      const extracted =
        language === 'java'
          ? extractJavaReferences(tree.rootNode, context)
          : extractJsTsReferences(tree.rootNode, context);
      references.push(...extracted);
      scannedFiles += 1;
    } catch (error) {
      diagnostics.push({
        filePath: file.relativePath,
        line: 1,
        column: 1,
        kind: 'parse_error',
        message: messageOf(error),
      });
      skippedFiles += 1;
    }
  }

  references.sort(
    (a, b) => a.filePath.localeCompare(b.filePath) || a.line - b.line || a.column - b.column,
  );
  return { references, diagnostics, scannedFiles, skippedFiles };
}

import { Language, Parser, type Tree } from 'web-tree-sitter';
import { getWasmPath } from 'tree-sitter-wasm';
import type { ScanLanguage } from './types.js';

let initialisation: Promise<void> | null = null;
const languages = new Map<ScanLanguage, Language>();

async function loadLanguage(language: ScanLanguage): Promise<Language> {
  initialisation ??= Parser.init();
  await initialisation;
  const cached = languages.get(language);
  if (cached) return cached;
  const loaded = await Language.load(getWasmPath(language));
  languages.set(language, loaded);
  return loaded;
}

/** Parse source text with a cached WASM grammar. No repository code is executed. */
export async function parseSource(language: ScanLanguage, source: string): Promise<Tree> {
  const grammar = await loadLanguage(language);
  const parser = new Parser();
  parser.setLanguage(grammar);
  const tree = parser.parse(source);
  if (!tree) throw new Error('Tree-sitter returned no syntax tree');
  return tree;
}

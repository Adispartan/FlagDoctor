import type { FlagReference } from '@flagdoctor/shared-types';

export type ScanLanguage = 'javascript' | 'typescript' | 'java';

export interface ScanDiagnostic {
  filePath: string;
  line: number;
  column: number;
  kind: 'parse_error' | 'read_error' | 'unsupported_language';
  message: string;
}

export interface ScanResult {
  references: FlagReference[];
  diagnostics: ScanDiagnostic[];
  scannedFiles: number;
  skippedFiles: number;
}

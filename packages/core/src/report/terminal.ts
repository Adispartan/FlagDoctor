import type { ScanReport } from '@flagdoctor/shared-types';

/** Human-readable terminal output. Never prints snippets or credentials. */
export function formatTerminalReport(report: ScanReport): string {
  const lines: string[] = [];
  const project = report.project ? `${report.project.name} (#${report.project.id})` : 'n/a';
  lines.push(`FlagDoctor scan — environment: ${report.environment} | status: ${report.status}`);
  lines.push(
    `Project: ${project} | fetched: ${report.fetchedAt ?? 'n/a'} | repository: ${report.repository ?? 'n/a'} | commit: ${report.commit ?? 'n/a'}`,
  );
  lines.push(
    `Files: ${report.summary.scannedFiles} scanned, ${report.summary.skippedFiles} skipped | Findings: ${report.summary.errors} errors, ${report.summary.warnings} warnings, ${report.summary.info} info`,
  );

  if (report.status === 'partial') {
    lines.push('');
    lines.push(
      `Scan incomplete: ${report.diagnostics.length} source diagnostic(s); findings may be incomplete.`,
    );
  }

  if (report.error) {
    lines.push('');
    lines.push(`Scan failed (${report.error.kind}): ${report.error.message}`);
  }

  if (report.findings.length > 0) {
    lines.push('');
    for (const finding of report.findings) {
      const location = finding.filePath
        ? finding.line
          ? `${finding.filePath}:${finding.line}:${finding.column ?? 1}`
          : finding.filePath
        : 'no source location';
      lines.push(
        `[${finding.ruleId}] ${finding.id} ${finding.severity}/${finding.confidence} ${finding.flagName ?? '(dynamic)'} — ${location}`,
      );
      lines.push(`  ${finding.message}`);
      if (finding.suggestion) lines.push(`  Suggestion: ${finding.suggestion}`);
    }
  }

  if (report.diagnostics.length > 0) {
    lines.push('');
    lines.push(`Diagnostics (${report.diagnostics.length}):`);
    for (const diagnostic of report.diagnostics) {
      lines.push(
        `  ${diagnostic.filePath}:${diagnostic.line}:${diagnostic.column} ${diagnostic.kind}: ${diagnostic.message}`,
      );
    }
  }

  return lines.join('\n');
}

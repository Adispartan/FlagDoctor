import { Box, Text } from 'ink';
import type { Finding, ScanReport } from '@flagdoctor/core';
import { Badge, Banner, KeyValue, Panel, Stat } from './components.js';
import { SCAN_STATUS_COLOR, SEVERITY_COLOR, SEVERITY_ICON } from './theme.js';

function groupByFile(findings: readonly Finding[]): Array<[string, Finding[]]> {
  const groups = new Map<string, Finding[]>();
  for (const finding of findings) {
    const key = finding.filePath ?? '(no source location)';
    const existing = groups.get(key);
    if (existing) existing.push(finding);
    else groups.set(key, [finding]);
  }
  return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
}

function FindingRow({ finding }: { readonly finding: Finding }) {
  const color = SEVERITY_COLOR[finding.severity];
  const location = finding.line ? `:${finding.line}${finding.column ? `:${finding.column}` : ''}` : '';
  return (
    <Box flexDirection="column" marginLeft={2} marginBottom={1}>
      <Text>
        <Badge color={color}>
          {SEVERITY_ICON[finding.severity]} {finding.ruleId}
        </Badge>{' '}
        <Text bold>{finding.flagName ?? '(dynamic reference)'}</Text>
        <Text dimColor>
          {location} · {finding.severity}/{finding.confidence}
          {finding.origin === 'llm' ? ' · AI-assisted' : ''}
        </Text>
      </Text>
      <Box marginLeft={2} flexDirection="column">
        <Text>{finding.message}</Text>
        {finding.suggestion ? (
          <Text color="green">
            → {finding.suggestion}
          </Text>
        ) : null}
        <Text dimColor>id {finding.id}</Text>
      </Box>
    </Box>
  );
}

/** Report screen for `flagdoctor scan` / `analyze`. Never prints source snippets or secrets. */
export function ScanReportView({
  report,
  aiSummary,
}: {
  readonly report: ScanReport;
  readonly aiSummary?: { readonly model: string; readonly text: string } | null;
}) {
  const statusColor = SCAN_STATUS_COLOR[report.status];
  const { summary } = report;
  return (
    <Box flexDirection="column">
      <Banner title="scan" subtitle={report.environment} />

      <Panel color={statusColor}>
        <KeyValue label="Status">
          <Badge color={statusColor}>{report.status.toUpperCase()}</Badge>
        </KeyValue>
        <KeyValue label="Project">
          {report.project ? `${report.project.name} (#${report.project.id})` : 'n/a'}
        </KeyValue>
        <KeyValue label="Repository">{report.repository ?? 'n/a'}</KeyValue>
        <KeyValue label="Commit">{report.commit ?? 'n/a'}</KeyValue>
        <KeyValue label="Files">
          {summary.scannedFiles} scanned · {summary.skippedFiles} skipped
        </KeyValue>
        <KeyValue label="Flags found">{report.dependencies.length}</KeyValue>
        <Box marginTop={1}>
          <Stat label="errors" value={summary.errors} color={summary.errors > 0 ? 'red' : 'green'} />
          <Stat label="warnings" value={summary.warnings} color={summary.warnings > 0 ? 'yellow' : 'green'} />
          <Stat label="info" value={summary.info} color="cyan" />
        </Box>
      </Panel>

      {report.status === 'partial' ? (
        <Text color="yellow">
          ▲ Scan incomplete: {report.diagnostics.length} source diagnostic(s); findings may be incomplete.
          {'\n'}
        </Text>
      ) : null}
      {report.error ? (
        <Text color="red">
          ✖ Scan failed ({report.error.kind}): {report.error.message}
          {'\n'}
        </Text>
      ) : null}

      {aiSummary ? (
        <Panel title={`AI review · ${aiSummary.model}`} color="magenta">
          <Text>{aiSummary.text || 'The model returned no summary.'}</Text>
        </Panel>
      ) : null}

      {report.findings.length === 0 && report.status === 'completed' ? (
        <Text color="green">✔ No findings — code and Flagsmith configuration agree.</Text>
      ) : null}

      {groupByFile(report.findings).map(([file, findings]) => (
        <Box key={file} flexDirection="column" marginBottom={1}>
          <Text bold underline>
            {file}
          </Text>
          {findings.map((finding) => (
            <FindingRow key={finding.id} finding={finding} />
          ))}
        </Box>
      ))}

      {report.diagnostics.length > 0 ? (
        <Box flexDirection="column">
          <Text bold>Diagnostics ({report.diagnostics.length})</Text>
          {report.diagnostics.map((diagnostic, index) => (
            <Text key={index} dimColor>
              {diagnostic.filePath}:{diagnostic.line}:{diagnostic.column} {diagnostic.kind}: {diagnostic.message}
            </Text>
          ))}
        </Box>
      ) : null}
    </Box>
  );
}

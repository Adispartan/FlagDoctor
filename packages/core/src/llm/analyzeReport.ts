import type { Finding, ScanReport } from '@flagdoctor/shared-types';
import { buildAnalysisContext, fitAnalysisContext } from './buildAnalysisContext.js';
import type { GroqClient } from './groqClient.js';

export interface AnalyzeReportResult {
  /** The input report with the AI findings merged in and `analysis` filled. */
  readonly report: ScanReport;
  readonly aiFindings: Finding[];
  readonly model: string;
  readonly summary: string;
}

function tally(findings: readonly Finding[]): Pick<ScanReport['summary'], 'errors' | 'warnings' | 'info' | 'total'> {
  const count = (severity: Finding['severity']): number =>
    findings.filter((finding) => finding.severity === severity).length;
  return { errors: count('error'), warnings: count('warning'), info: count('info'), total: findings.length };
}

/**
 * Sends a scan report (findings plus the flag dependency map) to the LLM and returns a new
 * report with its findings merged in. Findings from an earlier AI pass are replaced, never
 * duplicated, and the deterministic findings are left exactly as they were.
 */
export async function analyzeReport(
  report: ScanReport,
  client: Pick<GroqClient, 'analyze'>,
  now: () => Date = () => new Date(),
): Promise<AnalyzeReportResult> {
  const analysis = await client.analyze(fitAnalysisContext(buildAnalysisContext(report)));

  const deterministic = report.findings.filter((finding) => finding.origin !== 'llm');
  const seen = new Set(deterministic.map((finding) => finding.id));
  const aiFindings = analysis.findings.filter((finding) => {
    if (seen.has(finding.id)) return false;
    seen.add(finding.id);
    return true;
  });
  const findings = [...deterministic, ...aiFindings];

  return {
    report: {
      ...report,
      findings,
      summary: { ...report.summary, ...tally(findings) },
      analysis: {
        provider: 'groq',
        model: analysis.model,
        summary: analysis.summary,
        analyzedAt: now().toISOString(),
      },
    },
    aiFindings,
    model: analysis.model,
    summary: analysis.summary,
  };
}

import type { Finding, ImpactNode, ScanReport } from '@flagdoctor/shared-types';

export interface AnalysisContextImpactNode {
  readonly className: string | null;
  readonly functionName: string;
  readonly layer: ImpactNode['layer'];
}

export interface AnalysisContextSite {
  readonly filePath: string;
  readonly className: string | null;
  readonly functionName: string | null;
  readonly line: number;
  readonly method: string;
  readonly expectedType: string;
  readonly resolution: string;
}

export interface AnalysisContextFlag {
  readonly flagName: string | null;
  readonly status: ScanReport['dependencies'][number]['status'];
  readonly files: readonly string[];
  readonly classes: readonly string[];
  readonly functions: readonly string[];
  readonly siteCount: number;
  /** Where the flag is read (first few call sites): file, function, line and expected type. */
  readonly sites: readonly AnalysisContextSite[];
  /** Sample of who calls into this flag's check, nearest first (one example site). */
  readonly exampleCallers: readonly AnalysisContextImpactNode[];
  /** Sample of what the flagged function goes on to call, nearest first. */
  readonly exampleCallees: readonly AnalysisContextImpactNode[];
  /** What the flag's direct caller also calls: the services/models in the gated flow. */
  readonly exampleFlow: readonly AnalysisContextImpactNode[];
  /** Classes the flag name points to (naming heuristic, not call evidence). */
  readonly relatedByName: readonly { className: string | null; layer: ImpactNode['layer']; filePath: string }[];
}

export interface AnalysisContextFinding {
  readonly ruleId: Finding['ruleId'];
  readonly severity: Finding['severity'];
  readonly flagName: string | null;
  readonly filePath: string | null;
  readonly line: number | null;
  readonly message: string;
}

/** Compact, LLM-ready description of a scan: no snippets, tokens or raw source. */
export interface AnalysisContext {
  readonly project: string | null;
  readonly environment: string;
  readonly repository: string | null;
  readonly scanStatus: ScanReport['status'];
  /** Files scanned/skipped and source problems, so the model knows how complete the data is. */
  readonly coverage: { readonly scannedFiles: number; readonly skippedFiles: number; readonly diagnostics: number };
  readonly flags: readonly AnalysisContextFlag[];
  readonly findings: readonly AnalysisContextFinding[];
  /** Set when the context was shrunk to fit the model's token budget. */
  readonly omitted?: { readonly flags: number; readonly detail: string };
}

const MAX_EXAMPLE_IMPACT_NODES = 8;
const MAX_CONTEXT_SITES = 6;

function toContextImpactNode(node: ImpactNode): AnalysisContextImpactNode {
  return { className: node.className, functionName: node.functionName, layer: node.layer };
}

/** Compiles a ScanReport into the payload sent to the LLM. Deterministic and side-effect free. */
export function buildAnalysisContext(report: ScanReport): AnalysisContext {
  return {
    project: report.project?.name ?? null,
    environment: report.environment,
    repository: report.repository,
    scanStatus: report.status,
    coverage: {
      scannedFiles: report.summary.scannedFiles,
      skippedFiles: report.summary.skippedFiles,
      diagnostics: report.diagnostics.length,
    },
    flags: report.dependencies.map((dependency) => {
      const sampleSite = dependency.sites.find(
        (site) => site.callers.length > 0 || site.callees.length > 0,
      );
      return {
        flagName: dependency.flagName,
        status: dependency.status,
        files: dependency.files,
        classes: dependency.classes,
        functions: dependency.functions,
        siteCount: dependency.sites.length,
        sites: dependency.sites.slice(0, MAX_CONTEXT_SITES).map((site) => ({
          filePath: site.filePath,
          className: site.enclosingClass,
          functionName: site.enclosingFunction,
          line: site.line,
          method: site.method,
          expectedType: site.expectedType,
          resolution: site.resolution,
        })),
        exampleCallers: (sampleSite?.callers ?? [])
          .slice(0, MAX_EXAMPLE_IMPACT_NODES)
          .map(toContextImpactNode),
        exampleCallees: (sampleSite?.callees ?? [])
          .slice(0, MAX_EXAMPLE_IMPACT_NODES)
          .map(toContextImpactNode),
        exampleFlow: (sampleSite?.flow ?? [])
          .slice(0, MAX_EXAMPLE_IMPACT_NODES)
          .map(toContextImpactNode),
        relatedByName: dependency.relatedCode.map((related) => ({
          className: related.className,
          layer: related.layer,
          filePath: related.filePath,
        })),
      };
    }),
    findings: report.findings
      .filter((finding) => finding.origin !== 'llm')
      .map((finding) => ({
        ruleId: finding.ruleId,
        severity: finding.severity,
        flagName: finding.flagName,
        filePath: finding.filePath,
        line: finding.line,
        message: finding.message,
      })),
  };
}

/**
 * Groq's hosted Qwen allows about 8,000 tokens per minute. Roughly 3.5 characters per token,
 * this keeps the request near 4,000 tokens, leaving room for the model's answer.
 */
export const DEFAULT_CONTEXT_MAX_CHARS = 14_000;

const size = (context: AnalysisContext): number => JSON.stringify(context).length;

/** Lower number = more worth keeping when flags have to be dropped. */
function priority(flag: AnalysisContextFlag): number {
  return flag.status === 'matched' ? 1 : 0;
}

/**
 * Shrinks a context until it fits `maxChars`, dropping the least useful detail first:
 * name-based hints, callee samples, extra call sites, flow samples, caller samples and,
 * last, whole flags (healthy ones before problem ones). Findings are never dropped.
 */
export function fitAnalysisContext(
  context: AnalysisContext,
  maxChars = DEFAULT_CONTEXT_MAX_CHARS,
): AnalysisContext {
  if (size(context) <= maxChars) return context;

  const steps: Array<[string, (flag: AnalysisContextFlag) => AnalysisContextFlag]> = [
    ['related-by-name hints', (flag) => ({ ...flag, relatedByName: [] })],
    ['callee samples', (flag) => ({ ...flag, exampleCallees: [] })],
    ['extra call sites', (flag) => ({ ...flag, sites: flag.sites.slice(0, 2) })],
    ['flow samples', (flag) => ({ ...flag, exampleFlow: flag.exampleFlow.slice(0, 3) })],
    ['caller samples', (flag) => ({ ...flag, exampleCallers: flag.exampleCallers.slice(0, 3) })],
  ];

  let current = context;
  const applied: string[] = [];
  for (const [label, shrink] of steps) {
    current = { ...current, flags: current.flags.map(shrink) };
    applied.push(label);
    if (size({ ...current, omitted: { flags: 0, detail: applied.join(', ') } }) <= maxChars) {
      return { ...current, omitted: { flags: 0, detail: `dropped ${applied.join(', ')}` } };
    }
  }

  // Still too big: keep problem flags first, then as many healthy ones as fit.
  const ranked = [...current.flags].sort((a, b) => priority(a) - priority(b));
  const kept: AnalysisContextFlag[] = [];
  for (const flag of ranked) {
    const candidate: AnalysisContext = {
      ...current,
      flags: [...kept, flag],
      omitted: { flags: ranked.length, detail: '' },
    };
    if (size(candidate) > maxChars) break;
    kept.push(flag);
  }
  const omittedFlags = ranked.length - kept.length;
  return {
    ...current,
    flags: kept,
    omitted: {
      flags: omittedFlags,
      detail: `dropped ${applied.join(', ')}; ${omittedFlags} healthy-first flag(s) omitted to fit the token limit`,
    },
  };
}

import type { Finding, ImpactNode, ScanReport } from '@flagdoctor/shared-types';

export interface AnalysisContextImpactNode {
  readonly className: string | null;
  readonly functionName: string;
  readonly layer: ImpactNode['layer'];
}

export interface AnalysisContextFlag {
  readonly flagName: string | null;
  readonly status: ScanReport['dependencies'][number]['status'];
  readonly files: readonly string[];
  readonly classes: readonly string[];
  readonly functions: readonly string[];
  readonly siteCount: number;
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
  readonly flags: readonly AnalysisContextFlag[];
  readonly findings: readonly AnalysisContextFinding[];
}

const MAX_EXAMPLE_IMPACT_NODES = 8;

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

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Finding } from '@flagdoctor/shared-types';
import { useAiStatus } from '../../hooks/useAiStatus.js';
import { analyzeScanOnServer } from '../../services/scanApi.js';
import type { StoredScan } from '../../services/scanService.js';
import { SeverityBadge } from './ui.js';

function AiFinding({ finding }: { readonly finding: Finding }) {
  return (
    <li className="ai-finding">
      <SeverityBadge severity={finding.severity} /> <strong>{finding.flagName ?? 'General'}</strong>
      {finding.filePath && <span className="panel-meta"> · {finding.filePath}</span>}
      <p>{finding.message}</p>
      {finding.suggestion && <p className="ai-suggestion">→ {finding.suggestion}</p>}
    </li>
  );
}

/**
 * Sends a scan and its flag dependency map to the AI model on the server and shows the review.
 * The result is stored as a new scan, so history keeps the original untouched.
 */
export function AiAnalysisPanel({ scan }: { readonly scan: StoredScan }) {
  const navigate = useNavigate();
  const ai = useAiStatus();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { analysis } = scan.report;
  const aiFindings = scan.report.findings.filter((finding) => finding.origin === 'llm');
  const canRun = ai.configured === true && scan.report.status !== 'failed';

  const run = async (): Promise<void> => {
    setRunning(true);
    setError(null);
    try {
      const analyzedId = await analyzeScanOnServer(scan.id);
      navigate(`/scans/${analyzedId}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The analysis could not be run.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="app-panel">
      <div className="panel-head">
        <h2>AI analysis</h2>
        <span className="panel-meta">
          {analysis
            ? `${analysis.model} · ${new Date(analysis.analyzedAt).toLocaleString()}`
            : ai.model}
        </span>
      </div>

      {analysis ? (
        <>
          <p className="panel-copy">{analysis.summary || 'The model returned no summary.'}</p>
          {aiFindings.length === 0 ? (
            <p className="form-hint">The model found nothing beyond the deterministic findings.</p>
          ) : (
            <ul className="ai-findings">
              {aiFindings.map((finding) => (
                <AiFinding key={finding.id} finding={finding} />
              ))}
            </ul>
          )}
          <p className="form-hint">
            AI findings are low-confidence hints from a language model, never CI-blocking. Verify
            them against the code before acting.
          </p>
        </>
      ) : (
        <p className="panel-copy">
          Send this scan&apos;s findings and flag dependency map (no source code or tokens) to{' '}
          {ai.model || 'the AI model'} for a review of misconfigurations and debugging hints. The
          result is saved as a new scan.
        </p>
      )}

      <div className="page-actions">
        <button
          type="button"
          className="button button-primary"
          disabled={!canRun || running}
          onClick={() => void run()}
        >
          {running
            ? 'Analyzing… (can take a minute)'
            : analysis
              ? 'Re-run AI analysis'
              : 'Analyze with AI'}
        </button>
        <span className="form-hint">
          Or from your terminal: <code>flagdoctor analyze --env {scan.report.environment}</code>
        </span>
      </div>
      {ai.configured === false && (
        <p className="form-hint">
          AI analysis is not enabled on this server. Add <code>GROQ_API_KEY</code> to the API&apos;s
          environment and restart it. The key is read by the server only.
        </p>
      )}
      {scan.report.status === 'failed' && (
        <p className="form-hint">
          This scan failed, so there is nothing to analyze. Run a new scan.
        </p>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {analysis && (
        <p className="form-hint">
          Findings are also listed on the <Link to={`/scans/${scan.id}`}>scan results</Link> page.
        </p>
      )}
    </section>
  );
}

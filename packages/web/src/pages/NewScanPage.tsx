import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CliWorkflowPanel,
  ImportPanel,
  ScanHeader,
  ServerScanPanel,
} from '../components/newscan/index.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { LINKS } from '../data.js';
import { ApiError, api, type SummaryDto } from '../services/apiClient.js';
import { resolveActiveProject, type ActiveProject } from '../services/activeProject.js';
import { loadRepositoryViews } from '../services/repositoryApi.js';
import { runServerScan } from '../services/scanApi.js';
import type { RepositoryView } from '../services/repositoryService.js';
import '../components/newscan/newscan.css';

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function NewScanPage() {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryDto | null>(null);
  const [project, setProject] = useState<ActiveProject | null>(null);
  const [views, setViews] = useState<RepositoryView[]>([]);

  const [serverEnv, setServerEnv] = useState('');
  const [serverCodebase, setServerCodebase] = useState('');
  const [repoQuery, setRepoQuery] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const loadData = useCallback(async (): Promise<void> => {
    setLoading(true);
    setLoadError(null);
    try {
      const active = await resolveActiveProject();
      setProject(active);
      if (!active) {
        setSummary(null);
        setViews([]);
        return;
      }
      const [loadedSummary, loadedViews] = await Promise.all([
        api.summary(active.workspaceId, active.projectId),
        loadRepositoryViews(),
      ]);
      setSummary(loadedSummary);
      setViews(loadedViews);

      const alias = loadedSummary.flagsmith?.environments[0]?.alias ?? '';
      setServerEnv((current) => current || alias);
      setServerCodebase((current) => current || loadedSummary.codebases[0]?.id || '');
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) navigate('/login');
      else setLoadError(messageOf(caught, 'Could not load scan configuration.'));
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedCodebase =
    summary?.codebases.find((item) => item.id === serverCodebase) ?? summary?.codebases[0] ?? null;
  const defaultAlias = summary?.flagsmith?.environments[0]?.alias ?? null;

  const onStartScan = async (): Promise<void> => {
    if (running || !serverEnv || !selectedCodebase || !summary?.flagsmith) return;
    setRunning(true);
    setRunError(null);
    try {
      const scanId = await runServerScan(serverEnv, selectedCodebase.id);
      navigate(`/scans/${scanId}`);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        navigate('/login');
        return;
      }
      setRunError(messageOf(caught, 'The scan could not be started.'));
      setRunning(false);
    }
  };

  const className = `ns-page${reducedMotion ? ' ns-no-motion' : ''}`;

  return (
    <div className={className}>
      <ScanHeader projectName={project?.projectName ?? null} environment={defaultAlias} />

      {loadError && (
        <section className="ns-section ns-load-error">
          <h2>Couldn't load scan options</h2>
          <p>The API did not respond as expected. Check your connection and try again.</p>
          <button type="button" className="button button-primary" onClick={() => void loadData()}>
            Retry
          </button>
        </section>
      )}

      {/* The hosted API runs on Workers and cannot clone or read repositories; the CLI scans. */}
      {summary?.serverScans !== false && (
        <div className="ns-layout">
          <ServerScanPanel
            summary={summary}
            projectName={project?.projectName ?? null}
            views={views}
            loading={loading}
            environment={serverEnv}
            codebaseId={selectedCodebase?.id ?? ''}
            query={repoQuery}
            running={running}
            error={runError}
            onEnvironment={setServerEnv}
            onCodebase={setServerCodebase}
            onQuery={setRepoQuery}
            onStart={() => void onStartScan()}
          />
        </div>
      )}
      {summary?.serverScans === false && (
        <section className="ns-section" aria-label="Server-side scans unavailable">
          <div className="ns-section-head">
            <div>
              <p className="ns-kicker">HOSTED MODE</p>
              <h2>Scans run from the CLI</h2>
            </div>
          </div>
          <p>
            This deployment runs on Cloudflare Workers, which cannot clone or read repositories, so
            scans are run on your machine or in CI and uploaded here. Use the commands below, or
            import a JSON report. Reports appear in Scan History and FlagRadar after{' '}
            <code>flagdoctor login</code>.
          </p>
        </section>
      )}

      <div className="ns-alternatives">
        <CliWorkflowPanel
          environment={serverEnv || defaultAlias || ''}
          smokeTestUrl={LINKS.smokeTest}
        />
        <ImportPanel onSuccess={() => undefined} />
      </div>
    </div>
  );
}

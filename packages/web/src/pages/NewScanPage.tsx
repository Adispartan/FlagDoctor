import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CliWorkflowPanel,
  ConfigurationPanel,
  ImportPanel,
  ScanHeader,
  ServerScanPanel,
} from '../components/newscan/index.js';
import {
  EMPTY_SCAN_FORM,
  validateScanForm,
  type ScanFormState,
} from '../components/newscan/helpers.js';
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
  const touchedRef = useRef<Partial<Record<keyof ScanFormState, boolean>>>({});

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryDto | null>(null);
  const [project, setProject] = useState<ActiveProject | null>(null);
  const [views, setViews] = useState<RepositoryView[]>([]);

  const [form, setForm] = useState<ScanFormState>(EMPTY_SCAN_FORM);
  const [touched, setTouched] = useState<Partial<Record<keyof ScanFormState, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<keyof ScanFormState, string>>>({});
  const [validated, setValidated] = useState(false);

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
      setForm((current) => ({
        ...current,
        project: touchedRef.current.project
          ? current.project
          : loadedSummary.flagsmith?.projectRef || current.project,
        baseUrl: touchedRef.current.baseUrl
          ? current.baseUrl
          : loadedSummary.flagsmith?.baseUrl || current.baseUrl,
        environment: touchedRef.current.environment
          ? current.environment
          : alias || current.environment,
      }));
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

  const updateForm = (key: keyof ScanFormState, value: string): void => {
    touchedRef.current = { ...touchedRef.current, [key]: true };
    setTouched({ ...touchedRef.current });
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setValidated(false);
  };

  const onValidate = (): void => {
    const next = validateScanForm(form);
    setErrors(next);
    setValidated(Object.keys(next).length === 0);
  };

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

        <ConfigurationPanel
          form={form}
          errors={errors}
          touched={touched}
          summary={summary}
          validated={validated}
          onChange={updateForm}
          onValidate={onValidate}
        />
      </div>

      <div className="ns-alternatives">
        <CliWorkflowPanel environment={form.environment} smokeTestUrl={LINKS.smokeTest} />
        <ImportPanel onSuccess={() => undefined} />
      </div>
    </div>
  );
}

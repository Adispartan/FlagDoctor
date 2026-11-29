import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AppearancePanel,
  CliWorkflowPanel,
  ConfigDiagnosticsPanel,
  ConfigurationPanel,
  FlagsmithPanel,
  IntegrationsPanel,
  OverviewPanel,
  SettingsHeader,
  SettingsNav,
  type SettingsSectionLink,
} from '../components/settings/index.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { HamsterLoader } from '../components/ui/HamsterLoader.js';
import { ApiError, api, type SummaryDto } from '../services/apiClient.js';
import { resolveActiveProject, type ActiveProject } from '../services/activeProject.js';
import { useTheme } from '../theme/ThemeProvider.js';
import '../components/settings/settings.css';

const SECTIONS: readonly SettingsSectionLink[] = [
  { id: 'overview', label: 'Overview', hint: 'Current configuration' },
  { id: 'connections', label: 'Project & connections', hint: 'Workspace integrations' },
  { id: 'flagsmith', label: 'Flagsmith', hint: 'Connection & credentials' },
  { id: 'configuration', label: 'Configuration', hint: 'YAML and aliases' },
  { id: 'appearance', label: 'Appearance', hint: 'Theme and motion' },
  { id: 'cli', label: 'CLI & tools', hint: 'Local workflow' },
  { id: 'diagnostics', label: 'Diagnostics', hint: 'Readiness check' },
];

export function SettingsPage() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const reducedMotion = useReducedMotion();
  const [project, setProject] = useState<ActiveProject | null>(null);
  const [workspaceName, setWorkspaceName] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState('overview');

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setLoadError(null);
    try {
      const active = await resolveActiveProject();
      setProject(active);
      if (active) {
        const [me, loadedSummary] = await Promise.all([
          api.me(),
          api.summary(active.workspaceId, active.projectId),
        ]);
        setWorkspaceName(
          me.workspaces.find((workspace) => workspace.id === active.workspaceId)?.name ?? null,
        );
        setSummary(loadedSummary);
      } else {
        setWorkspaceName(null);
        setSummary(null);
      }
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        navigate('/login');
        return;
      }
      setLoadError(caught instanceof Error ? caught.message : 'Could not load settings.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (loading || loadError || !project) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActiveSection(visible.target.id);
      },
      { rootMargin: '-80px 0px -60% 0px', threshold: [0.1, 0.4] },
    );
    for (const section of SECTIONS) {
      const element = document.getElementById(section.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [loading, loadError, project]);

  const selectSection = (id: string): void => {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const className = `st-page${reducedMotion ? ' st-no-motion' : ''}`;
  const header = (
    <SettingsHeader
      project={project}
      workspaceName={workspaceName}
      summary={summary}
      theme={theme}
    />
  );

  if (loadError) {
    return (
      <div className={className}>
        {header}
        <section className="st-notice" role="alert">
          Settings could not be loaded: {loadError}
          <button type="button" onClick={() => void load()}>
            Retry
          </button>
        </section>
      </div>
    );
  }

  if (loading) {
    return (
      <div className={className}>
        {header}
        <div className="st-layout" role="status" aria-label="Loading settings">
          <div style={{ gridColumn: '1 / -1' }}>
            <HamsterLoader size={7} className="fd-hamster-loader--centered" />
          </div>
          <div className="st-nav">
            {SECTIONS.map((section) => (
              <div className="st-skeleton-line" key={section.id} />
            ))}
          </div>
          <div>
            {[0, 1, 2, 3].map((item) => (
              <div className="st-skeleton-line" key={item} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className={className}>
        {header}
        <section className="st-section st-empty">
          <h2>Set up a project first</h2>
          <p>
            Project-level settings require an active project. Create one to connect Flagsmith, map
            environments and register codebases.
          </p>
          <Link className="button button-primary" to="/onboarding/project">
            Project onboarding →
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className={className}>
      {header}
      <div className="st-layout">
        <SettingsNav sections={SECTIONS} active={activeSection} onSelect={selectSection} />
        <div className="st-content">
          <OverviewPanel
            project={project}
            workspaceName={workspaceName}
            summary={summary}
            theme={theme}
          />
          <IntegrationsPanel summary={summary} />
          <FlagsmithPanel summary={summary} />
          <ConfigurationPanel summary={summary} />
          <AppearancePanel theme={theme} reducedMotion={reducedMotion} onTheme={setTheme} />
          <CliWorkflowPanel />
          <ConfigDiagnosticsPanel project={project} summary={summary} />
        </div>
      </div>
    </div>
  );
}

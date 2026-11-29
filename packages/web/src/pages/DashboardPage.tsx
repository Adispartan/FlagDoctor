import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DashboardHeader,
  FindingsBreakdown,
  OverviewMetrics,
  RecentScans,
  WorkflowGuide,
} from '../components/dashboard/index.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { HamsterLoader } from '../components/ui/HamsterLoader.js';
import { useScans } from '../hooks/useScans.js';
import { resolveActiveProject, type ActiveProject } from '../services/activeProject.js';
import '../components/dashboard/dashboard.css';

function DashboardSkeleton() {
  return (
    <div className="dash-skeleton" role="status" aria-label="Loading dashboard">
      <HamsterLoader size={7} className="fd-hamster-loader--centered" />
      <div className="dash-skeleton-block">
        <div className="dash-skeleton-line title" />
        <div className="dash-skeleton-line short" />
        <div className="dash-skeleton-metrics">
          {[0, 1, 2, 3].map((item) => (
            <div key={item}>
              <div className="dash-skeleton-line" />
              <div className="dash-skeleton-line title" />
            </div>
          ))}
        </div>
      </div>
      <div className="dash-skeleton-block">
        <div className="dash-skeleton-line" />
        {[0, 1, 2, 3].map((item) => (
          <div className="dash-skeleton-row" key={item} />
        ))}
      </div>
    </div>
  );
}

function DashboardError({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <section className="dash-section dash-error">
      <h2>We couldn't load your scan reports</h2>
      <p>The API did not respond as expected. Check your connection and try again.</p>
      <button type="button" className="button button-primary" onClick={onRetry}>
        Retry
      </button>
    </section>
  );
}

function EmptyDashboard() {
  return (
    <>
      <section className="dash-section dash-empty">
        <div className="dash-empty-glyph" aria-hidden="true" />
        <h2>No scans in this project yet</h2>
        <p>
          Run a real FlagDoctor scan, then sync or import its JSON report. Nothing is seeded — every
          number on this dashboard comes from your own reports.
        </p>
        <Link className="button button-primary" to="/scans/new">
          Set up a scan <span aria-hidden="true">→</span>
        </Link>
      </section>
      <WorkflowGuide />
    </>
  );
}

export function DashboardPage() {
  const { scans, error, reload } = useScans();
  const [project, setProject] = useState<ActiveProject | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    let active = true;
    resolveActiveProject()
      .then((loaded) => {
        if (active) setProject(loaded);
      })
      .catch(() => {
        if (active) setProject(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const latest = scans?.[0] ?? null;
  const environment = latest?.report.environment ?? null;
  const className = `dash-page${reducedMotion ? ' dash-no-motion' : ''}`;

  return (
    <div className={className}>
      <DashboardHeader projectName={project?.projectName ?? null} environment={environment} />

      {error ? (
        <DashboardError onRetry={reload} />
      ) : scans === null ? (
        <DashboardSkeleton />
      ) : scans.length === 0 ? (
        <EmptyDashboard />
      ) : (
        <>
          <OverviewMetrics scans={scans} />
          <RecentScans scans={scans} />
          <FindingsBreakdown scans={scans} />
          <WorkflowGuide />
        </>
      )}
    </div>
  );
}

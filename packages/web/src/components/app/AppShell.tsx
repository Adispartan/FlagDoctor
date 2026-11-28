import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useMediaQuery } from '../../hooks/useMediaQuery.js';
import {
  browserStorage,
  readSidebarState,
  writeSidebarState,
  type SidebarState,
} from '../../services/sidebarPreference.js';
import { ThemeToggle } from '../ThemeToggle.js';

const navigation = [
  { to: '/dashboard', label: 'Dashboard', hint: 'Overview', icon: 'grid', group: 'WORKSPACE' },
  {
    to: '/repositories',
    label: 'Repositories',
    hint: 'Codebases',
    icon: 'repo',
    group: 'WORKSPACE',
  },
  { to: '/scans/new', label: 'New Scan', hint: 'Configure', icon: 'plus', group: 'WORKSPACE' },
  { to: '/scans', label: 'Scan History', hint: 'Archive', icon: 'clock', group: 'WORKSPACE' },
  {
    to: '/flag-radar',
    label: 'FlagRadar',
    hint: 'Relationships',
    icon: 'radar',
    group: 'INTELLIGENCE',
  },
  {
    to: '/dependencies',
    label: 'Flag Dependencies',
    hint: 'Code impact',
    icon: 'layers',
    group: 'INTELLIGENCE',
  },
  {
    to: '/environments/compare',
    label: 'Environment Comparison',
    hint: 'Compare',
    icon: 'compare',
    group: 'INTELLIGENCE',
  },
  {
    to: '/settings',
    label: 'Settings',
    hint: 'Integration',
    icon: 'sliders',
    group: 'CONFIGURATION',
  },
] as const;

const groups = ['WORKSPACE', 'INTELLIGENCE', 'CONFIGURATION'] as const;

const icons: Record<string, ReactNode> = {
  grid: (
    <svg viewBox="0 0 20 20" fill="none">
      <rect x="2.5" y="2.5" width="6" height="6" rx="1.2" stroke="currentColor" />
      <rect x="11.5" y="2.5" width="6" height="6" rx="1.2" stroke="currentColor" />
      <rect x="2.5" y="11.5" width="6" height="6" rx="1.2" stroke="currentColor" />
      <rect x="11.5" y="11.5" width="6" height="6" rx="1.2" stroke="currentColor" />
    </svg>
  ),
  plus: (
    <svg viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="7.2" stroke="currentColor" />
      <path d="M10 6.2v7.6M6.2 10h7.6" stroke="currentColor" strokeLinecap="round" />
    </svg>
  ),
  clock: (
    <svg viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="7.2" stroke="currentColor" />
      <path d="M10 5.8V10l3 1.8" stroke="currentColor" strokeLinecap="round" />
    </svg>
  ),
  sliders: (
    <svg viewBox="0 0 20 20" fill="none">
      <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeLinecap="round" />
      <circle cx="7" cy="6" r="1.8" fill="var(--surface)" stroke="currentColor" />
      <circle cx="13" cy="10" r="1.8" fill="var(--surface)" stroke="currentColor" />
      <circle cx="8.5" cy="14" r="1.8" fill="var(--surface)" stroke="currentColor" />
    </svg>
  ),
  repo: (
    <svg viewBox="0 0 20 20" fill="none">
      <path
        d="M4 3.5h9.5a2 2 0 0 1 2 2v11H6a2 2 0 0 1-2-2z"
        stroke="currentColor"
        strokeLinejoin="round"
      />
      <path d="M6 16.5a2 2 0 0 1 2-2h7.5" stroke="currentColor" strokeLinecap="round" />
    </svg>
  ),
  radar: (
    <svg viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="7" stroke="currentColor" />
      <circle cx="10" cy="10" r="3.2" stroke="currentColor" />
      <path d="M10 10 16 5" stroke="currentColor" strokeLinecap="round" />
      <circle cx="15" cy="6" r="1.4" fill="currentColor" />
    </svg>
  ),
  compare: (
    <svg viewBox="0 0 20 20" fill="none">
      <path d="M3 6h14M3 14h14" stroke="currentColor" strokeLinecap="round" />
      <circle cx="7" cy="6" r="2" fill="var(--surface)" stroke="currentColor" />
      <circle cx="13" cy="14" r="2" fill="var(--surface)" stroke="currentColor" />
    </svg>
  ),
  layers: (
    <svg viewBox="0 0 20 20" fill="none">
      <path d="M10 3 17 7 10 11 3 7z" stroke="currentColor" strokeLinejoin="round" />
      <path d="M3 11 10 15l7-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 15 10 19l7-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

function Brand() {
  return (
    <span className="app-brand">
      <svg viewBox="0 0 32 32" aria-hidden="true" className="brand-mark">
        <circle cx="16" cy="16" r="13" className="brand-ring" />
        <path d="M10 16.5 14.5 21 22 11" className="brand-check" />
        <circle cx="16" cy="16" r="3" className="brand-core" />
      </svg>
      <span className="sidebar-label app-brand-text">FlagDoctor</span>
    </span>
  );
}

export function AppShell() {
  const [sidebarState, setSidebarState] = useState<SidebarState>(() =>
    readSidebarState(browserStorage()),
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width: 900px)');
  const location = useLocation();

  useEffect(() => writeSidebarState(sidebarState, browserStorage()), [sidebarState]);
  useEffect(() => setDrawerOpen(false), [location.pathname]);

  useEffect(() => {
    if (!drawerOpen || !isMobile) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, isMobile]);

  useEffect(() => {
    if (!isMobile) return;
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawerOpen, isMobile]);

  const toggleSidebar = (): void => {
    if (isMobile) setDrawerOpen((open) => !open);
    else setSidebarState((state) => (state === 'expanded' ? 'collapsed' : 'expanded'));
  };

  const segments = location.pathname.split('/').filter(Boolean);
  const routeLabels: Record<string, string> = {
    dashboard: 'DASHBOARD',
    repositories: 'REPOSITORIES',
    'scans/new': 'NEW SCAN',
    scans: 'SCAN HISTORY',
    'flag-radar': 'FLAGRADAR',
    dependencies: 'FLAG DEPENDENCIES',
    'environments/compare': 'COMPARE',
    settings: 'SETTINGS',
  };
  const key = segments.join('/');
  const breadcrumb =
    segments.length > 1 && segments[0] === 'scans'
      ? `SCANS / ${segments[1] === 'new' ? 'NEW SCAN' : 'RESULTS'}`
      : `WORKSPACE / ${routeLabels[key] ?? (segments[0] ? segments[0].toUpperCase() : 'DASHBOARD')}`;
  const toggleLabel = isMobile
    ? drawerOpen
      ? 'Close navigation'
      : 'Open navigation'
    : sidebarState === 'expanded'
      ? 'Collapse sidebar'
      : 'Expand sidebar';

  return (
    <div className="app-shell" data-sidebar={sidebarState} data-drawer={drawerOpen}>
      <aside
        id="app-sidebar-nav"
        className={`app-sidebar ${drawerOpen ? 'sidebar-open' : ''}`}
        aria-label="Application navigation"
      >
        <div className="sidebar-top">
          <Link to="/dashboard" className="app-brand-link" aria-label="FlagDoctor dashboard">
            <Brand />
          </Link>
          <button
            type="button"
            className="sidebar-collapse"
            onClick={() =>
              setSidebarState((state) => (state === 'expanded' ? 'collapsed' : 'expanded'))
            }
            aria-label={sidebarState === 'expanded' ? 'Collapse sidebar' : 'Expand sidebar'}
            title={sidebarState === 'expanded' ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d={sidebarState === 'expanded' ? 'M12 4 6 10l6 6' : 'M8 4l6 6-6 6'}
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        <nav>
          {groups.map((group) => (
            <div className="sidebar-group" key={group}>
              <p className="sidebar-section-label">{group}</p>
              {navigation
                .filter((item) => item.group === group)
                .map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    aria-label={item.label}
                    data-tooltip={item.label}
                    className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-active' : ''}`}
                  >
                    <span className="sidebar-icon" aria-hidden="true">
                      {icons[item.icon]}
                    </span>
                    <span className="sidebar-text sidebar-label">
                      <span className="sidebar-link-title">{item.label}</span>
                      <small className="sidebar-hint">{item.hint}</small>
                    </span>
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <p className="sidebar-foot-label">MODE</p>
          <p className="sidebar-foot-value">CLI-DRIVEN · READ ONLY</p>
          <Link to="/" className="sidebar-home" data-tooltip="Landing page">
            <span aria-hidden="true">←</span>
            <span className="sidebar-label">Landing page</span>
          </Link>
        </div>
      </aside>

      {drawerOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <div className="app-main">
        <header className="app-header">
          <button
            type="button"
            className="app-menu-button"
            aria-expanded={isMobile ? drawerOpen : sidebarState === 'expanded'}
            aria-controls="app-sidebar-nav"
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={toggleSidebar}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M3 5h14M3 10h14M3 15h14"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <div className="app-header-title">
            <span>{breadcrumb.split(' / ')[0]} /</span> {breadcrumb.split(' / ')[1]}
          </div>
          <div className="app-header-actions">
            <span className="app-header-context">LOCAL MODE</span>
            <ThemeToggle />
          </div>
        </header>
        <main className="app-content" id="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

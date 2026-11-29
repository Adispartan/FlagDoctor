import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/app/AppShell.js';
import { AuthGate } from './pages/AuthPages.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { EnvironmentComparisonPage } from './pages/EnvironmentComparisonPage.js';
import { FlagRadarPage } from './pages/FlagRadarPage.js';
import LandingPage from './pages/LandingPage.js';
import { NewScanPage } from './pages/NewScanPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';
import {
  DeviceAuthorizePage,
  ProjectOnboardingPage,
  UserOnboardingPage,
} from './pages/OnboardingPages.js';
import { RepositoriesPage } from './pages/RepositoriesPage.js';
import { ScanHistoryPage } from './pages/ScanHistoryPage.js';
import { ScanResultsPage } from './pages/ScanResultsPage.js';
import { SettingsPage } from './pages/SettingsPage.js';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<AuthGate mode="signin" />} />
      <Route path="/signup" element={<AuthGate mode="signup" />} />
      <Route element={<AppShell />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/repositories" element={<RepositoriesPage />} />
        <Route path="/scans/new" element={<NewScanPage />} />
        <Route path="/scans" element={<ScanHistoryPage />} />
        <Route path="/scans/:scanId" element={<ScanResultsPage />} />
        <Route path="/flag-radar" element={<FlagRadarPage />} />
        <Route path="/dependencies" element={<Navigate to="/flag-radar" replace />} />
        <Route path="/environments/compare" element={<EnvironmentComparisonPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/onboarding/user" element={<UserOnboardingPage />} />
        <Route path="/onboarding/project" element={<ProjectOnboardingPage />} />
        <Route path="/device" element={<DeviceAuthorizePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.js';
import AuthSwitch, { type AuthMode, type AuthSubmitValues } from '../components/ui/auth-switch.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { api, ApiError } from '../services/apiClient.js';

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : 'Request failed';
}

interface AuthPageProps {
  readonly mode: AuthMode;
  readonly error: string | null;
  readonly busy: boolean;
  readonly onSubmit: (values: AuthSubmitValues) => Promise<void>;
  readonly onModeChange: (mode: AuthMode) => void;
}

function AuthPage({ mode, error, busy, onSubmit, onModeChange }: AuthPageProps) {
  return (
    <div style={{ position: 'relative', minHeight: '100vh' }}>
      <div style={{ position: 'absolute', top: 12, right: 12, zIndex: 30 }}>
        <ThemeToggle />
      </div>
      <AuthSwitch
        initialMode={mode}
        error={error}
        busy={busy}
        onSubmit={onSubmit}
        onModeChange={onModeChange}
      />
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const { markAuthenticated } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (values: AuthSubmitValues): Promise<void> => {
    if (!/^\S+@\S+\.\S+$/.test(values.email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!values.password) {
      setError('Password is required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.login(values.email, values.password);
      markAuthenticated();
      navigate('/onboarding/user');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthPage
      mode="signin"
      error={error}
      busy={busy}
      onSubmit={submit}
      onModeChange={(mode) => navigate(mode === 'signup' ? '/signup' : '/login')}
    />
  );
}

export function SignupPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const invitation = params.get('invite');
  const { markAuthenticated } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (values: AuthSubmitValues): Promise<void> => {
    const name = values.name?.trim() ?? '';
    if (!name) {
      setError('Username is required.');
      return;
    }
    if (values.password.length < 8) {
      setError('Use at least 8 characters for the password.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(values.email)) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // An invitation adds the user to an existing workspace; otherwise signup
      // creates the account and its first workspace.
      if (invitation) {
        await api.acceptInvitation(invitation, name, values.password);
      } else {
        await api.signup(name, values.email, values.password);
      }
      markAuthenticated();
      navigate('/onboarding/user');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthPage
      mode="signup"
      error={error}
      busy={busy}
      onSubmit={submit}
      onModeChange={(mode) => navigate(mode === 'signup' ? '/signup' : '/login')}
    />
  );
}

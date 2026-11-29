import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.js';
import { AuthNetworkBackground } from '../components/auth/AuthNetworkBackground.js';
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
    <div
      style={{
        position: 'relative',
        minHeight: '100vh',
        background:
          'radial-gradient(circle at 16% 18%, var(--hero-glow-2), transparent 46%), radial-gradient(circle at 84% 82%, var(--hero-glow-1), transparent 46%), var(--background)',
      }}
    >
      <AuthNetworkBackground />
      <div style={{ position: 'relative', zIndex: 1 }}>
        <div style={{ position: 'fixed', top: 12, right: 12, zIndex: 30 }}>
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
    </div>
  );
}

/**
 * One component instance is reused for both /login and /signup so the CSS
 * transitions in AuthSwitch can animate between the two modes. Mounting a
 * different page component per route would recreate AuthSwitch in its final
 * state and skip the slide.
 */
export function AuthGate({ mode }: { readonly mode: AuthMode }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const invitation = params.get('invite');
  const { markAuthenticated } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (values: AuthSubmitValues): Promise<void> => {
    if (mode === 'signin') {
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
      return;
    }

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
      mode={mode}
      error={error}
      busy={busy}
      onSubmit={submit}
      onModeChange={(next) => navigate(next === 'signup' ? '/signup' : '/login')}
    />
  );
}

export function LoginPage() {
  return <AuthGate mode="signin" />;
}

export function SignupPage() {
  return <AuthGate mode="signup" />;
}

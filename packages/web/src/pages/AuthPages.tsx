import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { api, ApiError } from '../services/apiClient.js';

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : 'Request failed';
}

function AuthShell({
  eyebrow,
  title,
  description,
  children,
  footer,
}: {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
  readonly footer: ReactNode;
}) {
  return (
    <div className="auth-shell">
      <section className="auth-visual" aria-label="FlagDoctor introduction">
        <div className="auth-visual-inner">
          <Link to="/" className="auth-brand">
            <span className="auth-mark" aria-hidden="true" />
            FlagDoctor
          </Link>
          <p className="auth-kicker">{eyebrow}</p>
          <h1>Feature flag intelligence for teams that ship.</h1>
          <p>
            Scan real source code, compare it with a Flagsmith environment, and investigate findings
            with exact locations.
          </p>
          <svg viewBox="0 0 460 280" className="auth-network" aria-hidden="true">
            {Array.from({ length: 7 }, (_, index) => {
              const x = 80 + index * 52;
              const y = 140 + Math.sin(index * 1.2) * 60;
              const nextX = 80 + (index + 1) * 52;
              const nextY = 140 + Math.sin((index + 1) * 1.2) * 60;
              return (
                <g key={index}>
                  {index < 6 && <line x1={x} y1={y} x2={nextX} y2={nextY} />}
                  <circle cx={x} cy={y} r={index % 3 === 0 ? 6 : 4} />
                </g>
              );
            })}
            <circle cx="230" cy="140" r="22" className="auth-core" />
          </svg>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-top">
          <span className="panel-meta">FLAGDOCTOR WORKSPACE</span>
          <ThemeToggle />
        </div>
        <div className="auth-form-wrap">
          <p className="page-eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          <p className="page-description">{description}</p>
          {children}
          <div className="auth-footer">{footer}</div>
        </div>
      </section>
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label htmlFor={id}>
      {label}
      <span className="password-field">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={id === 'signup-password' ? 'new-password' : 'current-password'}
        />
        <button
          type="button"
          className="icon-button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </span>
    </label>
  );
}

const AUTH_NOTICE =
  'Authentication is not configured in this build. No credentials were sent or stored. The local CLI workspace remains available without sign-in.';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const navigate = useNavigate();

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }
    setError(null);
    try {
      await api.login(email, password);
      navigate('/onboarding/user');
    } catch (caught) {
      setNotice(true);
      setError(errorMessage(caught));
    }
  };

  return (
    <AuthShell
      eyebrow="AUTHENTICATION / SIGN IN"
      title="Welcome back."
      description="Sign in to continue monitoring your feature-flag ecosystem."
      footer={
        <>
          <span>New to FlagDoctor?</span> <Link to="/signup">Create an account</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={submit} noValidate>
        <label htmlFor="login-email">
          Email
          <input
            id="login-email"
            type="email"
            value={email}
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={setPassword}
        />
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="auth-notice" role="status">
            {AUTH_NOTICE}
          </p>
        )}
        <button type="submit" className="button button-primary auth-submit">
          Sign In
        </button>
      </form>
    </AuthShell>
  );
}

export function SignupPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const invitation = params.get('invite');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Name is required.');
      return;
    }
    if (password.length < 8) {
      setError('Use at least 8 characters for the password.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (!invitation) {
      setNotice(true);
      setError('Registration is invitation-only. Ask a workspace owner for an invitation link.');
      return;
    }
    setError(null);
    try {
      await api.acceptInvitation(invitation, name, password);
      navigate('/onboarding/user');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <AuthShell
      eyebrow="AUTHENTICATION / SIGN UP"
      title="Build with confidence."
      description="Create your FlagDoctor account and bring your feature flags under control."
      footer={
        <>
          <span>Already have an account?</span> <Link to="/login">Sign in</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={submit} noValidate>
        <label htmlFor="signup-name">
          Name
          <input
            id="signup-name"
            value={name}
            autoComplete="name"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label htmlFor="signup-email">
          Email
          <input
            id="signup-email"
            type="email"
            value={email}
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <PasswordField
          id="signup-password"
          label="Password"
          value={password}
          onChange={setPassword}
        />
        <PasswordField
          id="signup-confirm"
          label="Confirm password"
          value={confirm}
          onChange={setConfirm}
        />
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="auth-notice" role="status">
            {AUTH_NOTICE}
          </p>
        )}
        <button type="submit" className="button button-primary auth-submit">
          Create account
        </button>
      </form>
    </AuthShell>
  );
}

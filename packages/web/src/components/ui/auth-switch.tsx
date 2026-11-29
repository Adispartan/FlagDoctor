'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  BriefcaseBusiness,
  Globe,
  Lock,
  Mail,
  MessageCircle,
  UserRound,
  Users,
} from 'lucide-react';

export type AuthMode = 'signin' | 'signup';

export interface AuthSubmitValues {
  readonly mode: AuthMode;
  readonly email: string;
  readonly password: string;
  readonly name?: string;
}

export interface AuthSwitchProps {
  readonly initialMode?: AuthMode;
  readonly onSubmit?: (values: AuthSubmitValues) => void | Promise<void>;
  readonly onModeChange?: (mode: AuthMode) => void;
  readonly error?: string | null;
  readonly busy?: boolean;
}

export default function AuthSwitch({
  initialMode = 'signin',
  onSubmit,
  onModeChange,
  error = null,
  busy = false,
}: AuthSwitchProps) {
  const [isSignUp, setIsSignUp] = useState(initialMode === 'signup');

  useEffect(() => {
    setIsSignUp(initialMode === 'signup');
  }, [initialMode]);

  const switchTo = (mode: AuthMode): void => {
    setIsSignUp(mode === 'signup');
    onModeChange?.(mode);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void onSubmit?.({
      mode: isSignUp ? 'signup' : 'signin',
      email: String(data.get('email') ?? ''),
      password: String(data.get('password') ?? ''),
      name: isSignUp ? String(data.get('username') ?? '') : undefined,
    });
  };

  return (
    <div className="auth-switch">
      <style>{`
        .auth-switch,
        .auth-switch * {
          box-sizing: border-box;
        }

        .auth-switch {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
          background:
            radial-gradient(circle at 16% 18%, var(--hero-glow-2), transparent 46%),
            radial-gradient(circle at 84% 82%, var(--hero-glow-1), transparent 46%),
            var(--background);
          min-height: 100vh;
          width: 100%;
          display: flex;
          justify-content: center;
          align-items: center;
          padding: 20px;
        }

        .auth-switch .container {
          position: relative;
          width: 100%;
          max-width: 900px;
          height: 550px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-lg);
          overflow: hidden;
        }

        .auth-switch .forms-container {
          position: absolute;
          width: 100%;
          height: 100%;
          top: 0;
          left: 0;
        }

        .auth-switch .signin-signup {
          position: absolute;
          top: 50%;
          transform: translate(-50%, -50%);
          left: 75%;
          width: 50%;
          transition: left 0.75s cubic-bezier(0.4, 0, 0.2, 1), top 0.75s cubic-bezier(0.4, 0, 0.2, 1), transform 0.75s cubic-bezier(0.4, 0, 0.2, 1);
          display: grid;
          grid-template-columns: 1fr;
          z-index: 5;
        }

        .auth-switch form {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-direction: column;
          padding: 0 5rem;
          transition: opacity 0.45s ease 0.12s;
          overflow: hidden;
          grid-column: 1 / 2;
          grid-row: 1 / 2;
        }

        .auth-switch form.sign-up-form {
          opacity: 0;
          z-index: 1;
        }

        .auth-switch form.sign-in-form {
          z-index: 2;
        }

        .auth-switch .title {
          font-size: 2.2rem;
          color: var(--text-primary);
          margin-bottom: 10px;
          font-weight: 700;
        }

        .auth-switch .input-field {
          max-width: 380px;
          width: 100%;
          background-color: var(--input-background);
          margin: 10px 0;
          height: 55px;
          border-radius: 55px;
          display: grid;
          grid-template-columns: 15% 85%;
          padding: 0 0.4rem;
          position: relative;
          transition: 0.3s;
        }

        .auth-switch .input-field:focus-within {
          background-color: var(--surface-elevated);
          box-shadow: 0 0 0 2px var(--accent);
        }

        .auth-switch .input-field svg {
          justify-self: center;
          align-self: center;
          color: var(--text-secondary);
          width: 18px;
          height: 18px;
          transition: 0.5s;
        }

        .auth-switch .input-field input {
          background: none;
          outline: none;
          border: none;
          line-height: 1;
          font-weight: 500;
          font-size: 1rem;
          color: var(--text-primary);
          width: 100%;
        }

        .auth-switch .input-field input::placeholder {
          color: var(--text-muted);
          font-weight: 400;
        }

        .auth-switch .btn {
          width: 150px;
          background-color: var(--accent);
          border: none;
          outline: none;
          height: 49px;
          border-radius: 49px;
          color: var(--on-accent);
          text-transform: uppercase;
          font-weight: 600;
          margin: 10px 0;
          cursor: pointer;
          transition: 0.5s;
          font-size: 0.9rem;
        }

        .auth-switch .btn:hover:not(:disabled) {
          background-color: var(--accent-hover);
          transform: translateY(-2px);
          box-shadow: 0 5px 15px var(--accent-glow);
        }

        .auth-switch .btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .auth-switch .auth-switch-error {
          max-width: 380px;
          margin: 4px 0 0;
          color: var(--danger-text);
          font-size: 0.82rem;
          text-align: center;
        }

        .auth-switch .panels-container {
          position: absolute;
          height: 100%;
          width: 100%;
          top: 0;
          left: 0;
          display: grid;
          grid-template-columns: repeat(2, 1fr);
        }

        .auth-switch .panel {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          justify-content: space-around;
          text-align: center;
          z-index: 6;
        }

        .auth-switch .left-panel {
          pointer-events: all;
          padding: 3rem 17% 2rem 12%;
        }

        .auth-switch .right-panel {
          pointer-events: none;
          padding: 3rem 12% 2rem 17%;
        }

        .auth-switch .panel .content {
          color: var(--text-primary);
          transition: transform 0.75s cubic-bezier(0.4, 0, 0.2, 1) 0.15s;
          transition-delay: 0.6s;
        }

        .auth-switch .panel h3 {
          font-weight: 600;
          line-height: 1;
          font-size: 1.5rem;
          margin-bottom: 10px;
        }

        .auth-switch .panel p {
          font-size: 0.95rem;
          padding: 0.7rem 0;
        }

        .auth-switch .btn.transparent {
          margin: 0;
          background: none;
          border: 2px solid var(--border-strong);
          color: var(--text-primary);
          width: 130px;
          height: 41px;
          font-weight: 600;
          font-size: 0.8rem;
        }

        .auth-switch .btn.transparent:hover:not(:disabled) {
          background: var(--surface-hover);
          transform: translateY(-2px);
        }

        .auth-switch .right-panel .content {
          transform: translateX(800px);
        }

        .auth-switch .container.sign-up-mode:before {
          transform: translate(100%, -50%);
          right: 52%;
        }

        .auth-switch .container.sign-up-mode .left-panel .content {
          transform: translateX(-800px);
        }

        .auth-switch .container.sign-up-mode .signin-signup {
          left: 25%;
        }

        .auth-switch .container.sign-up-mode form.sign-up-form {
          opacity: 1;
          z-index: 2;
        }

        .auth-switch .container.sign-up-mode form.sign-in-form {
          opacity: 0;
          z-index: 1;
        }

        .auth-switch .container.sign-up-mode .right-panel .content {
          transform: translateX(0%);
        }

        .auth-switch .container.sign-up-mode .left-panel {
          pointer-events: none;
        }

        .auth-switch .container.sign-up-mode .right-panel {
          pointer-events: all;
        }

        .auth-switch .container:before {
          content: "";
          position: absolute;
          height: 2000px;
          width: 2000px;
          top: -10%;
          right: 48%;
          transform: translateY(-50%);
          background: linear-gradient(135deg, var(--accent-glow) 0%, var(--hero-glow-1) 100%);
          transition: transform 1.1s cubic-bezier(0.4, 0, 0.2, 1), right 1.1s cubic-bezier(0.4, 0, 0.2, 1), left 1.1s cubic-bezier(0.4, 0, 0.2, 1), bottom 1.1s cubic-bezier(0.4, 0, 0.2, 1);
          border-radius: 50%;
          z-index: 6;
        }

        .auth-switch .social-text {
          padding: 0.7rem 0;
          font-size: 1rem;
          color: var(--text-secondary);
        }

        .auth-switch .social-media {
          display: flex;
          justify-content: center;
          gap: 15px;
        }

        .auth-switch .social-icon {
          height: 46px;
          width: 46px;
          display: flex;
          justify-content: center;
          align-items: center;
          border: 1px solid var(--border);
          border-radius: 50%;
          color: var(--accent-text);
          font-size: 1.2rem;
          transition: 0.3s;
          cursor: pointer;
        }

        .auth-switch .social-icon:hover {
          border-color: var(--border-strong);
          background: var(--surface-hover);
          transform: translateY(-3px);
          box-shadow: var(--shadow);
        }

        @media (max-width: 870px) {
          .auth-switch .container {
            min-height: 800px;
            height: 100vh;
          }
          .auth-switch .signin-signup {
            width: 100%;
            top: 95%;
            transform: translate(-50%, -100%);
            transition: 1s 0.8s ease-in-out;
          }
          .auth-switch .signin-signup,
          .auth-switch .container.sign-up-mode .signin-signup {
            left: 50%;
          }
          .auth-switch .panels-container {
            grid-template-columns: 1fr;
            grid-template-rows: 1fr 2fr 1fr;
          }
          .auth-switch .panel {
            flex-direction: row;
            justify-content: space-around;
            align-items: center;
            padding: 2.5rem 8%;
            grid-column: 1 / 2;
          }
          .auth-switch .right-panel {
            grid-row: 3 / 4;
          }
          .auth-switch .left-panel {
            grid-row: 1 / 2;
          }
          .auth-switch .panel .content {
            padding-right: 15%;
            transition: transform 0.75s cubic-bezier(0.4, 0, 0.2, 1) 0.15s;
            transition-delay: 0.8s;
          }
          .auth-switch .panel h3 {
            font-size: 1.2rem;
          }
          .auth-switch .panel p {
            font-size: 0.7rem;
            padding: 0.5rem 0;
          }
          .auth-switch .btn.transparent {
            width: 110px;
            height: 35px;
            font-size: 0.7rem;
          }
          .auth-switch .container:before {
            width: 1500px;
            height: 1500px;
            transform: translateX(-50%);
            left: 30%;
            bottom: 68%;
            right: initial;
            top: initial;
            transition: transform 1.1s cubic-bezier(0.4, 0, 0.2, 1), left 1.1s cubic-bezier(0.4, 0, 0.2, 1), bottom 1.1s cubic-bezier(0.4, 0, 0.2, 1);
          }
          .auth-switch .container.sign-up-mode:before {
            transform: translate(-50%, 100%);
            bottom: 32%;
            right: initial;
          }
          .auth-switch .container.sign-up-mode .left-panel .content {
            transform: translateY(-300px);
          }
          .auth-switch .container.sign-up-mode .right-panel .content {
            transform: translateY(0px);
          }
          .auth-switch .right-panel .content {
            transform: translateY(300px);
          }
          .auth-switch .container.sign-up-mode .signin-signup {
            top: 5%;
            transform: translate(-50%, 0);
          }
        }

        @media (max-width: 570px) {
          .auth-switch form {
            padding: 0 1.5rem;
          }
          .auth-switch .panel .content {
            padding: 0.5rem 1rem;
          }
        }

        [data-theme='light'] .auth-switch .btn:not(.transparent) {
          background: var(--accent-strong);
        }

        [data-theme='light'] .auth-switch .btn:not(.transparent):hover:not(:disabled) {
          background: var(--accent-text);
        }

        @media (prefers-reduced-motion: reduce) {
          .auth-switch .signin-signup,
          .auth-switch form,
          .auth-switch .panel .content,
          .auth-switch .container:before {
            transition: none !important;
          }
        }
      `}</style>

      <div className={isSignUp ? 'container sign-up-mode' : 'container'}>
        <div className="forms-container">
          <div className="signin-signup">
            <form className="sign-in-form" onSubmit={handleSubmit}>
              <h2 className="title">Sign in</h2>
              <div className="input-field">
                <Mail aria-hidden="true" />
                <input
                  name="email"
                  type="email"
                  placeholder="Email"
                  required
                  autoComplete="email"
                />
              </div>
              <div className="input-field">
                <Lock aria-hidden="true" />
                <input
                  name="password"
                  type="password"
                  placeholder="Password"
                  required
                  autoComplete="current-password"
                />
              </div>
              <input
                type="submit"
                value={busy ? 'Signing in…' : 'Login'}
                className="btn solid"
                disabled={busy}
              />
              {error && (
                <p className="auth-switch-error" role="alert">
                  {error}
                </p>
              )}
              <p className="social-text">Or sign in with social platforms</p>
              <div className="social-media">
                <SocialIcons />
              </div>
            </form>

            <form className="sign-up-form" onSubmit={handleSubmit}>
              <h2 className="title">Sign up</h2>
              <div className="input-field">
                <UserRound aria-hidden="true" />
                <input
                  name="username"
                  type="text"
                  placeholder="Username"
                  required
                  autoComplete="name"
                />
              </div>
              <div className="input-field">
                <Mail aria-hidden="true" />
                <input
                  name="email"
                  type="email"
                  placeholder="Email"
                  required
                  autoComplete="email"
                />
              </div>
              <div className="input-field">
                <Lock aria-hidden="true" />
                <input
                  name="password"
                  type="password"
                  placeholder="Password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>
              <input
                type="submit"
                value={busy ? 'Creating…' : 'Sign up'}
                className="btn"
                disabled={busy}
              />
              {error && (
                <p className="auth-switch-error" role="alert">
                  {error}
                </p>
              )}
              <p className="social-text">Or sign up with social platforms</p>
              <div className="social-media">
                <SocialIcons />
              </div>
            </form>
          </div>
        </div>

        <div className="panels-container">
          <div className="panel left-panel">
            <div className="content">
              <h3>New here?</h3>
              <p>
                Join us today and discover a world of possibilities. Create your account in seconds!
              </p>
              <button type="button" className="btn transparent" onClick={() => switchTo('signup')}>
                Sign up
              </button>
            </div>
          </div>

          <div className="panel right-panel">
            <div className="content">
              <h3>One of us?</h3>
              <p>Welcome back! Sign in to continue your journey with us.</p>
              <button type="button" className="btn transparent" onClick={() => switchTo('signin')}>
                Sign in
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SocialIcons() {
  const icons = [
    { Icon: Globe, label: 'Web account' },
    { Icon: Users, label: 'Community account' },
    { Icon: MessageCircle, label: 'Messaging account' },
    { Icon: BriefcaseBusiness, label: 'Business account' },
  ];
  return (
    <>
      {icons.map(({ Icon, label }) => (
        <a
          key={label}
          href="#"
          className="social-icon"
          aria-label={label}
          onClick={(event) => event.preventDefault()}
        >
          <Icon size={20} aria-hidden="true" />
        </a>
      ))}
    </>
  );
}

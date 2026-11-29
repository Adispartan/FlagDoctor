'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Lock, Mail, UserRound } from 'lucide-react';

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
          background: transparent;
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
          height: 640px;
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

        .auth-switch .uf-main {
          display: flex;
          flex-direction: column;
          gap: 0.4em;
          margin-top: 0.4rem;
        }

        .auth-switch .uf-up,
        .auth-switch .uf-down {
          display: flex;
          flex-direction: row;
          gap: 0.4em;
        }

        .auth-switch .uf-card {
          width: 64px;
          height: 64px;
          outline: none;
          border: none;
          background: #000000;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: rgba(50, 50, 93, 0.25) 0px 2px 5px -1px,
            rgba(0, 0, 0, 0.3) 0px 1px 3px -1px;
          transition: 0.2s ease-in-out;
          cursor: pointer;
        }

        .auth-switch .uf-card1 {
          border-radius: 64px 4px 4px 4px;
        }

        .auth-switch .uf-card2 {
          border-radius: 4px 64px 4px 4px;
        }

        .auth-switch .uf-card3 {
          border-radius: 4px 4px 4px 64px;
        }

        .auth-switch .uf-card4 {
          border-radius: 4px 4px 64px 4px;
        }

        .auth-switch .uf-instagram {
          margin-top: 1em;
          margin-left: 0.8em;
          fill: #cc39a4;
        }

        .auth-switch .uf-twitter {
          margin-top: 1em;
          margin-left: -0.6em;
          fill: #03a9f4;
        }

        .auth-switch .uf-github {
          margin-top: -0.4em;
          margin-left: 0.8em;
          fill: #ffffff;
        }

        .auth-switch .uf-discord {
          margin-top: -0.6em;
          margin-left: -0.8em;
          fill: #8c9eff;
        }

        .auth-switch .uf-card:hover {
          scale: 1.1;
        }

        .auth-switch .uf-card:hover svg {
          fill: white;
        }

        .auth-switch .uf-card1:hover {
          background-color: #cc39a4;
        }

        .auth-switch .uf-card2:hover {
          background-color: #03a9f4;
        }

        .auth-switch .uf-card3:hover {
          background-color: black;
        }

        .auth-switch .uf-card4:hover {
          background-color: #8c9eff;
        }

        .auth-switch form.sign-up-form .btn {
          margin: 6px 0 2px;
        }

        .auth-switch form.sign-up-form .social-text {
          padding: 0.35rem 0 0.2rem;
          font-size: 0.9rem;
        }

        .auth-switch form.sign-up-form .uf-main {
          margin-top: 0.1rem;
          gap: 0.3em;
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
          .auth-switch .container:before,
          .auth-switch .uf-card {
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
                <SocialButtons />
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
                <SocialButtons />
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

// From Uiverse.io by Praashoo7 - https://uiverse.io/Praashoo7/quick-fish-43
// MIT License, Copyright (c) Praashoo7 (Prashant)
function SocialButtons() {
  return (
    <div className="uf-main">
      <div className="uf-up">
        <button type="button" className="uf-card uf-card1" aria-label="Continue with Instagram">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            xmlnsXlink="http://www.w3.org/1999/xlink"
            viewBox="0,0,256,256"
            width="24px"
            height="24px"
            fillRule="nonzero"
            className="uf-instagram"
            aria-hidden="true"
          >
            <g
              fillRule="nonzero"
              stroke="none"
              strokeWidth="1"
              strokeLinecap="butt"
              strokeLinejoin="miter"
              strokeMiterlimit="10"
              strokeDasharray=""
              strokeDashoffset="0"
              fontFamily="none"
              fontWeight="none"
              fontSize="none"
              style={{ mixBlendMode: 'normal' }}
            >
              <g transform="scale(8,8)">
                <path d="M11.46875,5c-3.55078,0 -6.46875,2.91406 -6.46875,6.46875v9.0625c0,3.55078 2.91406,6.46875 6.46875,6.46875h9.0625c3.55078,0 6.46875,-2.91406 6.46875,-6.46875v-9.0625c0,-3.55078 -2.91406,-6.46875 -6.46875,-6.46875zM11.46875,7h9.0625c2.47266,0 4.46875,1.99609 4.46875,4.46875v9.0625c0,2.47266 -1.99609,4.46875 -4.46875,4.46875h-9.0625c-2.47266,0 -4.46875,-1.99609 -4.46875,-4.46875v-9.0625c0,-2.47266 1.99609,-4.46875 4.46875,-4.46875zM21.90625,9.1875c-0.50391,0 -0.90625,0.40234 -0.90625,0.90625c0,0.50391 0.40234,0.90625 0.90625,0.90625c0.50391,0 0.90625,-0.40234 0.90625,-0.90625c0,-0.50391 -0.40234,-0.90625 -0.90625,-0.90625zM16,10c-3.30078,0 -6,2.69922 -6,6c0,3.30078 2.69922,6 6,6c3.30078,0 6,-2.69922 6,-6c0,-3.30078 -2.69922,-6 -6,-6zM16,12c2.22266,0 4,1.77734 4,4c0,2.22266 -1.77734,4 -4,4c-2.22266,0 -4,-1.77734 -4,-4c0,-2.22266 1.77734,-4 4,-4z" />
              </g>
            </g>
          </svg>
        </button>
        <button type="button" className="uf-card uf-card2" aria-label="Continue with X">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            width="24px"
            height="24px"
            className="uf-twitter"
            aria-hidden="true"
          >
            <path d="M42,12.429c-1.323,0.586-2.746,0.977-4.247,1.162c1.526-0.906,2.7-2.351,3.251-4.058c-1.428,0.837-3.01,1.452-4.693,1.776C34.967,9.884,33.05,9,30.926,9c-4.08,0-7.387,3.278-7.387,7.32c0,0.572,0.067,1.129,0.193,1.67c-6.138-0.308-11.582-3.226-15.224-7.654c-0.64,1.082-1,2.349-1,3.686c0,2.541,1.301,4.778,3.285,6.096c-1.211-0.037-2.351-0.374-3.349-0.914c0,0.022,0,0.055,0,0.086c0,3.551,2.547,6.508,5.923,7.181c-0.617,0.169-1.269,0.263-1.941,0.263c-0.477,0-0.942-0.054-1.392-0.135c0.94,2.902,3.667,5.023,6.898,5.086c-2.528,1.96-5.712,3.134-9.174,3.134c-0.598,0-1.183-0.034-1.761-0.104C9.268,36.786,13.152,38,17.321,38c13.585,0,21.017-11.156,21.017-20.834c0-0.317-0.01-0.633-0.025-0.945C39.763,15.197,41.013,13.905,42,12.429" />
          </svg>
        </button>
      </div>
      <div className="uf-down">
        <button type="button" className="uf-card uf-card3" aria-label="Continue with GitHub">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 30 30"
            width="24px"
            height="24px"
            className="uf-github"
            aria-hidden="true"
          >
            <path d="M15,3C8.373,3,3,8.373,3,15c0,5.623,3.872,10.328,9.092,11.63C12.036,26.468,12,26.28,12,26.047v-2.051 c-0.487,0-1.303,0-1.508,0c-0.821,0-1.551-0.353-1.905-1.009c-0.393-0.729-0.461-1.844-1.435-2.526 c-0.289-0.227-0.069-0.486,0.264-0.451c0.615,0.174,1.125,0.596,1.605,1.222c0.478,0.627,0.703,0.769,1.596,0.769 c0.433,0,1.081-0.025,1.691-0.121c0.328-0.833,0.895-1.6,1.588-1.962c-3.996-0.411-5.903-2.399-5.903-5.098 c0-1.162,0.495-2.286,1.336-3.233C9.053,10.647,8.706,8.73,9.435,8c1.798,0,2.885,1.166,3.146,1.481C13.477,9.174,14.461,9,15.495,9 c1.036,0,2.024,0.174,2.922,0.483C18.675,9.17,19.763,8,21.565,8c0.732,0.731,0.381,2.656,0.102,3.594 c0.836,0.945,1.328,2.066,1.328,3.226c0,2.697-1.904,4.684-5.894,5.097C18.199,20.49,19,22.1,19,23.313v2.734 c0,0.104-0.023,0.179-0.035,0.268C23.641,24.676,27,20.236,27,15C27,8.373,21.627,3,15,3z" />
          </svg>
        </button>
        <button type="button" className="uf-card uf-card4" aria-label="Continue with Discord">
          <svg
            height="24px"
            width="24px"
            viewBox="0 0 48 48"
            xmlns="http://www.w3.org/2000/svg"
            className="uf-discord"
            aria-hidden="true"
          >
            <path d="M40,12c0,0-4.585-3.588-10-4l-0.488,0.976C34.408,10.174,36.654,11.891,39,14c-4.045-2.065-8.039-4-15-4s-10.955,1.935-15,4c2.346-2.109,5.018-4.015,9.488-5.024L18,8c-5.681,0.537-10,4-10,4s-5.121,7.425-6,22c5.162,5.953,13,6,13,6l1.639-2.185C13.857,36.848,10.715,35.121,8,32c3.238,2.45,8.125,5,16,5s12.762-2.55,16-5c-2.715,3.121-5.857,4.848-8.639,5.815L33,40c0,0,7.838-0.047,13-6C45.121,19.425,40,12,40,12z M17.5,30c-1.933,0-3.5-1.791-3.5-4c0-2.209,1.567-4,3.5-4s3.5,1.791,3.5,4C21,28.209,19.433,30,17.5,30z M30.5,30c-1.933,0-3.5-1.791-3.5-4c0-2.209,1.567-4,3.5-4s3.5,1.791,3.5,4C34,28.209,32.433,30,30.5,30z" />
          </svg>
        </button>
      </div>
    </div>
  );
}

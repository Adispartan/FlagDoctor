import { useState, type ReactNode } from 'react';
import type { Finding, ScanReport } from '@flagdoctor/shared-types';
import { HamsterLoader } from '../ui/HamsterLoader.js';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        <p className="page-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function StatusBadge({ status }: { readonly status: ScanReport['status'] }) {
  const label = status.toUpperCase();
  return (
    <span className={`status-badge status-${status}`}>
      <i aria-hidden="true" /> {label}
    </span>
  );
}

export function SeverityBadge({ severity }: { readonly severity: Finding['severity'] }) {
  const label = severity.toUpperCase();
  return (
    <span className={`severity-badge sev-${severity}`}>
      <i aria-hidden="true" /> {label}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  actions,
}: {
  readonly title: string;
  readonly description: string;
  readonly actions?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-glyph" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {actions && <div className="empty-actions">{actions}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry?: () => void;
}) {
  return (
    <div className="error-state" role="alert">
      <strong>Unable to load data</strong>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="button button-ghost" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { readonly rows?: number }) {
  return (
    <div className="skeleton" aria-label="Loading" role="status">
      <HamsterLoader size={7} className="fd-hamster-loader--centered" />
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} />
      ))}
    </div>
  );
}

export function CodeBlock({ code, label }: { readonly code: string; readonly label?: string }) {
  return (
    <div className="app-code-block">
      {label && <p className="app-code-label">{label}</p>}
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function CopyButton({
  value,
  label = 'COPY',
}: {
  readonly value: string;
  readonly label?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" className="copy-button" onClick={() => void copy()}>
      {copied ? 'COPIED' : label}
    </button>
  );
}

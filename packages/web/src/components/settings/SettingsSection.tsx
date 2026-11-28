import type { ReactNode } from 'react';

interface SettingsSectionProps {
  readonly id: string;
  readonly kicker: string;
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}

export function SettingsSection({
  id,
  kicker,
  title,
  description,
  action,
  children,
}: SettingsSectionProps) {
  return (
    <section className="st-section" id={id} aria-labelledby={`${id}-title`}>
      <div className="st-section-head">
        <div>
          <p className="st-kicker">{kicker}</p>
          <h2 id={`${id}-title`}>{title}</h2>
          {description && <p className="st-section-description">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

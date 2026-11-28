import type { Theme } from '../../theme/storage.js';
import { SettingsSection } from './SettingsSection.js';

interface AppearancePanelProps {
  readonly theme: Theme;
  readonly reducedMotion: boolean;
  readonly onTheme: (theme: Theme) => void;
}

const OPTIONS: readonly { value: Theme; title: string; description: string }[] = [
  {
    value: 'dark',
    title: 'Dark',
    description: 'The product default. Lower luminance surfaces with lime diagnostic accents.',
  },
  {
    value: 'light',
    title: 'Light',
    description: 'High-contrast paper surfaces for bright environments and shared screens.',
  },
];

export function AppearancePanel({ theme, reducedMotion, onTheme }: AppearancePanelProps) {
  return (
    <SettingsSection
      id="appearance"
      kicker="APPEARANCE"
      title="Theme & motion"
      description="Your theme choice is saved in this browser and applied across every route."
    >
      <div className="st-theme-grid">
        {OPTIONS.map((option) => (
          <button
            type="button"
            key={option.value}
            className={
              theme === option.value ? 'st-theme-option st-theme-selected' : 'st-theme-option'
            }
            aria-pressed={theme === option.value}
            onClick={() => onTheme(option.value)}
          >
            <span className="st-theme-preview" data-theme={option.value} aria-hidden="true">
              <i className="st-preview-sidebar" />
              <span className="st-preview-body">
                <i className="st-preview-line st-preview-line-title" />
                <i className="st-preview-line" />
                <i className="st-preview-chip" />
              </span>
            </span>
            <strong>{option.title}</strong>
            <small>{option.description}</small>
            <span className="st-theme-state">{theme === option.value ? 'SELECTED' : 'SELECT'}</span>
          </button>
        ))}
      </div>
      <div className="st-callout">
        <strong>Reduced motion</strong>
        <p>
          {reducedMotion
            ? 'Your system requests reduced motion. Entrance animations, graph particles and transitions are disabled throughout FlagDoctor.'
            : 'Your system does not currently request reduced motion. FlagDoctor respects the operating system setting automatically; no separate preference is stored.'}
        </p>
      </div>
    </SettingsSection>
  );
}

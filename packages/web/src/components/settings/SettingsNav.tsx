export interface SettingsSectionLink {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
}

interface SettingsNavProps {
  readonly sections: readonly SettingsSectionLink[];
  readonly active: string;
  readonly onSelect: (id: string) => void;
}

export function SettingsNav({ sections, active, onSelect }: SettingsNavProps) {
  return (
    <nav className="st-nav" aria-label="Settings sections">
      <p>SETTINGS</p>
      {sections.map((section, index) => (
        <button
          type="button"
          key={section.id}
          className={active === section.id ? 'st-nav-item st-nav-active' : 'st-nav-item'}
          aria-current={active === section.id ? 'true' : undefined}
          onClick={() => onSelect(section.id)}
        >
          <span>{String(index + 1).padStart(2, '0')}</span>
          <span className="st-nav-text">
            <strong>{section.label}</strong>
            <small>{section.hint}</small>
          </span>
        </button>
      ))}
    </nav>
  );
}

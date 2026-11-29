import './plus-button.css';

interface PlusButtonProps {
  readonly ariaLabel: string;
  readonly title?: string;
  readonly onClick?: () => void;
  readonly type?: 'button' | 'submit';
  readonly disabled?: boolean;
  /** Decorative use inside an existing button — rendered as a non-interactive span. */
  readonly decorative?: boolean;
  readonly className?: string;
}

export function PlusButton({
  ariaLabel,
  title,
  onClick,
  type = 'button',
  disabled = false,
  decorative = false,
  className,
}: PlusButtonProps) {
  const classes = [
    'fd-plus-button',
    decorative ? 'fd-plus-button--decorative' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const icon = (
    <svg className="fd-plus-button__icon" viewBox="0 0 30 30" aria-hidden="true">
      <path d="M13.75 23.75V16.25H6.25V13.75H13.75V6.25H16.25V13.75H23.75V16.25H16.25V23.75H13.75Z" />
    </svg>
  );

  if (decorative) {
    return (
      <span className={classes} aria-hidden="true">
        {icon}
      </span>
    );
  }

  return (
    <button
      type={type}
      className={classes}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      onClick={onClick}
      disabled={disabled}
    >
      {icon}
    </button>
  );
}

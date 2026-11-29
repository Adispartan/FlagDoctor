// From Uiverse.io by doniaskima - https://uiverse.io/doniaskima/happy-turtle-32
// MIT License, Copyright (c) doniaskima (doniaskima)

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import './animated-action-button.css';

interface AnimatedActionButtonProps {
  readonly label: string;
  readonly icon?: ReactNode;
  readonly to?: string;
  readonly onClick?: () => void;
  readonly type?: 'button' | 'submit';
  readonly disabled?: boolean;
  readonly className?: string;
  readonly ariaLabel?: string;
}

export function AnimatedActionButton({
  label,
  icon,
  to,
  onClick,
  type = 'button',
  disabled = false,
  className,
  ariaLabel,
}: AnimatedActionButtonProps) {
  const classes = ['fd-anim-btn', className ?? ''].filter(Boolean).join(' ');
  const content = (
    <>
      <span className="fd-anim-btn__original">
        {label}
        {icon}
      </span>
      <span className="fd-anim-btn__letters" aria-hidden="true">
        {Array.from(label).map((character, index) => (
          <span key={`${character}-${index}`}>{character === ' ' ? '\u00a0' : character}</span>
        ))}
        {icon ? (
          <span className="fd-anim-btn__icon-letter" key="icon">
            {icon}
          </span>
        ) : null}
      </span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} aria-label={ariaLabel ?? label}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type={type}
      className={classes}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel ?? label}
    >
      {content}
    </button>
  );
}

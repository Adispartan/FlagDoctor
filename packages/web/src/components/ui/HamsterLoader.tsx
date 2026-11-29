// From Uiverse.io by Nawsome - https://uiverse.io/Nawsome/wet-mayfly-23
// MIT License, Copyright (c) Nawsome

import './hamster-loader.css';

interface HamsterLoaderProps {
  /** Accessible description of the animation. */
  readonly label?: string;
  /** Base font size in pixels; all dimensions scale from it. Defaults to the source size. */
  readonly size?: number;
  readonly className?: string;
}

export function HamsterLoader({
  label = 'Orange and tan hamster running in a metal wheel',
  size = 14,
  className,
}: HamsterLoaderProps) {
  const classes = ['fd-hamster-loader', className ?? ''].filter(Boolean).join(' ');

  return (
    <div role="img" aria-label={label} className={classes} style={{ fontSize: `${size}px` }}>
      <div className="fd-hamster-loader__wheel" />
      <div className="fd-hamster-loader__hamster">
        <div className="fd-hamster-loader__body">
          <div className="fd-hamster-loader__head">
            <div className="fd-hamster-loader__ear" />
            <div className="fd-hamster-loader__eye" />
            <div className="fd-hamster-loader__nose" />
          </div>
          <div className="fd-hamster-loader__limb fd-hamster-loader__limb--fr" />
          <div className="fd-hamster-loader__limb fd-hamster-loader__limb--fl" />
          <div className="fd-hamster-loader__limb fd-hamster-loader__limb--br" />
          <div className="fd-hamster-loader__limb fd-hamster-loader__limb--bl" />
          <div className="fd-hamster-loader__tail" />
        </div>
      </div>
      <div className="fd-hamster-loader__spoke" />
    </div>
  );
}

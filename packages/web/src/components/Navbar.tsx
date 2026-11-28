import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.js';
import { getStartedHref } from '../auth/getStartedHref.js';
import { LINKS } from '../data.js';
import { ThemeToggle } from './ThemeToggle.js';

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { status } = useAuth();

  useEffect(() => {
    const update = (): void => setScrolled(window.scrollY > 28);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <header className={`nav ${scrolled ? 'nav-solid' : ''}`}>
      <Link className="nav-brand" to="/" aria-label="FlagDoctor home">
        <svg viewBox="0 0 32 32" aria-hidden="true" className="brand-mark">
          <circle cx="16" cy="16" r="13" className="brand-ring" />
          <path d="M10 16.5 14.5 21 22 11" className="brand-check" />
          <circle cx="16" cy="16" r="3" className="brand-core" />
        </svg>
        <span>FlagDoctor</span>
      </Link>

      <button
        className="nav-toggle"
        type="button"
        aria-expanded={open}
        aria-controls="nav-links"
        onClick={() => setOpen((value) => !value)}
      >
        <span />
        <span />
        <span />
        <span className="sr-only">Toggle navigation</span>
      </button>

      <nav
        id="nav-links"
        className={`nav-links ${open ? 'nav-open' : ''}`}
        aria-label="Main navigation"
      >
        <a href="#product" onClick={() => setOpen(false)}>
          Product
        </a>
        <a href="#how-it-works" onClick={() => setOpen(false)}>
          How it works
        </a>
        <a href="#diagnostics" onClick={() => setOpen(false)}>
          Diagnostics
        </a>
        <a href={LINKS.docs} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
          Docs
        </a>
        <a href={LINKS.github} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
          GitHub
        </a>
        <ThemeToggle />
        <Link className="nav-cta" to={getStartedHref(status)} onClick={() => setOpen(false)}>
          Get Started <span aria-hidden="true">↗</span>
        </Link>
      </nav>
    </header>
  );
}

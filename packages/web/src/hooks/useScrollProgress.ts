import { useEffect, useRef, useState } from 'react';

/** 0 → 1 as the tracked element moves through the viewport. */
export function useScrollProgress<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;

    const measure = (): void => {
      frame = 0;
      const rect = element.getBoundingClientRect();
      const span = rect.height + window.innerHeight;
      const raw = span > 0 ? (window.innerHeight - rect.top) / span : 0;
      const next = Math.min(1, Math.max(0, raw));
      setProgress((current) => (Math.abs(current - next) > 0.005 ? next : current));
    };
    const schedule = (): void => {
      if (frame === 0) frame = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  return { ref, progress } as const;
}

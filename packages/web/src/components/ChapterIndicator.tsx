import { useEffect, useState } from 'react';

const chapters = [
  { id: 'top', label: 'INTRO' },
  { id: 'problem', label: 'THE PROBLEM' },
  { id: 'how-it-works', label: 'THE PROCESS' },
  { id: 'diagnostics', label: 'DIAGNOSTICS' },
  { id: 'bridge', label: 'THE NETWORK' },
  { id: 'workflow', label: 'WORKFLOW' },
] as const;

export function ChapterIndicator() {
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frame = 0;
    const measure = (): void => {
      frame = 0;
      const line = window.innerHeight * 0.42;
      let current = 0;
      chapters.forEach((chapter, index) => {
        const element = document.getElementById(chapter.id);
        if (element && element.getBoundingClientRect().top <= line) current = index;
      });
      setActive(current);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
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

  return (
    <aside className="chapter-rail" aria-label="Page chapters">
      <div className="chapter-track" aria-hidden="true">
        <span style={{ height: `${Math.round(progress * 100)}%` }} />
      </div>
      <ol>
        {chapters.map((chapter, index) => (
          <li key={chapter.id} className={index === active ? 'chapter-active' : ''}>
            <a href={`#${chapter.id}`}>
              <span>0{index + 1}</span> {chapter.label}
            </a>
          </li>
        ))}
      </ol>
    </aside>
  );
}

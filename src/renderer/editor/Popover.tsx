import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * A button that opens a small panel under itself. Escape or a click elsewhere
 * closes it, and choosing something inside can close it through `close`.
 * Editor only: nothing here runs during a show.
 */
export function Popover({
  label,
  title,
  className,
  panelClassName,
  align = 'left',
  testId,
  children,
}: {
  /** What the button shows. */
  label: ReactNode;
  /** Tooltip and accessible name, when the label alone does not say enough. */
  title?: string;
  className?: string;
  panelClassName?: string;
  align?: 'left' | 'right';
  testId?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
    };
    const onDown = (e: MouseEvent): void => {
      const target = e.target as Node | null;
      if (target && box.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onDown, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onDown, true);
    };
  }, [open]);

  return (
    <div className="pop-anchor" ref={box}>
      <button
        className={`${className ?? ''}${open ? ' open' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={title}
        data-testid={testId}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </button>
      {open && (
        <div className={`popover ${align} ${panelClassName ?? ''}`} role="dialog">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

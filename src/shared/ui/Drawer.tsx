import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useExclusive } from './ui';

export default function Drawer({ id, title, icon, footer, open, onClose, children }: { id: string; title: string; icon?: ReactNode; footer?: ReactNode; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);
  const [present, setPresent] = useState(false);
  useExclusive(open, onClose);

  const restoreFocus = () => {
    if (!document.querySelector('dialog[open]') && opener.current?.isConnected) opener.current.focus();
  };
  const finishClose = () => {
    const dialog = ref.current;
    if (!dialog?.open) return;
    if (dialog.close) dialog.close();
    else { dialog.removeAttribute('open'); setPresent(false); restoreFocus(); }
  };

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    let first = 0, second = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (open) {
      setPresent(true);
      if (!dialog.open) {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
        // Paint the offscreen position before moving into view, including older Android WebViews.
        first = requestAnimationFrame(() => { second = requestAnimationFrame(() => setShown(true)); });
      } else setShown(true);
    } else {
      setShown(false);
      if (dialog.open) {
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) finishClose();
        else timer = setTimeout(finishClose, 850); // fallback if transitionend is interrupted
      }
    }
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); clearTimeout(timer); };
    // Closing depends on the controlled state; ref callbacks always address the current dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return createPortal(
    <dialog ref={ref} id={id} aria-labelledby={`${id}-title`} aria-modal="true" data-state={shown ? 'open' : 'closed'}
      className="side-drawer border-l border-line bg-panel p-0 text-ink shadow-2xl"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClose={() => { setShown(false); setPresent(false); restoreFocus(); if (open) onClose(); }}
      onTransitionEnd={event => { if (!open && event.target === event.currentTarget && event.propertyName === 'transform') finishClose(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}>
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <h2 id={`${id}-title`} className="flex items-center gap-2 font-cond text-2xl font-bold">{icon}{title}</h2>
          <button type="button" aria-label={`Close ${title === 'Notifications' ? 'notifications' : title}`} onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-chalk hover:text-ink"><X size={20} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{present && children}</div>
        {footer}
      </div>
    </dialog>, document.body,
  );
}

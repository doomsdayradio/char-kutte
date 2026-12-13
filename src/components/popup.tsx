"use client";

import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

export function Action({ hint, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { hint: string }) {
  const id = useId();
  return <span className="hint"><button {...props} aria-describedby={id}>{children}</button><span id={id} role="tooltip" className="tooltip">{hint}</span></span>;
}

export default function Popup({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const previousFocus = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog ref={ref} className="popup" aria-labelledby={id} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}>
      <header className="popup-header"><h2 id={id}>{title}</h2><button onClick={onClose} aria-label="Popup schließen">×</button></header>
      {children}
    </dialog>
  );
}

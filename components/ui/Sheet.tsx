"use client";
import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="sheet">
        <div className="sheet-handle" aria-hidden="true" />
        <header className="row">
          <h2 id={id}>{title}</h2>
          <button
            className="icon-button"
            type="button"
            aria-label="Đóng"
            onClick={onClose}
          >
            <X size={22} />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}

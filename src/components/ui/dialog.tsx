"use client";

import type { DialogHTMLAttributes, ReactNode } from "react";
import { useEffect, useRef } from "react";

type DialogProps = Omit<DialogHTMLAttributes<HTMLDialogElement>, "children"> & {
  title: string;
  children: ReactNode;
};

export function Dialog({
  open,
  onClose,
  title,
  children,
  ...props
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      className="border-border bg-card text-foreground w-[calc(100%-2rem)] max-w-lg rounded-xl border p-6 shadow-xl backdrop:bg-slate-950/40"
      {...props}
    >
      {children}
    </dialog>
  );
}

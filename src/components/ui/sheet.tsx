"use client";

import type { DialogHTMLAttributes, ReactNode } from "react";
import { useEffect, useRef } from "react";

type SheetProps = Omit<DialogHTMLAttributes<HTMLDialogElement>, "children"> & {
  title: string;
  children: ReactNode;
};

export function Sheet({
  open,
  onClose,
  title,
  children,
  ...props
}: SheetProps) {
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
      className="border-border bg-card text-foreground fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-[min(90vw,24rem)] overflow-y-auto border-l p-6 shadow-xl backdrop:bg-slate-950/40"
      {...props}
    >
      {children}
    </dialog>
  );
}

"use client";

import { useEffect, useRef } from "react";

/** Confirmation d'une suppression. Le focus et la touche Échap sont gérés par <dialog>. */
export function ConfirmDialog({
  title,
  detail,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  detail: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="confirmation-titre"
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-md border border-contour bg-feuille p-6 text-encre"
    >
      <h2 id="confirmation-titre" className="text-lg font-semibold [overflow-wrap:anywhere]">
        {title}
      </h2>
      <p className="mt-2 text-gris">{detail}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={() => ref.current?.close()} className="bouton-discret">
          Conserver
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            ref.current?.close();
          }}
          className="bouton bg-alerte text-feuille hover:bg-alerte hover:underline"
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

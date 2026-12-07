"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  titulo?: ReactNode;
  descricao?: ReactNode;
  children: ReactNode;
  /** Rodapé fixo (botões de ação). */
  rodape?: ReactNode;
  className?: string;
};

/**
 * Modal acessível baseado em <dialog>. No celular aparece como "sheet" vindo de
 * baixo; no desktop, centralizado. Fecha com Esc, clique fora ou botão X.
 */
export function Modal({ aberto, aoFechar, titulo, descricao, children, rodape, className }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (aberto && !dialog.open) dialog.showModal();
    if (!aberto && dialog.open) dialog.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onClick={(e) => {
        if (e.target === ref.current) aoFechar();
      }}
      className={cn(
        "m-0 mt-auto w-full max-w-none rounded-t-[var(--radius-cartao)] bg-superficie p-0 text-texto shadow-xl",
        "max-h-[92dvh] sm:m-auto sm:max-w-lg sm:rounded-[var(--radius-cartao)]",
        className,
      )}
    >
      {aberto && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-borda px-4 py-3">
            <div className="min-w-0">
              {titulo && <h2 className="text-lg font-semibold">{titulo}</h2>}
              {descricao && <p className="mt-0.5 text-sm text-texto-suave">{descricao}</p>}
            </div>
            <button
              type="button"
              onClick={aoFechar}
              className="-mr-1 rounded-full p-2 text-texto-suave hover:bg-superficie-2"
              aria-label="Fechar"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="overflow-y-auto px-4 py-4">{children}</div>
          {rodape && <div className="pb-safe border-t border-borda px-4 py-3">{rodape}</div>}
        </div>
      )}
    </dialog>
  );
}

/** Alias semântico: no celular o Modal já se comporta como sheet. */
export const Sheet = Modal;

import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  titulo?: ReactNode;
  descricao?: ReactNode;
  /** Ações no canto do cabeçalho (botões, links). */
  acoes?: ReactNode;
  /** Remove o padding interno (útil para listas que encostam na borda). */
  semPadding?: boolean;
};

export function Card({ titulo, descricao, acoes, semPadding, className, children, ...props }: CardProps) {
  return (
    <div
      className={cn("rounded-[var(--radius-cartao)] border border-borda bg-superficie shadow-sm", className)}
      {...props}
    >
      {(titulo || acoes) && (
        <div className="flex items-start justify-between gap-3 border-b border-borda px-4 py-3">
          <div className="min-w-0">
            {titulo && <h2 className="truncate text-base font-semibold text-texto">{titulo}</h2>}
            {descricao && <p className="mt-0.5 text-sm text-texto-suave">{descricao}</p>}
          </div>
          {acoes && <div className="flex shrink-0 items-center gap-2">{acoes}</div>}
        </div>
      )}
      <div className={cn(!semPadding && "p-4")}>{children}</div>
    </div>
  );
}

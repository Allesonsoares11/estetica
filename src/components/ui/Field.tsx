import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export const classesCampo =
  "block w-full rounded-[var(--radius-campo)] border border-borda bg-superficie px-3 h-11 text-texto " +
  "placeholder:text-texto-suave/70 focus:border-primaria focus:outline-none focus:ring-2 focus:ring-primaria/25 " +
  "disabled:bg-superficie-2 disabled:text-texto-suave aria-[invalid=true]:border-perigo";

/** Rótulo + mensagem de ajuda/erro em volta de um campo. */
export function Field({
  id,
  label,
  dica,
  erro,
  obrigatorio,
  className,
  children,
}: {
  id: string;
  label?: ReactNode;
  dica?: ReactNode;
  erro?: ReactNode;
  obrigatorio?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-texto">
          {label}
          {obrigatorio && <span className="ml-0.5 text-perigo">*</span>}
        </label>
      )}
      {children}
      {erro ? (
        <p id={`${id}-erro`} className="text-sm text-perigo">
          {erro}
        </p>
      ) : dica ? (
        <p id={`${id}-dica`} className="text-sm text-texto-suave">
          {dica}
        </p>
      ) : null}
    </div>
  );
}

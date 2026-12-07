"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Seção que no celular começa FECHADA (a tela fica curta: primeiro o resumo) e no
 * computador começa aberta. Usa <details>, então funciona mesmo sem JavaScript.
 */
export function SecaoRecolhivel({
  titulo,
  descricao,
  children,
  className,
}: {
  titulo: ReactNode;
  descricao?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current && window.matchMedia("(min-width: 1024px)").matches) ref.current.open = true;
  }, []);
  return (
    <details
      ref={ref}
      className={cn("group rounded-[var(--radius-cartao)] border border-borda bg-superficie shadow-sm", className)}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block font-titulo font-semibold text-texto">{titulo}</span>
          {descricao && <span className="block text-xs text-texto-suave">{descricao}</span>}
        </span>
        <ChevronDown
          className="size-5 shrink-0 text-texto-suave transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="border-t border-borda p-4">{children}</div>
    </details>
  );
}

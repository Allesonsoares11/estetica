import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function EmptyState({
  icone: Icone,
  titulo,
  descricao,
  acao,
  className,
}: {
  icone?: LucideIcon;
  titulo: ReactNode;
  descricao?: ReactNode;
  /** Botão/link de ação principal (ex.: "Cadastrar paciente"). */
  acao?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      {Icone && (
        <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-primaria-suave text-primaria">
          <Icone className="size-7" aria-hidden />
        </div>
      )}
      <h3 className="text-base font-semibold text-texto">{titulo}</h3>
      {descricao && <p className="mt-1 max-w-sm text-sm text-texto-suave">{descricao}</p>}
      {acao && <div className="mt-5">{acao}</div>}
    </div>
  );
}

import { ChevronRight, CircleCheck, Circle } from "lucide-react";
import Link from "next/link";
import type { PassoInicial } from "@/app/(app)/_painel/dados";
import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";

/** Checklist da clínica nova. Some sozinho quando todos os passos estiverem feitos. */
export function PrimeirosPassos({ passos }: { passos: PassoInicial[] }) {
  const feitos = passos.filter((p) => p.feito).length;
  return (
    <Card
      titulo="Primeiros passos"
      descricao={`${feitos} de ${passos.length} feitos — deixe a clínica pronta para usar`}
      className="mb-4"
      semPadding
    >
      <ol className="divide-y divide-borda">
        {passos.map((p) => (
          <li key={p.chave}>
            <Link
              href={p.href}
              className={cn(
                "flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-superficie-2",
                p.feito && "opacity-70",
              )}
            >
              {p.feito ? (
                <CircleCheck className="size-5 shrink-0 text-sucesso" aria-label="Feito" />
              ) : (
                <Circle className="size-5 shrink-0 text-texto-suave" aria-label="A fazer" />
              )}
              <span className="min-w-0 flex-1">
                <span className={cn("block font-medium text-texto", p.feito && "line-through")}>{p.titulo}</span>
                <span className="block text-xs text-texto-suave">{p.descricao}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}

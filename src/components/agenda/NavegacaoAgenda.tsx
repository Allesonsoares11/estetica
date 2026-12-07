"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { classesBotao } from "@/components/ui";
import { classesCampo } from "@/components/ui";
import { diasDaSemana } from "@/lib/agenda/regras";
import { hrefAgenda, type VisaoAgenda } from "@/lib/agenda/url";
import { cn } from "@/lib/cn";
import { adicionarDias, diaDaSemana, formatarDataISO } from "@/lib/datas";
import type { OpcaoProfissional } from "./tipos";

function tituloPeriodo(data: string, visao: VisaoAgenda, hoje: string): string {
  if (visao === "semana") {
    const dias = diasDaSemana(data);
    return `${formatarDataISO(dias[0]).slice(0, 5)} a ${formatarDataISO(dias[6]).slice(0, 5)}`;
  }
  const rel =
    data === hoje
      ? "Hoje"
      : data === adicionarDias(hoje, 1)
        ? "Amanhã"
        : data === adicionarDias(hoje, -1)
          ? "Ontem"
          : null;
  const dia = diaDaSemana(data);
  const nome = dia.charAt(0).toUpperCase() + dia.slice(1);
  return rel ? `${rel}, ${formatarDataISO(data).slice(0, 5)}` : `${nome}, ${formatarDataISO(data).slice(0, 5)}`;
}

export function NavegacaoAgenda({
  data,
  visao,
  prof,
  hoje,
  profissionais,
}: {
  data: string;
  visao: VisaoAgenda;
  prof: string | null;
  hoje: string;
  /** null = usuária é profissional e só vê a própria agenda (sem filtro). */
  profissionais: OpcaoProfissional[] | null;
}) {
  const router = useRouter();
  const [carregando, iniciar] = useTransition();
  const passo = visao === "semana" ? 7 : 1;
  const ir = (f: { data?: string; visao?: VisaoAgenda; prof?: string | null }) =>
    iniciar(() => router.push(hrefAgenda({ data, visao, prof, ...f }, hoje)));

  return (
    <div className={cn("mb-4 space-y-3", carregando && "opacity-70")} aria-busy={carregando || undefined}>
      <div className="flex items-center gap-2">
        <Link
          href={hrefAgenda({ data: adicionarDias(data, -passo), visao, prof }, hoje)}
          className={classesBotao({ variante: "secundaria", className: "w-11 shrink-0 px-0" })}
          aria-label={visao === "semana" ? "Semana anterior" : "Dia anterior"}
        >
          <ChevronLeft className="size-5" />
        </Link>
        <label className="relative flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-campo)] border border-borda bg-superficie px-3 text-center font-semibold text-texto hover:bg-superficie-2">
          <span className="truncate">{tituloPeriodo(data, visao, hoje)}</span>
          <input
            type="date"
            value={data}
            onChange={(e) => e.target.value && ir({ data: e.target.value })}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label="Escolher data"
          />
        </label>
        <Link
          href={hrefAgenda({ data: adicionarDias(data, passo), visao, prof }, hoje)}
          className={classesBotao({ variante: "secundaria", className: "w-11 shrink-0 px-0" })}
          aria-label={visao === "semana" ? "Próxima semana" : "Próximo dia"}
        >
          <ChevronRight className="size-5" />
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-[var(--radius-campo)] border border-borda bg-superficie p-1" role="tablist">
          {(["dia", "semana"] as const).map((v) => (
            <Link
              key={v}
              href={hrefAgenda({ data, visao: v, prof }, hoje)}
              role="tab"
              aria-selected={visao === v}
              className={cn(
                "flex min-h-11 items-center rounded-[calc(var(--radius-campo)-4px)] px-4 text-sm font-medium",
                visao === v ? "bg-primaria text-primaria-texto" : "text-texto-suave hover:bg-superficie-2",
              )}
            >
              {v === "dia" ? "Dia" : "Semana"}
            </Link>
          ))}
        </div>
        {data !== hoje && (
          <Link
            href={hrefAgenda({ data: hoje, visao, prof }, hoje)}
            className={classesBotao({ variante: "fantasma", tamanho: "sm" })}
          >
            Ir para hoje
          </Link>
        )}
        {profissionais && profissionais.length > 1 && (
          <select
            value={prof ?? ""}
            onChange={(e) => ir({ prof: e.target.value || null })}
            className={cn(classesCampo, "h-11 w-full flex-1 sm:w-auto sm:min-w-56")}
            aria-label="Filtrar por profissional"
          >
            <option value="">Todas as profissionais</option>
            {profissionais.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

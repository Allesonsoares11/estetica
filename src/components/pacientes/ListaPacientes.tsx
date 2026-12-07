"use client";

import { Cake, ChevronRight, Search, UserPlus, Users, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { Badge, classesBotao, EmptyState } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatarData } from "@/lib/datas";
import { diasAteAniversario, rotuloAniversario } from "@/lib/pacientes/aniversario";
import { casaBusca, chaveBusca } from "@/lib/pacientes/busca";
import { formatarTelefone } from "@/lib/whatsapp";

export type ItemListaPaciente = {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  data_nascimento: string | null;
  ativo: boolean;
  ultima_visita: string | null;
  proxima_visita: string | null;
};

/** Quantos itens renderizar de uma vez (a busca filtra a lista inteira). */
const LIMITE_EXIBICAO = 150;

export function ListaPacientes({
  pacientes,
  hoje,
  podeEditar,
}: {
  pacientes: ItemListaPaciente[];
  hoje: string;
  podeEditar: boolean;
}) {
  const [termo, setTermo] = useState("");
  const [mostrar, setMostrar] = useState<"ativas" | "inativas">("ativas");
  const [limite, setLimite] = useState(LIMITE_EXIBICAO);
  const termoAdiado = useDeferredValue(termo);

  const indexadas = useMemo(
    () =>
      pacientes.map((p) => ({
        p,
        chave: chaveBusca(p),
        diasAniv: diasAteAniversario(p.data_nascimento, hoje),
      })),
    [pacientes, hoje],
  );

  const totalAtivas = useMemo(() => pacientes.filter((p) => p.ativo).length, [pacientes]);
  const totalInativas = pacientes.length - totalAtivas;

  const filtradas = useMemo(
    () => indexadas.filter((i) => (mostrar === "ativas" ? i.p.ativo : !i.p.ativo) && casaBusca(i.chave, termoAdiado)),
    [indexadas, mostrar, termoAdiado],
  );

  const aniversariantes = useMemo(
    () => indexadas.filter((i) => i.p.ativo && i.diasAniv !== null && i.diasAniv <= 7).length,
    [indexadas],
  );

  if (pacientes.length === 0) {
    return (
      <EmptyState
        icone={Users}
        titulo="Nenhuma paciente cadastrada ainda"
        descricao={
          podeEditar
            ? "Cadastre sua primeira paciente ou importe a lista que você já tem em uma planilha."
            : "Quando a recepção ou a dona cadastrarem pacientes, elas aparecem aqui."
        }
        acao={
          podeEditar ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link href="/pacientes/nova" className={classesBotao({ tamanho: "lg" })}>
                <UserPlus className="size-5" aria-hidden /> Nova paciente
              </Link>
              <Link href="/pacientes/importar" className={classesBotao({ tamanho: "lg", variante: "secundaria" })}>
                Importar planilha
              </Link>
            </div>
          ) : undefined
        }
      />
    );
  }

  const visiveis = filtradas.slice(0, limite);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-texto-suave"
          aria-hidden
        />
        <input
          type="search"
          value={termo}
          onChange={(e) => {
            setTermo(e.target.value);
            setLimite(LIMITE_EXIBICAO);
          }}
          placeholder="Buscar por nome ou telefone"
          aria-label="Buscar paciente por nome ou telefone"
          autoComplete="off"
          className="block h-12 w-full rounded-[var(--radius-campo)] border border-borda bg-superficie pr-11 pl-10 text-base text-texto placeholder:text-texto-suave/70 focus:border-primaria focus:ring-2 focus:ring-primaria/25 focus:outline-none"
        />
        {termo && (
          <button
            type="button"
            onClick={() => setTermo("")}
            className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-texto-suave hover:bg-superficie-2"
            aria-label="Limpar busca"
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Filtrar pacientes" className="inline-flex rounded-full bg-superficie-2 p-1">
          {(
            [
              ["ativas", `Ativas (${totalAtivas})`],
              ["inativas", `Inativas (${totalInativas})`],
            ] as const
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              role="tab"
              aria-selected={mostrar === valor}
              onClick={() => {
                setMostrar(valor);
                setLimite(LIMITE_EXIBICAO);
              }}
              className={cn(
                "h-10 rounded-full px-4 text-sm font-medium transition-colors",
                mostrar === valor ? "bg-superficie text-texto shadow-sm" : "text-texto-suave hover:text-texto",
              )}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <p className="text-sm text-texto-suave" aria-live="polite">
          {filtradas.length === 1 ? "1 paciente" : `${filtradas.length} pacientes`}
          {termoAdiado.trim() ? (filtradas.length === 1 ? " encontrada" : " encontradas") : ""}
        </p>
      </div>

      {aniversariantes > 0 && mostrar === "ativas" && !termoAdiado.trim() && (
        <p className="flex items-center gap-2 rounded-[var(--radius-campo)] bg-primaria-suave px-3 py-2 text-sm text-primaria-hover">
          <Cake className="size-4 shrink-0" aria-hidden />
          {aniversariantes === 1
            ? "1 paciente faz aniversário nos próximos 7 dias."
            : `${aniversariantes} pacientes fazem aniversário nos próximos 7 dias.`}
        </p>
      )}

      {filtradas.length === 0 ? (
        <EmptyState
          icone={Search}
          titulo={termoAdiado.trim() ? "Nenhuma paciente encontrada" : "Nenhuma paciente inativa"}
          descricao={
            termoAdiado.trim()
              ? "Confira a grafia ou busque pelo telefone (só os números já bastam)."
              : "Pacientes desativadas aparecem aqui e podem ser reativadas a qualquer momento."
          }
          acao={
            podeEditar && termoAdiado.trim() ? (
              <Link href="/pacientes/nova" className={classesBotao({ tamanho: "lg" })}>
                <UserPlus className="size-5" aria-hidden /> Cadastrar nova paciente
              </Link>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y divide-borda overflow-hidden rounded-[var(--radius-cartao)] border border-borda bg-superficie">
          {visiveis.map(({ p, diasAniv }) => {
            const aniversario = p.ativo ? rotuloAniversario(diasAniv) : null;
            return (
              <li key={p.id}>
                <Link
                  href={`/pacientes/${p.id}`}
                  className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-superficie-2 focus-visible:bg-superficie-2 focus-visible:outline-none"
                >
                  <div
                    aria-hidden
                    className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primaria-suave text-sm font-semibold text-primaria-hover"
                  >
                    {iniciais(p.nome)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate font-medium text-texto">{p.nome}</span>
                      {aniversario && (
                        <Badge tom="primaria">
                          <Cake className="size-3" aria-hidden /> {aniversario}
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-sm text-texto-suave">
                      {p.telefone ? formatarTelefone(p.telefone) : "Sem telefone"}
                    </p>
                    <p className="truncate text-xs text-texto-suave">
                      {p.proxima_visita ? (
                        <span className="font-medium text-info">Próxima: {formatarData(p.proxima_visita)}</span>
                      ) : p.ultima_visita ? (
                        <>Última visita: {formatarData(p.ultima_visita)}</>
                      ) : (
                        "Ainda sem atendimentos"
                      )}
                      {p.proxima_visita && p.ultima_visita && <> · Última: {formatarData(p.ultima_visita)}</>}
                    </p>
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-texto-suave" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {filtradas.length > visiveis.length && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setLimite((l) => l + LIMITE_EXIBICAO)}
            className={classesBotao({ variante: "secundaria", tamanho: "lg" })}
          >
            Mostrar mais ({filtradas.length - visiveis.length} restantes)
          </button>
        </div>
      )}
    </div>
  );
}

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (primeira + ultima).toUpperCase();
}

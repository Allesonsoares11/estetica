"use client";

import { CheckCircle2, PartyPopper } from "lucide-react";
import { useState, useTransition } from "react";
import { desfazerLembrete, marcarLembrete } from "@/app/(app)/lembretes/actions";
import { Badge, EmptyState } from "@/components/ui";
import { agruparPorData, agruparPorTipo, descreverDia, diaMes } from "@/lib/lembretes/motivo";
import { ROTULO_TIPO_LEMBRETE } from "@/lib/rotulos";
import { CartaoLembrete } from "./CartaoLembrete";
import type { ItemLembreteView } from "./tipos";

type Resolvido = { item: ItemLembreteView; status: "feito" | "ignorado" };

const TITULO_GRUPO: Record<ItemLembreteView["tipo"], string> = {
  confirmacao: "Confirmar horário",
  retorno: "Hora do retorno",
  feedback: "Pedir feedback",
  aniversario: "Aniversariantes",
  inativa: "Sumidas — chamar de volta",
};

export function ListaLembretes({
  itens,
  modo,
  hoje,
  podeEditar,
}: {
  itens: ItemLembreteView[];
  modo: "hoje" | "proximos";
  hoje: string;
  podeEditar: boolean;
}) {
  const [resolvidos, setResolvidos] = useState<Resolvido[]>([]);
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  const idsResolvidos = new Set(resolvidos.map((r) => r.item.id));
  const visiveis = itens.filter((i) => !idsResolvidos.has(i.id));

  function resolver(item: ItemLembreteView, status: "feito" | "ignorado") {
    setErro(null);
    setOcupadoId(item.id);
    iniciar(async () => {
      try {
        const r = await marcarLembrete(item.id, status);
        if (r.ok) setResolvidos((atual) => [{ item, status }, ...atual]);
        else setErro(r.erro);
      } catch {
        setErro("Não foi possível salvar. Verifique sua conexão e tente novamente.");
      } finally {
        setOcupadoId(null);
      }
    });
  }

  function desfazer(id: string) {
    setErro(null);
    iniciar(async () => {
      try {
        const r = await desfazerLembrete(id);
        if (r.ok) setResolvidos((atual) => atual.filter((x) => x.item.id !== id));
        else setErro(r.erro);
      } catch {
        setErro("Não foi possível desfazer. Tente novamente.");
      }
    });
  }

  const cartao = (item: ItemLembreteView, mostrarTipo: boolean) => (
    <CartaoLembrete
      key={item.id}
      item={item}
      podeEditar={podeEditar}
      mostrarTipo={mostrarTipo}
      ocupado={ocupadoId === item.id}
      aoResolver={(status) => resolver(item, status)}
    />
  );

  return (
    <div className="space-y-6">
      {erro && (
        <p role="alert" className="rounded-[var(--radius-campo)] bg-perigo-suave p-3 text-sm text-perigo">
          {erro}
        </p>
      )}

      {visiveis.length === 0 ? (
        modo === "hoje" ? (
          <EmptyState
            icone={PartyPopper}
            titulo="Tudo em dia!"
            descricao="Ninguém para chamar hoje. Confira a aba “Próximos 7 dias” para se adiantar."
          />
        ) : (
          <EmptyState
            icone={CheckCircle2}
            titulo="Nada para os próximos 7 dias"
            descricao="Os lembretes aparecem aqui conforme os atendimentos são agendados e realizados."
          />
        )
      ) : modo === "hoje" ? (
        agruparPorTipo(visiveis).map((g) => {
          const atrasados = g.itens.filter((i) => i.atraso).length;
          return (
            <section key={g.tipo} aria-labelledby={`grupo-${g.tipo}`}>
              <h2 id={`grupo-${g.tipo}`} className="mb-2 flex items-center gap-2 text-base font-semibold text-texto">
                {TITULO_GRUPO[g.tipo]}
                <Badge tom="primaria">{g.itens.length}</Badge>
                {atrasados > 0 && (
                  <Badge tom="alerta">
                    {atrasados} atrasado{atrasados > 1 ? "s" : ""}
                  </Badge>
                )}
              </h2>
              <ul className="space-y-3">{g.itens.map((i) => cartao(i, false))}</ul>
            </section>
          );
        })
      ) : (
        agruparPorData(visiveis).map((g) => {
          const dia = descreverDia(g.data, hoje);
          return (
            <section key={g.data} aria-labelledby={`dia-${g.data}`}>
              <h2 id={`dia-${g.data}`} className="mb-2 flex items-center gap-2 text-base font-semibold text-texto">
                <span className="inline-block first-letter:uppercase">
                  {dia.includes("/") ? dia : `${dia} (${diaMes(g.data)})`}
                </span>
                <Badge tom="primaria">{g.itens.length}</Badge>
              </h2>
              <ul className="space-y-3">{g.itens.map((i) => cartao(i, true))}</ul>
            </section>
          );
        })
      )}

      {resolvidos.length > 0 && (
        <section aria-label="Resolvidos agora" className="space-y-2">
          <h2 className="text-sm font-medium text-texto-suave">Resolvidos agora</h2>
          <ul className="divide-y divide-borda rounded-[var(--radius-cartao)] border border-borda bg-superficie">
            {resolvidos.map(({ item, status }) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 truncate">
                  <span className="font-medium text-texto">{item.nomePaciente}</span>{" "}
                  <span className="text-texto-suave">
                    · {ROTULO_TIPO_LEMBRETE[item.tipo]} · {status === "feito" ? "feito" : "ignorado"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => desfazer(item.id)}
                  className="-my-1 min-h-11 shrink-0 rounded-[var(--radius-campo)] px-3 font-medium text-primaria hover:bg-superficie-2"
                >
                  Desfazer
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

import { ArrowLeft, CircleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Margem, Valor } from "@/components/financeiro/basicos";
import { Badge, Card, PageHeader, classesBotao } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { formatarDataHora, formatarDataISO, nomeDoMes } from "@/lib/datas";
import { comUsuario } from "@/lib/db";
import { carregarAtendimento, carregarMesDoAtendimento } from "@/lib/financeiro/dados";
import { calcularLucroAtendimento, lucroDoAtendimentoNoMes, mesDoInstante } from "@/lib/financeiro/lucro";
import { formatBRL } from "@/lib/money";
import {
  ROTULO_FORMA_PAGAMENTO,
  ROTULO_STATUS_ATENDIMENTO,
  ROTULO_TIPO_CUSTO,
  ROTULO_TIPO_RECEBIMENTO,
  TOM_STATUS_ATENDIMENTO,
} from "@/lib/rotulos";

export const metadata: Metadata = { title: "Lucro do atendimento" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Linha({
  rotulo,
  valor,
  dica,
  sinal,
  forte,
}: {
  rotulo: ReactNode;
  valor: number;
  dica?: ReactNode;
  sinal?: boolean;
  forte?: boolean;
}) {
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className={forte ? "font-semibold" : "text-sm"}>{rotulo}</p>
        {dica && <p className="text-xs text-texto-suave">{dica}</p>}
      </div>
      <Valor centavos={valor} sinal={sinal} className={forte ? "text-lg font-semibold" : "text-sm"} />
    </li>
  );
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await exigirPapelPagina(["dona"]);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const at = await comUsuario(ctx.usuario.id, (db) => carregarAtendimento(db, ctx.clinica.id, id));
  if (!at) notFound();

  const mes = mesDoInstante(at.inicio);
  const contexto = await comUsuario(ctx.usuario.id, (db) => carregarMesDoAtendimento(db, ctx.clinica.id, mes));
  const realizado = at.status === "realizado";
  const { lucro: doMes, resumo } = lucroDoAtendimentoNoMes(id, {
    atendimentos: contexto.atendimentos,
    despesas: contexto.despesas,
    capacidadeMinutos: contexto.capacidadeMinutos,
  });
  const l = doMes ?? calcularLucroAtendimento(at);
  const custos = at.linha.custos_atendimento;
  const recebimentos = [...at.linha.recebimentos].sort((a, b) => a.recebido_em.localeCompare(b.recebido_em));

  return (
    <>
      <Link
        href={`/financeiro?mes=${mes}`}
        className={classesBotao({ variante: "fantasma", tamanho: "sm", className: "-ml-3 mb-2" })}
      >
        <ArrowLeft className="size-4" /> Financeiro de {nomeDoMes(mes)}
      </Link>
      <PageHeader
        titulo={at.procedimento?.nome ?? "Atendimento"}
        descricao={`${formatarDataHora(at.inicio)} · ${at.paciente?.nome ?? ""} · ${at.profissional?.nome ?? ""}`}
        acoes={<Badge tom={TOM_STATUS_ATENDIMENTO[at.status]}>{ROTULO_STATUS_ATENDIMENTO[at.status]}</Badge>}
      />

      {!realizado && (
        <p className="mb-4 flex gap-2 rounded-[var(--radius-campo)] bg-info-suave p-3 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
          Este atendimento ainda não está como realizado, então não entra no lucro do mês. Insumos e comissão são
          lançados automaticamente quando ele for marcado como realizado.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card titulo="Conta do atendimento" descricao="Do valor fechado ao lucro, linha a linha">
          {!realizado ? (
            <>
              <ul className="divide-y divide-borda">
                <Linha rotulo="Valor fechado" valor={l.receita} forte />
              </ul>
              <p className="mt-3 text-sm text-texto-suave">
                O lucro aparece aqui quando o atendimento for marcado como realizado.
              </p>
            </>
          ) : (
            <>
              <ul className="divide-y divide-borda">
                <Linha rotulo="Valor fechado" valor={l.receita} forte />
                {custos
                  .filter((c) => c.tipo === "insumo")
                  .map((c) => (
                    <Linha
                      key={c.id}
                      rotulo={`Insumo: ${c.descricao ?? "sem descrição"}`}
                      valor={c.valor_centavos}
                      sinal
                    />
                  ))}
                {realizado && l.insumos === 0 && (
                  <Linha rotulo="Insumos" valor={0} dica="Sem ficha técnica cadastrada" sinal />
                )}
                {custos
                  .filter((c) => c.tipo === "comissao")
                  .map((c) => (
                    <Linha key={c.id} rotulo={c.descricao ?? "Comissão"} valor={c.valor_centavos} sinal />
                  ))}
                {realizado && l.comissao === 0 && (
                  <Linha rotulo="Comissão" valor={0} dica="Sem comissão para esta profissional" sinal />
                )}
                {recebimentos.map((r) => (
                  <Linha
                    key={r.id}
                    rotulo={`Taxa ${ROTULO_FORMA_PAGAMENTO[r.forma].toLowerCase()}${r.parcelas > 1 ? ` ${r.parcelas}x` : ""}`}
                    dica={`Sobre ${formatBRL(r.valor_centavos)} recebidos em ${formatarDataISO(r.recebido_em)}`}
                    valor={r.taxa_valor_centavos}
                    sinal
                  />
                ))}
                {custos
                  .filter((c) => c.tipo === "taxa" || c.tipo === "outro")
                  .map((c) => (
                    <Linha
                      key={c.id}
                      rotulo={`${ROTULO_TIPO_CUSTO[c.tipo]}: ${c.descricao ?? ""}`}
                      valor={c.valor_centavos}
                      sinal
                    />
                  ))}
                {custos
                  .filter((c) => c.tipo === "imposto")
                  .map((c) => (
                    <Linha
                      key={c.id}
                      rotulo={c.descricao ?? "Imposto"}
                      dica="Alíquota do dia em que o atendimento foi realizado"
                      valor={c.valor_centavos}
                      sinal
                    />
                  ))}
                {l.imposto === 0 && <Linha rotulo="Imposto" valor={0} dica="Sem alíquota cadastrada no dia" sinal />}
                <Linha
                  rotulo="Lucro do atendimento (antes dos custos fixos)"
                  valor={l.lucro}
                  forte
                  dica={
                    <>
                      Margem <Margem bp={l.margemBp} />
                    </>
                  }
                />
              </ul>
              <div className="mt-3 rounded-[var(--radius-campo)] bg-superficie-2 p-3 text-sm">
                {l.rateioEstimado !== null ? (
                  <>
                    <p>
                      Parte dos custos fixos: <strong className="tabular-nums">{formatBRL(l.rateioEstimado)}</strong> —
                      estimativa
                    </p>
                    <p className="mt-1 text-xs text-texto-suave">
                      {formatBRL(resumo.custosFixos)} de custos fixos do mês ÷ capacidade da agenda (
                      {Math.round((resumo.capacidadeMinutos ?? 0) / 60)} h) × {l.minutos} min deste atendimento. O lucro
                      do mês desconta os custos fixos exatos, uma vez só.
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-texto-suave">
                    Para ver quanto dos custos fixos este atendimento carrega,{" "}
                    <Link href="/configuracoes/clinica" className="font-medium text-primaria underline">
                      cadastre o horário de funcionamento
                    </Link>
                    .
                  </p>
                )}
              </div>
              {l.taxaParcial && (
                <p className="mt-3 text-xs text-texto-suave">
                  Ainda falta receber parte do valor: se for pago no cartão, a taxa vai diminuir um pouco este lucro.
                </p>
              )}
            </>
          )}
        </Card>

        <Card titulo="Pagamentos" semPadding>
          {recebimentos.length === 0 ? (
            <p className="p-4 text-sm text-texto-suave">Nenhum pagamento registrado.</p>
          ) : (
            <ul className="divide-y divide-borda">
              {recebimentos.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                  <div>
                    <p className="font-medium">
                      {ROTULO_TIPO_RECEBIMENTO[r.tipo]} · {ROTULO_FORMA_PAGAMENTO[r.forma]}
                      {r.parcelas > 1 ? ` ${r.parcelas}x` : ""}
                    </p>
                    <p className="text-xs text-texto-suave">{formatarDataISO(r.recebido_em)}</p>
                  </div>
                  <div className="text-right">
                    <Valor centavos={r.valor_centavos} />
                    {r.taxa_valor_centavos > 0 && (
                      <p className="text-xs text-texto-suave">taxa {formatBRL(r.taxa_valor_centavos)}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <dl className="grid grid-cols-2 gap-y-1 border-t border-borda px-4 py-3 text-sm">
            <dt className="text-texto-suave">Já recebido</dt>
            <dd className="text-right">
              <Valor centavos={l.recebido} />
            </dd>
            <dt className="text-texto-suave">Ainda vão te pagar</dt>
            <dd className={l.aReceber > 0 ? "text-right font-semibold text-alerta" : "text-right"}>
              <Valor centavos={l.aReceber} />
            </dd>
          </dl>
        </Card>
      </div>
    </>
  );
}

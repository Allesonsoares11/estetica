import { CircleAlert, Info } from "lucide-react";
import Link from "next/link";
import type { ResumoCaixa, ResumoCompetencia } from "@/lib/financeiro/lucro";
import { formatBRL, formatPercentual } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Valor } from "./basicos";

function BarraH({ valor, max, className }: { valor: number; max: number; className: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (Math.abs(valor) / max) * 100)) : 0;
  return (
    <div className="h-2.5 w-full rounded-full bg-superficie-2">
      <div className={cn("h-full rounded-full", className)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * Deixa VISÍVEL a diferença entre o lucro do mês (competência) e o dinheiro que
 * de fato sobrou no caixa. Explica de onde vem a diferença.
 */
export function LucroVersusCaixa({
  competencia,
  caixa,
}: {
  competencia: Pick<
    ResumoCompetencia,
    "lucro" | "aReceber" | "receita" | "fixosEmAberto" | "insumos" | "comissoes" | "imposto" | "outros"
  >;
  caixa: Pick<
    ResumoCaixa,
    "saldo" | "adiantamentos" | "avulsos" | "liquido" | "saidas" | "saidasContas" | "comprasInsumos" | "comissoesPagas"
  >;
}) {
  const max = Math.max(Math.abs(competencia.lucro), Math.abs(caixa.saldo), 1);
  const diferenca = competencia.lucro - caixa.saldo;
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium">Lucro do mês</span>
          <Valor centavos={competencia.lucro} className="font-semibold" />
        </div>
        <BarraH valor={competencia.lucro} max={max} className={competencia.lucro < 0 ? "bg-perigo" : "bg-primaria"} />
        <p className="text-xs text-texto-suave">
          O que os atendimentos realizados no mês deram de lucro, já pagos ou não, menos as contas fixas do mês.
        </p>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium">Sobrou no caixa</span>
          <Valor centavos={caixa.saldo} className="font-semibold" />
        </div>
        <BarraH valor={caixa.saldo} max={max} className={caixa.saldo < 0 ? "bg-perigo" : "bg-sucesso"} />
        <p className="text-xs text-texto-suave">
          Dinheiro que entrou no mês ({formatBRL(caixa.liquido)} já sem taxas) menos o que saiu (
          {formatBRL(caixa.saidas)}: contas, compras de insumos e comissões pagas).
        </p>
      </div>
      {diferenca !== 0 && (
        <div
          className={cn(
            "flex gap-2 rounded-[var(--radius-campo)] p-3 text-sm text-texto",
            diferenca > 0 ? "bg-alerta-suave" : "bg-info-suave",
          )}
        >
          {diferenca > 0 ? (
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-alerta" aria-hidden />
          ) : (
            <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
          )}
          <div className="space-y-1.5">
            <p>
              {diferenca > 0 ? (
                <>
                  O lucro está <strong>{formatBRL(diferenca)} acima</strong> do que sobrou no caixa. Lucro só vira
                  dinheiro quando a paciente paga.
                </>
              ) : (
                <>
                  O caixa está <strong>{formatBRL(-diferenca)} acima</strong> do lucro: tem custo do mês que ainda não
                  saiu do caixa.
                </>
              )}
            </p>
            <ul className="list-disc space-y-0.5 pl-4 text-xs">
              {competencia.aReceber > 0 && (
                <li>
                  Ainda vão te pagar {formatBRL(competencia.aReceber)} dos atendimentos deste mês (conta no lucro, não
                  no caixa).
                </li>
              )}
              {competencia.fixosEmAberto > 0 && (
                <li>
                  {formatBRL(competencia.fixosEmAberto)} de contas do mês ainda não pagas (conta no lucro, ainda não
                  saiu do caixa).
                </li>
              )}
              {competencia.insumos + competencia.comissoes > 0 && (
                <li>
                  Insumos usados ({formatBRL(competencia.insumos)}) e comissões geradas (
                  {formatBRL(competencia.comissoes)}) contam no lucro; no caixa entram as compras (
                  {formatBRL(caixa.comprasInsumos)}) e os pagamentos de comissão ({formatBRL(caixa.comissoesPagas)})
                  registrados no mês.
                </li>
              )}
              {competencia.imposto > 0 && (
                <li>
                  {formatBRL(competencia.imposto)} de imposto: desconta do lucro, mas só sai do caixa quando você paga.
                </li>
              )}
              {caixa.adiantamentos > 0 && (
                <li>
                  {formatBRL(caixa.adiantamentos)} de sinais de atendimentos que ainda vão acontecer (já estão no
                  caixa).
                </li>
              )}
              {caixa.avulsos > 0 && (
                <li>{formatBRL(caixa.avulsos)} de vendas sem atendimento (ex.: produtos) entraram no caixa.</li>
              )}
              <li>Pagamentos de atendimentos de outros meses e contas de outros meses também mexem no caixa.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

/** Do faturamento ao lucro do mês, linha a linha. */
export function QuebraCustos({ c }: { c: ResumoCompetencia }) {
  const linhas: Array<{ rotulo: string; valor: number }> = [
    { rotulo: "Insumos (produtos usados)", valor: c.insumos },
    { rotulo: "Comissões", valor: c.comissoes },
    { rotulo: "Taxas de cartão/maquininha", valor: c.taxas },
    { rotulo: "Imposto (gravado em cada atendimento)", valor: c.imposto },
    ...(c.outros > 0 ? [{ rotulo: "Outros custos dos atendimentos", valor: c.outros }] : []),
  ];
  const base = Math.max(c.receita, 1);
  const pct = (v: number) =>
    c.receita > 0 ? (
      <span className="text-xs tabular-nums text-texto-suave">{formatPercentual(Math.round((v * 10000) / base))}</span>
    ) : null;
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 border-b border-borda pb-2">
        <span className="font-medium">Faturamento</span>
        <Valor centavos={c.receita} className="font-semibold" />
      </div>
      <ul className="space-y-3">
        {linhas.map((l) => (
          <li key={l.rotulo} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span>{l.rotulo}</span>
              <span className="flex items-baseline gap-2">
                {pct(l.valor)}
                <Valor centavos={l.valor} sinal className="text-texto" />
              </span>
            </div>
            <BarraH valor={l.valor} max={base} className="bg-texto-suave/50" />
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between gap-3 border-t border-borda pt-2 text-sm">
        <span className="font-medium">Lucro dos atendimentos (antes dos custos fixos)</span>
        <Valor centavos={c.lucroAntesFixos} className="font-semibold" />
      </div>
      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span>Custos fixos (despesas do mês)</span>
          <span className="flex items-baseline gap-2">
            {pct(c.custosFixos)}
            <Valor centavos={c.custosFixos} sinal className="text-texto" />
          </span>
        </div>
        <BarraH valor={c.custosFixos} max={base} className="bg-texto-suave/50" />
      </div>
      <div className="flex items-baseline justify-between gap-3 border-t border-borda pt-2">
        <span className="font-medium">Lucro do mês</span>
        <Valor centavos={c.lucro} className="text-lg font-semibold" />
      </div>
    </div>
  );
}

/** Informação secundária sobre a estimativa de custos fixos (capacidade da agenda). */
export function InfoCapacidade({ c }: { c: ResumoCompetencia }) {
  if (c.capacidadeMinutos === null || c.custoFixoPorHora === null) {
    return (
      <p className="text-xs text-texto-suave">
        Quer ver quanto dos custos fixos cada atendimento carrega?{" "}
        <Link
          href="/configuracoes/clinica"
          className="inline-flex min-h-11 items-center font-medium text-primaria underline"
        >
          Cadastre o horário de funcionamento
        </Link>
        .
      </p>
    );
  }
  const horas = Math.round(c.capacidadeMinutos / 60);
  return (
    <p className="text-xs text-texto-suave">
      Estimativa: cada hora de agenda disponível custa {formatBRL(c.custoFixoPorHora)} de custos fixos ({horas} horas de
      agenda no mês, somando as profissionais). Ocupação da agenda: {formatPercentual(c.ocupacaoBp ?? 0)}.
    </p>
  );
}

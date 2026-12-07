import { ArrowRight, Hourglass, PiggyBank, TrendingUp } from "lucide-react";
import Link from "next/link";
import { Numero } from "@/components/financeiro/basicos";
import { classesBotao } from "@/components/ui";
import { nomeDoMesTitulo } from "@/lib/datas";
import type { AReceber, ResumoCaixa, ResumoCompetencia } from "@/lib/financeiro/lucro";
import { formatBRL } from "@/lib/money";

/** Números do mês para a dona: lucro do mês, caixa e "ainda vão te pagar" (mesma conta do Financeiro). */
export function NumerosDoMes({
  mes,
  competencia,
  caixa,
  aReceber,
}: {
  mes: string;
  competencia: ResumoCompetencia;
  caixa: ResumoCaixa;
  aReceber: AReceber;
}) {
  return (
    <section aria-labelledby="titulo-mes" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="titulo-mes" className="font-titulo text-lg font-semibold">
          {nomeDoMesTitulo(mes)}
        </h2>
        <Link
          href="/financeiro"
          className={classesBotao({ variante: "fantasma", tamanho: "sm", className: "min-h-11" })}
        >
          Financeiro <ArrowRight className="size-4" />
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Numero
          titulo="Lucro do mês"
          icone={<TrendingUp className="size-4" aria-hidden />}
          valor={competencia.lucro}
          tom="primaria"
          explicacao={`Faturou ${formatBRL(competencia.receita)} em ${competencia.quantidade} ${
            competencia.quantidade === 1 ? "atendimento" : "atendimentos"
          }, já descontados custos e contas fixas`}
        />
        <Numero
          titulo="Sobrou no caixa"
          icone={<PiggyBank className="size-4" aria-hidden />}
          valor={caixa.saldo}
          tom="sucesso"
          explicacao={`Entrou ${formatBRL(caixa.liquido)} (sem taxas) e saiu ${formatBRL(caixa.saidas)}`}
        />
        <Numero
          titulo="Ainda vão te pagar (total)"
          icone={<Hourglass className="size-4" aria-hidden />}
          valor={aReceber.total}
          tom="alerta"
          explicacao={
            aReceber.quantidade === 0
              ? "Nenhum atendimento em aberto"
              : `Deste mês: ${formatBRL(aReceber.doMes)} · ${aReceber.quantidade} ${
                  aReceber.quantidade === 1 ? "atendimento realizado" : "atendimentos realizados"
                } sem pagamento completo`
          }
        />
      </div>
      <p className="text-sm text-texto-suave">
        Lucro não é dinheiro no bolso: parte dele ainda vai entrar.{" "}
        <Link href="/financeiro" className="inline-flex min-h-11 items-center font-medium text-primaria underline">
          Entenda a diferença
        </Link>
      </p>
    </section>
  );
}

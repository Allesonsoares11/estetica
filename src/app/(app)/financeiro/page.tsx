// MÓDULO: Financeiro — implementado pelo agente Financeiro/Painel
import { ChevronRight, Hourglass, PiggyBank, TrendingUp, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AbasFinanceiro, Margem, Numero, SeletorMes, Valor } from "@/components/financeiro/basicos";
import { GraficoMensal } from "@/components/financeiro/GraficoMensal";
import { InfoCapacidade, LucroVersusCaixa, QuebraCustos } from "@/components/financeiro/resumo";
import { SecaoRecolhivel } from "@/components/financeiro/SecaoRecolhivel";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { formatarData, nomeDoMesTitulo } from "@/lib/datas";
import { carregarFinanceiroDoMes } from "@/lib/financeiro/dados";
import { rankingPor, type LinhaRanking } from "@/lib/financeiro/lucro";
import { lerMes } from "@/lib/financeiro/meses";
import { formatBRL } from "@/lib/money";

export const metadata: Metadata = { title: "Financeiro" };

function Ranking({ titulo, linhas }: { titulo: string; linhas: LinhaRanking[] }) {
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-texto">{titulo}</h3>
      {linhas.length === 0 ? (
        <p className="py-2 text-sm text-texto-suave">Sem atendimentos realizados no mês.</p>
      ) : (
        <ul className="divide-y divide-borda">
          {linhas.map((l, i) => (
            <li key={l.id} className="flex items-center gap-3 py-3">
              <span className="w-5 text-sm tabular-nums text-texto-suave">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{l.nome}</p>
                <p className="text-xs text-texto-suave">
                  {l.quantidade} {l.quantidade === 1 ? "atendimento" : "atendimentos"} · faturou {formatBRL(l.receita)}
                </p>
              </div>
              <div className="text-right">
                <Valor centavos={l.lucro} className="text-sm font-semibold" />
                <p className="text-xs text-texto-suave">
                  margem <Margem bp={l.margemBp} />
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ mes?: string | string[] }> }) {
  const ctx = await exigirPapelPagina(["dona"]);
  const mes = lerMes((await searchParams).mes);
  const {
    competencia: c,
    caixa,
    serie,
    atendimentosDoMes,
    aReceber,
  } = await carregarFinanceiroDoMes(ctx.usuario.id, ctx.clinica.id, mes);
  const porId = new Map(atendimentosDoMes.map((a) => [a.id, a]));

  return (
    <>
      <PageHeader
        titulo="Financeiro"
        descricao="Quanto você lucrou de verdade e quanto dinheiro entrou."
        acoes={<SeletorMes mes={mes} caminho="/financeiro" />}
      />
      <AbasFinanceiro ativa="/financeiro" mes={mes} />

      {/* Resumo: 3 números principais (no celular, é o que aparece primeiro) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Numero
          titulo="Lucro do mês"
          icone={<TrendingUp className="size-4" aria-hidden />}
          valor={c.lucro}
          tom="primaria"
          explicacao={
            <>
              Faturou {formatBRL(c.receita)} em {c.quantidade} {c.quantidade === 1 ? "atendimento" : "atendimentos"} ·
              margem <Margem bp={c.margemBp} />
            </>
          }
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
          explicacao={`Deste mês: ${formatBRL(aReceber.doMes)} · de todos os meses: ${aReceber.quantidade} ${
            aReceber.quantidade === 1 ? "atendimento" : "atendimentos"
          } em aberto`}
        />
      </div>

      <div className="mt-4 space-y-3">
        <SecaoRecolhivel titulo="Para onde foi o faturamento" descricao="Do faturamento ao lucro do mês">
          <QuebraCustos c={c} />
          <div className="mt-3">
            <InfoCapacidade c={c} />
          </div>
        </SecaoRecolhivel>

        <SecaoRecolhivel titulo="Lucro x dinheiro no caixa" descricao={nomeDoMesTitulo(mes)}>
          <LucroVersusCaixa competencia={c} caixa={caixa} />
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-borda pt-3 text-sm">
            <dt className="text-texto-suave">Entrou (bruto)</dt>
            <dd className="text-right">
              <Valor centavos={caixa.entradas} />
            </dd>
            <dt className="text-texto-suave">Taxas descontadas</dt>
            <dd className="text-right">
              <Valor centavos={caixa.taxas} sinal />
            </dd>
            <dt className="text-texto-suave">Contas pagas</dt>
            <dd className="text-right">
              <Valor centavos={caixa.saidasContas} sinal />
            </dd>
            <dt className="text-texto-suave">Compras de insumos</dt>
            <dd className="text-right">
              <Valor centavos={caixa.comprasInsumos} sinal />
            </dd>
            <dt className="text-texto-suave">Comissões pagas</dt>
            <dd className="text-right">
              <Valor centavos={caixa.comissoesPagas} sinal />
            </dd>
            {caixa.outrasSaidas > 0 && (
              <>
                <dt className="text-texto-suave">Outras saídas</dt>
                <dd className="text-right">
                  <Valor centavos={caixa.outrasSaidas} sinal />
                </dd>
              </>
            )}
          </dl>
        </SecaoRecolhivel>

        <SecaoRecolhivel titulo="Últimos 6 meses" descricao="Faturamento, lucro e caixa">
          <GraficoMensal serie={serie} />
        </SecaoRecolhivel>

        <SecaoRecolhivel titulo="Lucro por procedimento e por profissional" descricao="Antes dos custos fixos">
          <div className="grid gap-6 lg:grid-cols-2">
            <Ranking
              titulo="Por procedimento"
              linhas={rankingPor(atendimentosDoMes, c.porAtendimento, "procedimento")}
            />
            <Ranking
              titulo="Por profissional"
              linhas={rankingPor(atendimentosDoMes, c.porAtendimento, "profissional")}
            />
          </div>
        </SecaoRecolhivel>

        <SecaoRecolhivel
          titulo="Atendimentos realizados"
          descricao="Lucro de cada um (antes dos custos fixos) · toque para ver a conta"
        >
          {c.porAtendimento.length === 0 ? (
            <EmptyState icone={Wallet} titulo="Nenhum atendimento realizado neste mês" />
          ) : (
            <ul className="-mx-4 -my-4 divide-y divide-borda">
              {c.porAtendimento.map((l) => {
                const a = porId.get(l.id)!;
                return (
                  <li key={l.id}>
                    <Link
                      href={`/financeiro/atendimentos/${l.id}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-superficie-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{a.procedimento?.nome ?? "Procedimento"}</p>
                        <p className="truncate text-xs text-texto-suave">
                          {formatarData(a.inicio)} · {a.paciente?.nome ?? "Paciente"} · {a.profissional?.nome ?? ""}
                        </p>
                        {l.aReceber > 0 && (
                          <Badge tom="alerta" className="mt-1">
                            Falta receber {formatBRL(l.aReceber)}
                          </Badge>
                        )}
                      </div>
                      <div className="text-right">
                        <Valor centavos={l.lucro} className="text-sm font-semibold" />
                        <p className="text-xs text-texto-suave">
                          de <span className="tabular-nums">{formatBRL(l.receita)}</span>
                        </p>
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </SecaoRecolhivel>
      </div>
    </>
  );
}

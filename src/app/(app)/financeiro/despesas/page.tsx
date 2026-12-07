import { Receipt, Repeat } from "lucide-react";
import type { Metadata } from "next";
import { AbasFinanceiro, Numero, SeletorMes, Valor } from "@/components/financeiro/basicos";
import { AcoesDespesa, LancarRecorrentes, NovaDespesa } from "@/components/financeiro/despesas";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { formatarDataISO, hojeSP, nomeDoMesTitulo } from "@/lib/datas";
import { comUsuario } from "@/lib/db";
import { carregarDespesasCompetencia } from "@/lib/financeiro/dados";
import { lerMes } from "@/lib/financeiro/meses";
import { ROTULO_CATEGORIA_DESPESA } from "@/lib/rotulos";

export const metadata: Metadata = { title: "Despesas" };

export default async function Page({ searchParams }: { searchParams: Promise<{ mes?: string | string[] }> }) {
  const ctx = await exigirPapelPagina(["dona"]);
  const mes = lerMes((await searchParams).mes);
  const hoje = hojeSP();
  const [despesas, clinica] = await comUsuario(ctx.usuario.id, (db) =>
    Promise.all([
      carregarDespesasCompetencia(db, ctx.clinica.id, mes, mes),
      db.selectFrom("clinicas").select("aliquota_imposto_bp").where("id", "=", ctx.clinica.id).executeTakeFirst(),
    ]),
  );
  const total = despesas.reduce((s, d) => s + d.valor_centavos, 0);
  const pagas = despesas.filter((d) => d.pago_em).reduce((s, d) => s + d.valor_centavos, 0);
  const temImpostoDuplicado =
    (clinica?.aliquota_imposto_bp ?? 0) > 0 && despesas.some((d) => d.categoria === "imposto");

  return (
    <>
      <PageHeader
        titulo="Financeiro"
        descricao="Contas fixas da clínica: entram no lucro do mês. Compras de insumos e comissões ficam na aba Compras e comissões."
        acoes={<SeletorMes mes={mes} caminho="/financeiro/despesas" />}
      />
      <AbasFinanceiro ativa="/financeiro/despesas" mes={mes} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Numero titulo="Despesas do mês" valor={total} explicacao={`${despesas.length} lançamentos`} />
        <Numero titulo="Já pagas" valor={pagas} tom="sucesso" />
        <Numero titulo="Falta pagar" valor={total - pagas} tom="alerta" />
      </div>

      <div className="my-4 flex flex-wrap items-start gap-2">
        <NovaDespesa mes={mes} hoje={hoje} />
        <LancarRecorrentes mes={mes} />
      </div>

      {temImpostoDuplicado && (
        <p className="mb-4 rounded-[var(--radius-campo)] bg-alerta-suave p-3 text-sm">
          Atenção: a clínica já desconta imposto automaticamente sobre cada atendimento (alíquota em Configurações). Uma
          despesa de imposto aqui pode contar o imposto duas vezes.
        </p>
      )}

      <Card titulo={nomeDoMesTitulo(mes)} semPadding>
        {despesas.length === 0 ? (
          <EmptyState
            icone={Receipt}
            titulo="Nenhuma despesa neste mês"
            descricao="Lance aluguel, salários e contas, ou use “Lançar recorrentes do mês” para copiar as do mês anterior."
          />
        ) : (
          <ul className="divide-y divide-borda">
            {despesas.map((d) => {
              const atrasada = !d.pago_em && d.vencimento !== null && d.vencimento < hoje;
              return (
                <li key={d.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate font-medium">{d.descricao}</p>
                      <Valor centavos={d.valor_centavos} className="font-semibold sm:hidden" />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-texto-suave">
                      <span>{ROTULO_CATEGORIA_DESPESA[d.categoria]}</span>
                      {d.vencimento && <span>· vence {formatarDataISO(d.vencimento)}</span>}
                      {d.recorrente && (
                        <span className="inline-flex items-center gap-0.5">
                          · <Repeat className="size-3" aria-hidden /> todo mês
                        </span>
                      )}
                      {d.pago_em ? (
                        <Badge tom="sucesso">Paga em {formatarDataISO(d.pago_em)}</Badge>
                      ) : atrasada ? (
                        <Badge tom="perigo">Atrasada</Badge>
                      ) : (
                        <Badge tom="alerta">A pagar</Badge>
                      )}
                    </div>
                  </div>
                  <Valor centavos={d.valor_centavos} className="hidden font-semibold sm:block" />
                  <AcoesDespesa
                    mes={mes}
                    hoje={hoje}
                    despesa={{
                      id: d.id,
                      categoria: d.categoria,
                      descricao: d.descricao,
                      valor_centavos: d.valor_centavos,
                      competencia: d.competencia,
                      vencimento: d.vencimento,
                      pago_em: d.pago_em,
                      recorrente: d.recorrente,
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}

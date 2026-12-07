import { BotaoEstorno } from "@/components/financeiro/BotaoEstorno";
import { Banknote } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AbasFinanceiro, Numero, Valor } from "@/components/financeiro/basicos";
import { Badge, Card, EmptyState, Input, PageHeader, Select, SubmitButton } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { adicionarDias, diferencaEmDias, formatarDataISO } from "@/lib/datas";
import { comUsuario } from "@/lib/db";
import { carregarRecebimentos } from "@/lib/financeiro/dados";
import { calcularCaixa } from "@/lib/financeiro/lucro";
import { limitesDoMes, mesAtual } from "@/lib/financeiro/meses";
import { formatBRL } from "@/lib/money";
import { opcoesDe, ROTULO_FORMA_PAGAMENTO, ROTULO_TIPO_RECEBIMENTO, type FormaPagamento } from "@/lib/rotulos";

export const metadata: Metadata = { title: "Recebimentos" };

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    de?: string | string[];
    ate?: string | string[];
    forma?: string | string[];
    mes?: string | string[];
  }>;
}) {
  const ctx = await exigirPapelPagina(["dona"]);
  const sp = await searchParams;
  const mesParam = um(sp.mes);
  const base = limitesDoMes(mesParam && /^\d{4}-\d{2}$/.test(mesParam) ? mesParam : mesAtual());
  let de = um(sp.de) ?? "";
  let ate = um(sp.ate) ?? "";
  if (!RE_DATA.test(de)) de = base.primeiroDia;
  if (!RE_DATA.test(ate)) ate = adicionarDias(base.proximoPrimeiroDia, -1);
  if (diferencaEmDias(de, ate) < 0) [de, ate] = [ate, de];
  const formaParam = um(sp.forma);
  const forma = formaParam && formaParam in ROTULO_FORMA_PAGAMENTO ? (formaParam as FormaPagamento) : undefined;

  const lista = await comUsuario(ctx.usuario.id, (db) =>
    carregarRecebimentos(db, ctx.clinica.id, de, adicionarDias(ate, 1), forma),
  );
  const caixa = calcularCaixa({ recebimentos: lista, despesasPagas: [] });

  return (
    <>
      <PageHeader titulo="Financeiro" descricao="Todo dinheiro que entrou, com as taxas descontadas." />
      <AbasFinanceiro ativa="/financeiro/recebimentos" mes={de.slice(0, 7)} />

      <Card className="mb-4">
        <form className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4" action="/financeiro/recebimentos">
          <Input type="date" name="de" label="De" defaultValue={de} />
          <Input type="date" name="ate" label="Até" defaultValue={ate} />
          <Select
            name="forma"
            label="Forma"
            placeholder="Todas"
            opcoes={opcoesDe(ROTULO_FORMA_PAGAMENTO)}
            defaultValue={forma ?? ""}
            wrapperClassName="col-span-2 sm:col-span-1"
          />
          <SubmitButton variante="secundaria" className="col-span-2 sm:col-span-1">
            Filtrar
          </SubmitButton>
        </form>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Numero titulo="Entrou (bruto)" valor={caixa.entradas} explicacao={`${lista.length} recebimentos`} />
        <Numero titulo="Taxas" valor={caixa.taxas} tom="alerta" explicacao="Ficaram com a maquininha/banco" />
        <Numero titulo="Ficou para você" valor={caixa.liquido} tom="sucesso" explicacao="Bruto menos taxas" />
      </div>

      {!forma && Object.keys(caixa.porForma).length > 1 && (
        <Card titulo="Por forma de pagamento" className="mt-4" semPadding>
          <ul className="divide-y divide-borda">
            {(
              Object.entries(caixa.porForma) as Array<
                [FormaPagamento, NonNullable<(typeof caixa.porForma)[FormaPagamento]>]
              >
            )
              .sort((a, b) => b[1].bruto - a[1].bruto)
              .map(([f, t]) => (
                <li key={f} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span>
                    {ROTULO_FORMA_PAGAMENTO[f]} <span className="text-texto-suave">({t.quantidade})</span>
                  </span>
                  <span className="text-right">
                    <Valor centavos={t.liquido} className="font-medium" />
                    {t.taxas > 0 && (
                      <span className="block text-xs text-texto-suave">
                        {formatBRL(t.bruto)} − {formatBRL(t.taxas)} de taxa
                      </span>
                    )}
                  </span>
                </li>
              ))}
          </ul>
        </Card>
      )}

      <Card titulo="Recebimentos" className="mt-4" semPadding>
        {lista.length === 0 ? (
          <EmptyState icone={Banknote} titulo="Nenhum recebimento no período" />
        ) : (
          <ul className="divide-y divide-borda">
            {lista.map((r) => {
              const conteudo = (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{r.paciente ?? "Paciente"}</p>
                    <p className="truncate text-xs text-texto-suave">
                      {formatarDataISO(r.recebido_em)} · {ROTULO_FORMA_PAGAMENTO[r.forma]}
                      {r.parcelas > 1 ? ` ${r.parcelas}x` : ""} · {r.procedimento ?? r.observacoes ?? "Avulso"}
                    </p>
                    <Badge tom={r.tipo === "sinal" ? "info" : "neutro"} className="mt-1">
                      {ROTULO_TIPO_RECEBIMENTO[r.tipo]}
                    </Badge>
                  </div>
                  <div className="text-right text-sm">
                    <Valor centavos={r.valor_centavos} className="font-semibold" />
                    {r.taxa_valor_centavos > 0 && (
                      <p className="text-xs text-texto-suave">
                        taxa {formatBRL(r.taxa_valor_centavos)} · líquido{" "}
                        {formatBRL(r.valor_centavos - r.taxa_valor_centavos)}
                      </p>
                    )}
                  </div>
                </>
              );
              return (
                <li key={r.id} className="flex items-center gap-1 pr-2">
                  {r.atendimento_id ? (
                    <Link
                      href={`/financeiro/atendimentos/${r.atendimento_id}`}
                      className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-superficie-2"
                    >
                      {conteudo}
                    </Link>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3">{conteudo}</div>
                  )}
                  <BotaoEstorno
                    id={r.id}
                    valor={r.valor_centavos}
                    descricao={`${r.paciente ?? "Paciente"} · ${ROTULO_FORMA_PAGAMENTO[r.forma]}`}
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

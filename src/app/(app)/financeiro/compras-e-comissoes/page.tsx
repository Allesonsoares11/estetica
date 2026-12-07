import { Info, PackageOpen, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AbasFinanceiro, Numero, SeletorMes, Valor } from "@/components/financeiro/basicos";
import { ExcluirSaida, NovaCompra, PagarComissao } from "@/components/financeiro/comprasComissoes";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { exigirPapelPagina } from "@/lib/contexto";
import { formatarDataISO, hojeSP, nomeDoMesTitulo } from "@/lib/datas";
import { carregarComprasEComissoes } from "@/lib/financeiro/dados";
import { lerMes } from "@/lib/financeiro/meses";
import { formatBRL } from "@/lib/money";

export const metadata: Metadata = { title: "Compras e comissões" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[]; aba?: string | string[] }>;
}) {
  const ctx = await exigirPapelPagina(["dona"]);
  const sp = await searchParams;
  const mes = lerMes(sp.mes);
  const aba = sp.aba === "comissoes" ? "comissoes" : "compras";
  const hoje = hojeSP();
  const dados = await carregarComprasEComissoes(ctx.usuario.id, ctx.clinica.id, mes);
  const totalCompras = dados.compras.reduce((s, c) => s + c.valor_centavos, 0);
  const totalGerada = dados.comissoes.reduce((s, c) => s + c.gerada, 0);
  const totalPaga = dados.comissoes.reduce((s, c) => s + c.paga, 0);

  // Profissionais ativas sem comissão no mês também aparecem (para registrar adiantamentos).
  const linhasComissao = [
    ...dados.comissoes,
    ...dados.profissionais
      .filter((p) => !dados.comissoes.some((c) => c.membroId === p.id))
      .map((p) => ({ membroId: p.id, nome: p.nome, gerada: 0, paga: 0, saldo: 0 })),
  ];

  const abas = [
    { valor: "compras", rotulo: "Compras de insumos" },
    { valor: "comissoes", rotulo: "Comissões" },
  ] as const;

  return (
    <>
      <PageHeader
        titulo="Financeiro"
        descricao="Compras de insumos e pagamentos de comissão."
        acoes={<SeletorMes mes={mes} caminho="/financeiro/compras-e-comissoes" extras={{ aba }} />}
      />
      <AbasFinanceiro ativa="/financeiro/compras-e-comissoes" mes={mes} />

      <p className="mb-4 flex gap-2 rounded-[var(--radius-campo)] bg-info-suave p-3 text-sm text-texto">
        <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
        Isso tira dinheiro do caixa, mas não muda o lucro: o lucro já desconta o insumo usado e a comissão de cada
        atendimento.
      </p>

      <nav
        aria-label="Compras ou comissões"
        className="mb-4 grid grid-cols-2 gap-1 rounded-[var(--radius-campo)] bg-superficie-2 p-1"
      >
        {abas.map((a) => (
          <Link
            key={a.valor}
            href={`/financeiro/compras-e-comissoes?mes=${mes}${a.valor === "comissoes" ? "&aba=comissoes" : ""}`}
            aria-current={aba === a.valor ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center justify-center rounded-[var(--radius-campo)] px-2 text-sm font-medium",
              aba === a.valor ? "bg-superficie text-texto shadow-sm" : "text-texto-suave hover:text-texto",
            )}
          >
            {a.rotulo}
          </Link>
        ))}
      </nav>

      {aba === "compras" ? (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Numero titulo={`Compras em ${nomeDoMesTitulo(mes)}`} valor={totalCompras} />
            <NovaCompra insumos={dados.insumos} hoje={hoje} />
          </div>
          <Card titulo="Compras do mês" semPadding>
            {dados.compras.length === 0 ? (
              <EmptyState icone={PackageOpen} titulo="Nenhuma compra lançada neste mês" />
            ) : (
              <ul className="divide-y divide-borda">
                {dados.compras.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.descricao}</p>
                      <p className="truncate text-xs text-texto-suave">
                        {formatarDataISO(c.data_pagamento)}
                        {c.insumo ? ` · ${c.insumo}` : ""}
                        {c.quantidade ? ` · ${String(c.quantidade).replace(".", ",")}` : ""}
                      </p>
                    </div>
                    <Valor centavos={c.valor_centavos} className="text-sm font-semibold" />
                    <ExcluirSaida id={c.id} descricao={c.descricao} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Numero titulo="Comissão gerada no mês" valor={totalGerada} explicacao="Dos atendimentos realizados" />
            <Numero titulo="Já paga no mês" valor={totalPaga} tom="sucesso" />
            <Numero titulo="Saldo a pagar" valor={totalGerada - totalPaga} tom="alerta" />
          </div>
          <Card titulo="Por profissional" semPadding>
            {linhasComissao.length === 0 ? (
              <EmptyState icone={Users} titulo="Nenhuma profissional ativa" />
            ) : (
              <ul className="divide-y divide-borda">
                {linhasComissao.map((c) => (
                  <li
                    key={c.membroId}
                    className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[1fr_auto_auto]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.nome}</p>
                      <p className="text-xs text-texto-suave">
                        Gerada {formatBRL(c.gerada)} · paga {formatBRL(c.paga)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-texto-suave">{c.saldo < 0 ? "Pago a mais" : "Saldo a pagar"}</p>
                      <Valor centavos={Math.abs(c.saldo)} className="font-semibold" destacarNegativo={false} />
                    </div>
                    <div className="col-span-2 sm:col-span-1 [&>button]:w-full">
                      <PagarComissao membroId={c.membroId} nome={c.nome} saldo={c.saldo} hoje={hoje} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {dados.pagamentosComissao.length > 0 && (
            <Card titulo="Pagamentos registrados no mês" className="mt-4" semPadding>
              <ul className="divide-y divide-borda">
                {dados.pagamentosComissao.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.membro ?? p.descricao}</p>
                      <p className="text-xs text-texto-suave">{formatarDataISO(p.data_pagamento)}</p>
                    </div>
                    <Valor centavos={p.valor_centavos} className="text-sm font-semibold" />
                    <ExcluirSaida id={p.id} descricao={p.descricao} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </>
  );
}
